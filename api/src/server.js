const express = require('express');
const os = require('os');
const fs = require('fs');
const { pool, checkDatabase, waitForDatabase } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const INSTANCE_ID = process.env.INSTANCE_ID || 'api-local';
const STARTED_AT = Date.now();
let requestCount = 0;

const THRESHOLDS = {
  cpu: Number(process.env.CPU_THRESHOLD || 70),
  memory: Number(process.env.MEMORY_THRESHOLD || 80),
  latency: Number(process.env.LATENCY_THRESHOLD || 500),
  errorRate: Number(process.env.ERROR_RATE_THRESHOLD || 5),
  requestRate: Number(process.env.REQUEST_RATE_THRESHOLD || 60)
};

const metricsState = {
  totalRequests: 0,
  totalErrors: 0,
  activeRequests: 0,
  latencySamples: [],
  requestTimes: [],
  history: [],
  simulatedFailure: false,
  lastCpuUsage: process.cpuUsage(),
  lastCpuAt: Date.now(),
  cpuPercent: 0
};

app.disable('x-powered-by');
app.set('trust proxy', true);
app.use(express.json({ limit: '100kb' }));

app.use((req, res, next) => {
  res.setHeader('X-API-Instance', INSTANCE_ID);
  res.setHeader('Cache-Control', 'no-store');

  // Los endpoints de observabilidad no cuentan como trafico de negocio.
  if (req.path === '/metrics' || req.path === '/api/metrics' || req.path.startsWith('/admin')) {
    return next();
  }

  const startedAt = process.hrtime.bigint();
  requestCount += 1;
  metricsState.totalRequests += 1;
  metricsState.activeRequests += 1;
  metricsState.requestTimes.push(Date.now());
  if (metricsState.requestTimes.length > 5000) {
    metricsState.requestTimes.splice(0, metricsState.requestTimes.length - 5000);
  }

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    metricsState.latencySamples.push(durationMs);
    if (metricsState.latencySamples.length > 250) {
      metricsState.latencySamples.shift();
    }
    metricsState.activeRequests = Math.max(0, metricsState.activeRequests - 1);
    if (res.statusCode >= 500) {
      metricsState.totalErrors += 1;
    }
  });

  next();
});

// Falla simulada a nivel de aplicacion: las rutas de datos y de salud
// responden 503 para que Nginx redirija el trafico a la otra instancia.
app.use((req, res, next) => {
  if (!metricsState.simulatedFailure) {
    return next();
  }
  if (req.path === '/metrics' || req.path === '/api/metrics' || req.path.startsWith('/admin')) {
    return next();
  }
  res.status(503).json({
    error: 'Instancia con falla simulada',
    simulatedFailure: true,
    service: 'streamflix-api',
    instance: INSTANCE_ID,
    status: 'simulated-failure',
    timestamp: new Date().toISOString()
  });
});

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

function splitGeneros(row) {
  const generos = row.generos
    ? row.generos.split(',').map((genero) => genero.trim()).filter(Boolean)
    : [];
  return { ...row, generos };
}

async function listPeliculas() {
  const [rows] = await pool.query(`
    SELECT p.*,
           GROUP_CONCAT(DISTINCT g.nombre ORDER BY g.nombre SEPARATOR ',') AS generos
      FROM peliculas p
      LEFT JOIN pelicula_genero pg ON pg.pelicula_id = p.id
      LEFT JOIN generos g ON g.id = pg.genero_id
     GROUP BY p.id
     ORDER BY p.calificacion DESC, p.titulo ASC
  `);
  return rows.map(splitGeneros);
}

async function listSeries() {
  const [rows] = await pool.query(`
    SELECT s.*,
           GROUP_CONCAT(DISTINCT g.nombre ORDER BY g.nombre SEPARATOR ',') AS generos,
           COUNT(DISTINCT t.id) AS temporadas,
           COUNT(DISTINCT e.id) AS episodios
      FROM series s
      LEFT JOIN serie_genero sg ON sg.serie_id = s.id
      LEFT JOIN generos g ON g.id = sg.genero_id
      LEFT JOIN temporadas t ON t.serie_id = s.id
      LEFT JOIN episodios e ON e.temporada_id = t.id
     GROUP BY s.id
     ORDER BY s.calificacion DESC, s.titulo ASC
  `);
  return rows.map(splitGeneros).map((serie) => ({
    ...serie,
    temporadas: Number(serie.temporadas || 0),
    episodios: Number(serie.episodios || 0)
  }));
}

async function getPeliculaDetalle(id) {
  const [rows] = await pool.query(`
    SELECT p.*,
           GROUP_CONCAT(DISTINCT g.nombre ORDER BY g.nombre SEPARATOR ',') AS generos
      FROM peliculas p
      LEFT JOIN pelicula_genero pg ON pg.pelicula_id = p.id
      LEFT JOIN generos g ON g.id = pg.genero_id
     WHERE p.id = ?
     GROUP BY p.id
  `, [id]);

  return rows.length ? splitGeneros(rows[0]) : null;
}

async function getSerieDetalle(id) {
  const [rows] = await pool.query(`
    SELECT s.*,
           GROUP_CONCAT(DISTINCT g.nombre ORDER BY g.nombre SEPARATOR ',') AS generos
      FROM series s
      LEFT JOIN serie_genero sg ON sg.serie_id = s.id
      LEFT JOIN generos g ON g.id = sg.genero_id
     WHERE s.id = ?
     GROUP BY s.id
  `, [id]);

  if (!rows.length) {
    return null;
  }

  const serie = splitGeneros(rows[0]);
  const [temporadas] = await pool.query(
    'SELECT * FROM temporadas WHERE serie_id = ? ORDER BY numero_temporada ASC',
    [id]
  );
  const [episodios] = await pool.query(`
    SELECT e.*
      FROM episodios e
      JOIN temporadas t ON t.id = e.temporada_id
     WHERE t.serie_id = ?
     ORDER BY t.numero_temporada ASC, e.numero_episodio ASC
  `, [id]);

  const episodiosPorTemporada = new Map();
  for (const episodio of episodios) {
    const key = String(episodio.temporada_id);
    if (!episodiosPorTemporada.has(key)) {
      episodiosPorTemporada.set(key, []);
    }
    episodiosPorTemporada.get(key).push(episodio);
  }

  return {
    ...serie,
    temporadas: temporadas.map((temporada) => ({
      ...temporada,
      episodios: episodiosPorTemporada.get(String(temporada.id)) || []
    }))
  };
}

async function getFavoritos(perfilId) {
  const [rows] = await pool.query(`
    SELECT f.*,
           CASE WHEN f.pelicula_id IS NOT NULL THEN 'pelicula' ELSE 'serie' END AS tipo,
           COALESCE(p.titulo, s.titulo) AS titulo,
           COALESCE(p.descripcion, s.descripcion) AS descripcion,
           COALESCE(p.portada_url, s.portada_url) AS portada_url,
           COALESCE(p.calificacion, s.calificacion) AS calificacion,
           COALESCE(p.anio, s.anio_lanzamiento) AS anio,
           COALESCE(p.clasificacion, s.clasificacion) AS clasificacion
      FROM favoritos f
      LEFT JOIN peliculas p ON p.id = f.pelicula_id
      LEFT JOIN series s ON s.id = f.serie_id
     WHERE f.perfil_id = ?
     ORDER BY f.fecha_agregado DESC, f.id DESC
  `, [perfilId]);
  return rows;
}

async function getVisualizaciones(perfilId) {
  const [rows] = await pool.query(`
    SELECT v.*,
           pf.nombre AS perfil,
           CASE WHEN v.pelicula_id IS NOT NULL THEN 'pelicula' ELSE 'episodio' END AS tipo,
           COALESCE(p.titulo, e.titulo, 'Contenido') AS titulo,
           COALESCE(p.portada_url, s.portada_url) AS portada_url,
           COALESCE(p.descripcion, e.descripcion, s.descripcion) AS descripcion,
           e.numero_episodio,
           t.numero_temporada,
           s.id AS serie_id,
           s.titulo AS serie_titulo
      FROM visualizaciones v
      JOIN perfiles pf ON pf.id = v.perfil_id
      LEFT JOIN peliculas p ON p.id = v.pelicula_id
      LEFT JOIN episodios e ON e.id = v.episodio_id
      LEFT JOIN temporadas t ON t.id = e.temporada_id
      LEFT JOIN series s ON s.id = t.serie_id
     WHERE v.perfil_id = ?
     ORDER BY v.fecha_visualizacion DESC, v.id DESC
  `, [perfilId]);
  return rows;
}

function readCgroupMemory() {
  const candidates = [
    { used: '/sys/fs/cgroup/memory.current', max: '/sys/fs/cgroup/memory.max' },
    { used: '/sys/fs/cgroup/memory/memory.usage_in_bytes', max: '/sys/fs/cgroup/memory/memory.limit_in_bytes' }
  ];

  for (const candidate of candidates) {
    try {
      const used = Number(fs.readFileSync(candidate.used, 'utf8').trim());
      const maxRaw = fs.readFileSync(candidate.max, 'utf8').trim();
      const max = maxRaw === 'max' ? NaN : Number(maxRaw);
      if (Number.isFinite(used) && Number.isFinite(max) && max > 0 && max < Number.MAX_SAFE_INTEGER) {
        return { used, max };
      }
    } catch (error) {
      // El cgroup puede no existir segun el runtime; se prueba el siguiente.
    }
  }
  return null;
}

function sampleCpu() {
  const now = Date.now();
  const usage = process.cpuUsage();
  const elapsedMs = now - metricsState.lastCpuAt;
  if (elapsedMs > 0) {
    const userDelta = usage.user - metricsState.lastCpuUsage.user;
    const systemDelta = usage.system - metricsState.lastCpuUsage.system;
    const percent = ((userDelta + systemDelta) / 1000 / elapsedMs) * 100;
    metricsState.cpuPercent = Math.max(0, Math.min(100, percent));
  }
  metricsState.lastCpuUsage = usage;
  metricsState.lastCpuAt = now;
  return metricsState.cpuPercent;
}

function latencyStats() {
  const samples = metricsState.latencySamples;
  if (!samples.length) {
    return { avgMs: 0, p95Ms: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = samples.reduce((total, value) => total + value, 0) / samples.length;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  return {
    avgMs: Math.round(avg * 10) / 10,
    p95Ms: Math.round(p95 * 10) / 10
  };
}

function levelFor(value, threshold) {
  if (value >= threshold * 1.25) {
    return 'critical';
  }
  if (value >= threshold) {
    return 'warning';
  }
  return 'ok';
}

function worstLevel(levels) {
  if (levels.includes('critical')) {
    return 'critical';
  }
  if (levels.includes('warning')) {
    return 'warning';
  }
  return 'ok';
}

function buildMetrics() {
  const now = Date.now();
  const cutoff = now - 10000;
  while (metricsState.requestTimes.length && metricsState.requestTimes[0] < cutoff) {
    metricsState.requestTimes.shift();
  }

  const cpuPercent = Math.round(sampleCpu() * 10) / 10;
  const memory = readCgroupMemory();
  const rssMb = process.memoryUsage().rss / 1048576;
  const fallbackLimitMb = Number(process.env.MEMORY_LIMIT_MB || 512);
  const limitMb = memory ? memory.max / 1048576 : fallbackLimitMb;
  const usedMb = memory ? memory.used / 1048576 : rssMb;
  const memoryPercent = limitMb > 0 ? Math.min(100, (usedMb / limitMb) * 100) : 0;
  const latency = latencyStats();
  const requestRate = metricsState.requestTimes.length / 10;
  const errorRate = metricsState.totalRequests
    ? (metricsState.totalErrors / metricsState.totalRequests) * 100
    : 0;

  const cpuStatus = levelFor(cpuPercent, THRESHOLDS.cpu);
  const memoryStatus = levelFor(memoryPercent, THRESHOLDS.memory);
  const latencyStatus = levelFor(latency.avgMs, THRESHOLDS.latency);
  const errorStatus = levelFor(errorRate, THRESHOLDS.errorRate);
  const rateStatus = levelFor(requestRate, THRESHOLDS.requestRate);

  const snapshot = {
    service: 'streamflix-api',
    instance: INSTANCE_ID,
    status: worstLevel([cpuStatus, memoryStatus, latencyStatus, errorStatus, rateStatus]),
    simulatedFailure: metricsState.simulatedFailure,
    uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
    timestamp: new Date().toISOString(),
    thresholds: THRESHOLDS,
    cpu: {
      percent: cpuPercent,
      threshold: THRESHOLDS.cpu,
      status: cpuStatus,
      cores: os.cpus().length
    },
    memory: {
      usedMb: Math.round(usedMb * 10) / 10,
      limitMb: Math.round(limitMb * 10) / 10,
      percent: Math.round(memoryPercent * 10) / 10,
      threshold: THRESHOLDS.memory,
      status: memoryStatus,
      source: memory ? 'cgroup' : 'proceso'
    },
    requests: {
      total: metricsState.totalRequests,
      active: metricsState.activeRequests,
      rate: Math.round(requestRate * 10) / 10,
      threshold: THRESHOLDS.requestRate,
      status: rateStatus
    },
    latency: {
      avgMs: latency.avgMs,
      p95Ms: latency.p95Ms,
      threshold: THRESHOLDS.latency,
      status: latencyStatus
    },
    errors: {
      total: metricsState.totalErrors,
      rate: Math.round(errorRate * 10) / 10,
      percent: Math.round(errorRate * 10) / 10,
      threshold: THRESHOLDS.errorRate,
      status: errorStatus
    }
  };

  metricsState.history.push({
    t: now,
    cpu: snapshot.cpu.percent,
    memory: snapshot.memory.percent,
    latency: snapshot.latency.avgMs,
    rate: snapshot.requests.rate,
    errorRate: snapshot.errors.percent
  });
  if (metricsState.history.length > 40) {
    metricsState.history.shift();
  }
  snapshot.history = metricsState.history;

  return snapshot;
}

const metricsHandler = (req, res) => {
  res.json(buildMetrics());
};

app.get('/metrics', metricsHandler);
app.get('/api/metrics', metricsHandler);

app.get('/admin/state', (req, res) => {
  res.json({
    instance: INSTANCE_ID,
    simulatedFailure: metricsState.simulatedFailure,
    thresholds: THRESHOLDS,
    metrics: buildMetrics()
  });
});

app.post('/admin/simulate-failure', (req, res) => {
  metricsState.simulatedFailure = true;
  console.log(`[${INSTANCE_ID}] falla simulada activada`);
  res.json({
    instance: INSTANCE_ID,
    simulatedFailure: true,
    message: `La instancia ${INSTANCE_ID} respondera 503 en las rutas de datos`
  });
});

app.post('/admin/recover', (req, res) => {
  metricsState.simulatedFailure = false;
  console.log(`[${INSTANCE_ID}] falla simulada desactivada`);
  res.json({
    instance: INSTANCE_ID,
    simulatedFailure: false,
    message: `La instancia ${INSTANCE_ID} vuelve a operar normalmente`
  });
});

app.post('/admin/reset-metrics', (req, res) => {
  metricsState.totalRequests = 0;
  metricsState.totalErrors = 0;
  metricsState.activeRequests = 0;
  metricsState.latencySamples = [];
  metricsState.requestTimes = [];
  metricsState.history = [];
  metricsState.lastCpuUsage = process.cpuUsage();
  metricsState.lastCpuAt = Date.now();
  requestCount = 0;
  res.json({ instance: INSTANCE_ID, message: 'Metricas reiniciadas' });
});

const healthHandler = asyncHandler(async (req, res) => {
  let databaseUp = false;
  let databaseError = null;

  try {
    databaseUp = await checkDatabase();
  } catch (error) {
    databaseError = error.message;
  }

  res.status(databaseUp ? 200 : 503).json({
    status: databaseUp ? 'ok' : 'degraded',
    service: 'streamflix-api',
    instance: INSTANCE_ID,
    database: databaseUp ? 'up' : 'down',
    databaseError,
    simulatedFailure: metricsState.simulatedFailure,
    uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
    processUptimeSeconds: Math.round(process.uptime()),
    requests: requestCount,
    timestamp: new Date().toISOString()
  });
});

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

app.get('/api/catalogo', asyncHandler(async (req, res) => {
  const [
    [planes],
    [usuarios],
    [perfiles],
    [generos],
    peliculas,
    series
  ] = await Promise.all([
    pool.query('SELECT * FROM planes ORDER BY id ASC'),
    pool.query(`
      SELECT u.*, p.nombre AS plan, p.precio, p.calidad, p.dispositivos_max
        FROM usuarios u
        JOIN planes p ON p.id = u.plan_id
       ORDER BY u.id ASC
    `),
    pool.query('SELECT * FROM perfiles ORDER BY usuario_id ASC, id ASC'),
    pool.query('SELECT * FROM generos ORDER BY nombre ASC'),
    listPeliculas(),
    listSeries()
  ]);

  res.json({ planes, usuarios, perfiles, generos, peliculas, series });
}));

app.get('/api/planes', asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM planes ORDER BY id ASC');
  res.json(rows);
}));

app.get('/api/usuarios', asyncHandler(async (req, res) => {
  const [rows] = await pool.query(`
    SELECT u.*, p.nombre AS plan, p.precio, p.calidad, p.dispositivos_max
      FROM usuarios u
      JOIN planes p ON p.id = u.plan_id
     ORDER BY u.id ASC
  `);
  res.json(rows);
}));

app.get('/api/perfiles', asyncHandler(async (req, res) => {
  const { usuario_id: usuarioId } = req.query;
  const params = [];
  let where = '';

  if (usuarioId) {
    where = 'WHERE pf.usuario_id = ?';
    params.push(usuarioId);
  }

  const [rows] = await pool.query(`
    SELECT pf.*, u.nombre AS usuario, u.email
      FROM perfiles pf
      JOIN usuarios u ON u.id = pf.usuario_id
      ${where}
     ORDER BY pf.usuario_id ASC, pf.id ASC
  `, params);
  res.json(rows);
}));

app.get('/api/generos', asyncHandler(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM generos ORDER BY nombre ASC');
  res.json(rows);
}));

app.get('/api/peliculas', asyncHandler(async (req, res) => {
  res.json(await listPeliculas());
}));

app.get('/api/peliculas/:id', asyncHandler(async (req, res) => {
  const pelicula = await getPeliculaDetalle(req.params.id);
  if (!pelicula) {
    return res.status(404).json({ error: 'Pelicula no encontrada' });
  }
  res.json(pelicula);
}));

app.get('/api/series', asyncHandler(async (req, res) => {
  res.json(await listSeries());
}));

app.get('/api/series/:id', asyncHandler(async (req, res) => {
  const serie = await getSerieDetalle(req.params.id);
  if (!serie) {
    return res.status(404).json({ error: 'Serie no encontrada' });
  }
  res.json(serie);
}));

app.get('/api/perfiles/:id/favoritos', asyncHandler(async (req, res) => {
  res.json(await getFavoritos(req.params.id));
}));

app.post('/api/perfiles/:id/favoritos', asyncHandler(async (req, res) => {
  const perfilId = Number(req.params.id);
  const peliculaId = req.body.pelicula_id ? Number(req.body.pelicula_id) : null;
  const serieId = req.body.serie_id ? Number(req.body.serie_id) : null;

  if (!Number.isInteger(perfilId)) {
    return res.status(400).json({ error: 'Perfil invalido' });
  }
  if ((peliculaId && serieId) || (!peliculaId && !serieId)) {
    return res.status(400).json({ error: 'Debes enviar pelicula_id o serie_id, pero no ambos' });
  }

  const [result] = await pool.query(
    'INSERT INTO favoritos (perfil_id, pelicula_id, serie_id) VALUES (?, ?, ?)',
    [perfilId, peliculaId, serieId]
  );

  res.status(201).json({
    id: result.insertId,
    perfil_id: perfilId,
    pelicula_id: peliculaId,
    serie_id: serieId,
    message: 'Agregado a Mi lista'
  });
}));

app.delete('/api/favoritos/:id', asyncHandler(async (req, res) => {
  const [result] = await pool.query('DELETE FROM favoritos WHERE id = ?', [req.params.id]);
  if (!result.affectedRows) {
    return res.status(404).json({ error: 'Favorito no encontrado' });
  }
  res.json({ message: 'Eliminado de Mi lista' });
}));

app.get('/api/perfiles/:id/visualizaciones', asyncHandler(async (req, res) => {
  res.json(await getVisualizaciones(req.params.id));
}));

app.post('/api/perfiles/:id/visualizaciones', asyncHandler(async (req, res) => {
  const perfilId = Number(req.params.id);
  const peliculaId = req.body.pelicula_id ? Number(req.body.pelicula_id) : null;
  const episodioId = req.body.episodio_id ? Number(req.body.episodio_id) : null;
  const rawPorcentaje = Number(req.body.porcentaje_visto ?? 100);
  const porcentaje = Number.isFinite(rawPorcentaje)
    ? Math.min(100, Math.max(0, rawPorcentaje))
    : 100;

  if (!Number.isInteger(perfilId)) {
    return res.status(400).json({ error: 'Perfil invalido' });
  }
  if ((peliculaId && episodioId) || (!peliculaId && !episodioId)) {
    return res.status(400).json({ error: 'Debes enviar pelicula_id o episodio_id, pero no ambos' });
  }

  const [result] = await pool.query(`
    INSERT INTO visualizaciones (perfil_id, pelicula_id, episodio_id, porcentaje_visto)
    VALUES (?, ?, ?, ?)
  `, [perfilId, peliculaId, episodioId, porcentaje]);

  res.status(201).json({
    id: result.insertId,
    perfil_id: perfilId,
    pelicula_id: peliculaId,
    episodio_id: episodioId,
    porcentaje_visto: porcentaje,
    message: 'Visualizacion registrada'
  });
}));

app.get('/api/dashboard', asyncHandler(async (req, res) => {
  const [
    [resumenRows],
    [usuariosPorPlan],
    [topPeliculas],
    [topSeries],
    [actividad],
    [generosPopulares]
  ] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*) FROM planes) AS planes,
        (SELECT COUNT(*) FROM usuarios) AS usuarios,
        (SELECT COUNT(*) FROM perfiles) AS perfiles,
        (SELECT COUNT(*) FROM peliculas) AS peliculas,
        (SELECT COUNT(*) FROM series) AS series,
        (SELECT COUNT(*) FROM generos) AS generos,
        (SELECT COUNT(*) FROM temporadas) AS temporadas,
        (SELECT COUNT(*) FROM episodios) AS episodios,
        (SELECT COUNT(*) FROM favoritos) AS favoritos,
        (SELECT COUNT(*) FROM visualizaciones) AS visualizaciones,
        (SELECT ROUND(AVG(porcentaje_visto), 1) FROM visualizaciones) AS avance_promedio
    `),
    pool.query(`
      SELECT p.nombre AS plan, COUNT(u.id) AS usuarios
        FROM planes p
        LEFT JOIN usuarios u ON u.plan_id = p.id
       GROUP BY p.id, p.nombre
       ORDER BY p.id ASC
    `),
    pool.query(`
      SELECT id, titulo, anio, calificacion, portada_url
        FROM peliculas
       ORDER BY calificacion DESC, titulo ASC
       LIMIT 5
    `),
    pool.query(`
      SELECT id, titulo, anio_lanzamiento, calificacion, estado, portada_url
        FROM series
       ORDER BY calificacion DESC, titulo ASC
       LIMIT 5
    `),
    pool.query(`
      SELECT v.id, v.porcentaje_visto, v.fecha_visualizacion,
             pf.nombre AS perfil,
             CASE WHEN v.pelicula_id IS NOT NULL THEN 'pelicula' ELSE 'episodio' END AS tipo,
             COALESCE(p.titulo, e.titulo, 'Contenido') AS titulo
        FROM visualizaciones v
        JOIN perfiles pf ON pf.id = v.perfil_id
        LEFT JOIN peliculas p ON p.id = v.pelicula_id
        LEFT JOIN episodios e ON e.id = v.episodio_id
       ORDER BY v.fecha_visualizacion DESC, v.id DESC
       LIMIT 8
    `),
    pool.query(`
      SELECT g.nombre,
             (SELECT COUNT(*) FROM pelicula_genero pg WHERE pg.genero_id = g.id) +
             (SELECT COUNT(*) FROM serie_genero sg WHERE sg.genero_id = g.id) AS contenidos
        FROM generos g
       ORDER BY contenidos DESC, g.nombre ASC
    `)
  ]);

  const resumen = Object.fromEntries(
    Object.entries(resumenRows[0]).map(([key, value]) => [key, Number(value ?? 0)])
  );

  res.json({
    resumen,
    usuariosPorPlan,
    topPeliculas,
    topSeries,
    actividad,
    generosPopulares
  });
}));

const TABLAS_PERMITIDAS = new Set([
  'planes',
  'usuarios',
  'perfiles',
  'generos',
  'peliculas',
  'pelicula_genero',
  'series',
  'serie_genero',
  'temporadas',
  'episodios',
  'favoritos',
  'visualizaciones'
]);

app.get('/api/admin/tablas', asyncHandler(async (req, res) => {
  const tablas = await Promise.all(
    [...TABLAS_PERMITIDAS].map(async (tabla) => {
      const [rows] = await pool.query(`SELECT COUNT(*) AS total FROM \`${tabla}\``);
      return { tabla, total: Number(rows[0].total) };
    })
  );
  tablas.sort((a, b) => a.tabla.localeCompare(b.tabla));
  res.json(tablas);
}));

app.get('/api/admin/tablas/:tabla', asyncHandler(async (req, res) => {
  const { tabla } = req.params;
  if (!TABLAS_PERMITIDAS.has(tabla)) {
    return res.status(404).json({ error: 'Tabla no permitida' });
  }

  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
  const [columnas] = await pool.query(`
    SELECT column_name AS columna, data_type AS tipo
      FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ?
     ORDER BY ordinal_position ASC
  `, [tabla]);
  const [filas] = await pool.query(`SELECT * FROM \`${tabla}\` LIMIT ${limit}`);
  const [totalRows] = await pool.query(`SELECT COUNT(*) AS total FROM \`${tabla}\``);

  res.json({
    tabla,
    total: Number(totalRows[0].total),
    columnas,
    filas
  });
}));

app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada', path: req.originalUrl });
});

app.use((error, req, res, next) => {
  console.error(`[${INSTANCE_ID}] error:`, error);
  res.status(500).json({
    error: 'Error interno del servidor',
    detail: process.env.NODE_ENV === 'production' ? undefined : error.message,
    instance: INSTANCE_ID
  });
});

async function start() {
  try {
    await waitForDatabase({ attempts: 20, delayMs: 2000 });
    console.log(`[${INSTANCE_ID}] base de datos conectada`);
  } catch (error) {
    console.error(`[${INSTANCE_ID}] no se pudo conectar a la base de datos: ${error.message}`);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[${INSTANCE_ID}] API escuchando en http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal) => {
    console.log(`[${INSTANCE_ID}] recibido ${signal}, cerrando...`);
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start();
