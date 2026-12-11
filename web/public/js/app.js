const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const state = {
  catalog: null,
  dashboard: null,
  tables: [],
  tableData: null,
  activeTable: null,
  selectedProfileId: null,
  favorites: [],
  history: [],
  activeView: 'home',
  filters: {
    search: '',
    peliculaGenre: 'Todos',
    serieGenre: 'Todos'
  },
  status: {
    lb: null,
    api1: null,
    api2: null
  },
  statusSnapshot: null,
  statusLog: [],
  lastInstance: null,
  detail: null,
  metrics: {
    api1: null,
    api2: null,
    history: { api1: [], api2: [] },
    polling: true,
    timer: null,
    updatedAt: null
  },
  control: {
    balanceMode: 'auto',
    running: false,
    lastResult: null
  }
};

const escapeMap = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => escapeMap[character]);
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function safeUrl(value) {
  if (!value) {
    return '';
  }
  try {
    const url = new URL(value, window.location.origin);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch (error) {
    return '';
  }
}

function colorsFor(title) {
  const text = String(title || 'streamflix');
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 360;
  }
  return {
    c1: `hsl(${hash} 52% 24%)`,
    c2: `hsl(${(hash + 42) % 360} 60% 9%)`
  };
}

function posterStyle(item) {
  const colors = colorsFor(item.titulo || item.nombre || 'Streamflix');
  const poster = safeUrl(item.portada_url);
  const image = poster
    ? `background-image:linear-gradient(0deg,rgba(5,5,8,.94),rgba(5,5,8,.06)),url('${poster.replace(/'/g, '%27')}');background-size:cover;background-position:center;`
    : '';
  return `--c1:${colors.c1};--c2:${colors.c2};${image}`;
}

function getInitial(title) {
  const match = String(title || '').match(/[a-zA-Z0-9]/);
  return match ? match[0].toUpperCase() : 'S';
}

function formatScore(value) {
  const score = Number(value);
  return Number.isFinite(score) ? score.toFixed(1) : '';
}

function generosText(item) {
  const list = Array.isArray(item.generos)
    ? item.generos
    : String(item.generos || '').split(',');
  return list.map((genero) => genero.trim()).filter(Boolean).slice(0, 2).join(' · ');
}

function displayTitle(item) {
  if (item.tipo === 'episodio') {
    const base = item.serie_titulo || item.titulo || 'Contenido';
    if (item.numero_temporada && item.numero_episodio) {
      return `${base} · T${item.numero_temporada}E${item.numero_episodio}`;
    }
    return base;
  }
  return item.titulo || item.nombre || 'Sin titulo';
}

function cardType(item, fallback = '') {
  if (item._type) {
    return item._type;
  }
  if (item.tipo === 'pelicula' || item.tipo === 'serie') {
    return item.tipo;
  }
  if (item.tipo === 'episodio') {
    return 'serie';
  }
  if (fallback === 'pelicula' || fallback === 'serie') {
    return fallback;
  }
  return item.pelicula_id ? 'pelicula' : 'serie';
}

function cardId(item, type) {
  if (type === 'pelicula') {
    return item.pelicula_id || item.id;
  }
  if (type === 'serie') {
    return item.serie_id || item.id;
  }
  return item.id;
}

function cardSubtitle(item, type) {
  const parts = [];
  const year = item.anio || item.anio_lanzamiento;
  if (year) {
    parts.push(year);
  }
  if (type === 'serie' && Number(item.temporadas) > 0) {
    parts.push(`${item.temporadas} temp.`);
  }
  const genres = generosText(item);
  if (genres) {
    parts.push(genres);
  }
  return parts.join(' · ');
}

function cardHtml(item, fallback = '') {
  const type = cardType(item, fallback);
  const id = cardId(item, type);
  const title = item.tipo === 'episodio' ? displayTitle(item) : (item.titulo || item.nombre || 'Sin titulo');
  const score = formatScore(item.calificacion);
  const subtitle = cardSubtitle(item, type);
  const progress = Number(item.porcentaje_visto);
  const progressBar = Number.isFinite(progress) && progress > 0
    ? `<div class="card-progress"><span style="width:${Math.min(100, progress)}%"></span></div>`
    : '';

  return `
    <button class="card" type="button" data-detail-type="${type}" data-detail-id="${id}">
      <div class="card-poster" style="${posterStyle({ ...item, titulo: title })}"></div>
      <span class="card-initial">${escapeHtml(getInitial(title))}</span>
      <div class="card-top">
        <span class="badge type">${type === 'serie' ? 'SERIE' : 'PELICULA'}</span>
        ${score ? `<span class="badge score">★ ${score}</span>` : ''}
      </div>
      <div class="card-body">
        <p class="card-title">${escapeHtml(title)}</p>
        <p class="card-subtitle">${escapeHtml(subtitle)}</p>
      </div>
      ${progressBar}
    </button>
  `;
}

function renderRows(container, sections) {
  const visible = sections.filter((section) => section.items.length > 0);

  if (!visible.length) {
    container.innerHTML = '<p class="muted">No hay contenido para mostrar con este filtro.</p>';
    return;
  }

  container.innerHTML = visible.map((section) => `
    <section class="row">
      <div class="row-head">
        <h2>${escapeHtml(section.title)}</h2>
        <span class="muted">${section.items.length}</span>
      </div>
      <div class="row-scroll">
        ${section.items.map((item) => cardHtml(item, section.type)).join('')}
      </div>
    </section>
  `).join('');
}

function isFavorite(type, id) {
  return state.favorites.find((favorite) => {
    const favoriteType = favorite.tipo;
    const favoriteId = favoriteType === 'pelicula' ? favorite.pelicula_id : favorite.serie_id;
    return favoriteType === type && Number(favoriteId) === Number(id);
  });
}

function matchesGenre(item, genre) {
  if (!genre || genre === 'Todos') {
    return true;
  }
  const genres = Array.isArray(item.generos)
    ? item.generos
    : String(item.generos || '').split(',');
  return genres.map(normalize).includes(normalize(genre));
}

function matchesSearch(item) {
  const query = normalize(state.filters.search);
  if (!query) {
    return true;
  }
  const genres = Array.isArray(item.generos) ? item.generos.join(' ') : item.generos;
  const haystack = normalize([
    item.titulo,
    item.serie_titulo,
    item.descripcion,
    item.nombre,
    item.usuario,
    genres
  ].join(' '));
  return haystack.includes(query);
}

function renderHero() {
  const hero = $('#hero');
  if (!hero) {
    return;
  }

  if (!state.catalog) {
    hero.style.removeProperty('--hero-1');
    hero.style.removeProperty('--hero-2');
    hero.innerHTML = `
      <div class="hero-shade"></div>
      <div class="hero-content">
        <p class="eyebrow">Error de conexion</p>
        <h1>No se pudo cargar el catalogo</h1>
        <p class="hero-description">Verifica que los contenedores esten activos y vuelve a intentarlo.</p>
        <div class="hero-actions">
          <button class="button" type="button" data-retry-catalog>Reintentar</button>
        </div>
      </div>
    `;
    hero.classList.remove('is-loading');
    return;
  }

  const movies = (state.catalog.peliculas || []).map((item) => ({ ...item, _type: 'pelicula' }));
  const series = (state.catalog.series || []).map((item) => ({ ...item, _type: 'serie' }));
  const all = [...movies, ...series].sort((a, b) => {
    return (Number(b.calificacion) || 0) - (Number(a.calificacion) || 0);
  });
  const featured = all[0];

  if (!featured) {
    hero.innerHTML = `
      <div class="hero-shade"></div>
      <div class="hero-content">
        <p class="eyebrow">Catalogo</p>
        <h1>Sin contenido registrado</h1>
        <p class="hero-description">La base de datos streamflix no tiene peliculas ni series.</p>
      </div>
    `;
    hero.classList.remove('is-loading');
    return;
  }

  const colors = colorsFor(featured.titulo);
  const type = featured._type;
  const isSaved = Boolean(isFavorite(type, featured.id));
  const score = formatScore(featured.calificacion);
  const year = featured.anio || featured.anio_lanzamiento;
  const seasonInfo = type === 'serie' && featured.temporadas
    ? `${featured.temporadas} temporada${Number(featured.temporadas) === 1 ? '' : 's'}`
    : '';
  const duration = type === 'pelicula' && featured.duracion_minutos
    ? `${featured.duracion_minutos} min`
    : seasonInfo;

  hero.style.setProperty('--hero-1', colors.c1);
  hero.style.setProperty('--hero-2', colors.c2);
  hero.classList.remove('is-loading');

  hero.innerHTML = `
    <div class="hero-shade"></div>
    <div class="hero-content">
      <p class="eyebrow">${type === 'serie' ? 'Serie destacada' : 'Pelicula destacada'}</p>
      <h1>${escapeHtml(featured.titulo)}</h1>
      <div class="hero-meta">
        ${score ? `<span class="score">★ ${score}</span>` : ''}
        ${year ? `<span>${escapeHtml(year)}</span>` : ''}
        ${duration ? `<span>${escapeHtml(duration)}</span>` : ''}
        ${featured.clasificacion ? `<span class="tag">${escapeHtml(featured.clasificacion)}</span>` : ''}
        ${featured.estado ? `<span class="tag">${escapeHtml(featured.estado.replace('_', ' '))}</span>` : ''}
      </div>
      <p class="hero-description">${escapeHtml(featured.descripcion || 'Sin descripcion disponible.')}</p>
      <div class="hero-actions">
        <button class="button" type="button" data-detail-type="${type}" data-detail-id="${featured.id}">Ver detalle</button>
        <button class="button secondary" type="button" data-toggle-favorite-type="${type}" data-toggle-favorite-id="${featured.id}">
          ${isSaved ? '✓ En Mi lista' : '+ Mi lista'}
        </button>
      </div>
    </div>
  `;
}

function renderHome() {
  renderHero();

  const container = $('#homeRows');
  if (!container || !state.catalog) {
    return;
  }

  const movies = (state.catalog.peliculas || []).map((item) => ({ ...item, _type: 'pelicula' }));
  const series = (state.catalog.series || []).map((item) => ({ ...item, _type: 'serie' }));
  const mixed = [...movies, ...series];

  if (normalize(state.filters.search)) {
    const results = mixed.filter(matchesSearch);
    renderRows(container, [{
      title: `Resultados para "${state.filters.search.trim()}"`,
      items: results,
      type: 'mixed'
    }]);
    return;
  }

  const trending = [...mixed]
    .sort((a, b) => (Number(b.calificacion) || 0) - (Number(a.calificacion) || 0))
    .slice(0, 10);

  const sections = [
    { title: 'Tendencias ahora', items: trending, type: 'mixed' },
    { title: 'Peliculas', items: movies, type: 'pelicula' },
    { title: 'Series', items: series, type: 'serie' }
  ];

  if (state.favorites.length) {
    sections.push({ title: 'Mi lista', items: state.favorites, type: 'favorite' });
  }
  if (state.history.length) {
    sections.push({ title: 'Seguir viendo', items: state.history, type: 'history' });
  }

  renderRows(container, sections);
}

function renderChips(container, kind) {
  if (!container) {
    return;
  }
  const current = state.filters[`${kind}Genre`] || 'Todos';
  const genres = state.catalog?.generos || [];
  const options = ['Todos', ...genres.map((genre) => genre.nombre)];

  container.innerHTML = options.map((name) => `
    <button class="chip ${name === current ? 'active' : ''}" type="button"
            data-chip-kind="${kind}" data-chip-value="${escapeHtml(name)}">
      ${escapeHtml(name)}
    </button>
  `).join('');
}

function renderMovies() {
  const grid = $('#movieGrid');
  if (!grid || !state.catalog) {
    return;
  }
  const genre = state.filters.peliculaGenre;
  const items = (state.catalog.peliculas || [])
    .filter((item) => matchesGenre(item, genre) && matchesSearch(item));
  grid.innerHTML = items.length
    ? items.map((item) => cardHtml(item, 'pelicula')).join('')
    : '<p class="muted">No hay peliculas con este filtro.</p>';
  renderChips($('#movieChips'), 'pelicula');
}

function renderSeries() {
  const grid = $('#seriesGrid');
  if (!grid || !state.catalog) {
    return;
  }
  const genre = state.filters.serieGenre;
  const items = (state.catalog.series || [])
    .filter((item) => matchesGenre(item, genre) && matchesSearch(item));
  grid.innerHTML = items.length
    ? items.map((item) => cardHtml(item, 'serie')).join('')
    : '<p class="muted">No hay series con este filtro.</p>';
  renderChips($('#seriesChips'), 'serie');
}

function renderListView() {
  const grid = $('#favoritesGrid');
  const historyContainer = $('#historyList');
  const profile = state.catalog?.perfiles?.find((item) => Number(item.id) === Number(state.selectedProfileId));

  if ($('#profileLabel')) {
    $('#profileLabel').textContent = profile
      ? `${profile.nombre} · ${profile.usuario || 'perfil'}`
      : 'Selecciona un perfil.';
  }

  if (grid) {
    grid.innerHTML = state.favorites.length
      ? state.favorites.map((item) => cardHtml(item, 'favorite')).join('')
      : '<p class="muted">Todavia no agregaste contenido a Mi lista.</p>';
  }

  if (historyContainer) {
    if (!state.history.length) {
      historyContainer.innerHTML = '<p class="muted">No hay visualizaciones registradas para este perfil.</p>';
    } else {
      historyContainer.innerHTML = state.history.map((item) => {
        const type = item.tipo === 'pelicula' ? 'pelicula' : 'serie';
        const id = type === 'pelicula' ? item.pelicula_id : item.serie_id;
        const title = item.tipo === 'episodio'
          ? `${item.serie_titulo || item.titulo} · T${item.numero_temporada}E${item.numero_episodio}`
          : item.titulo;
        const progress = Math.min(100, Math.max(0, Number(item.porcentaje_visto) || 0));
        return `
          <button class="history-item" type="button" data-detail-type="${type}" data-detail-id="${id}">
            <span class="history-thumb" style="${posterStyle({ ...item, titulo: title })}">${escapeHtml(getInitial(title))}</span>
            <span class="history-body">
              <span class="history-title">${escapeHtml(title)}</span>
              <span class="history-sub">${progress}% visto · ${escapeHtml(item.fecha_visualizacion || '')}</span>
              <span class="mini-progress"><span style="width:${progress}%"></span></span>
            </span>
          </button>
        `;
      }).join('');
    }
  }

  if ($('#historyCount')) {
    $('#historyCount').textContent = `${state.history.length} registro${state.history.length === 1 ? '' : 's'}`;
  }
}

function renderDbStats() {
  const container = $('#dbStats');
  if (!container) {
    return;
  }

  if (!state.dashboard) {
    container.innerHTML = '<div class="stat-card"><div class="label">Base de datos</div><div class="value">—</div><div class="hint">Sin datos del dashboard</div></div>';
    return;
  }

  const summary = state.dashboard.resumen || {};
  const cards = [
    ['Usuarios', summary.usuarios, 'tabla usuarios'],
    ['Perfiles', summary.perfiles, 'tabla perfiles'],
    ['Peliculas', summary.peliculas, 'tabla peliculas'],
    ['Series', summary.series, 'tabla series'],
    ['Generos', summary.generos, 'tabla generos'],
    ['Temporadas', summary.temporadas, 'tabla temporadas'],
    ['Episodios', summary.episodios, 'tabla episodios'],
    ['Visualizaciones', summary.visualizaciones, 'tabla visualizaciones']
  ];

  container.innerHTML = cards.map(([label, value, hint]) => `
    <div class="stat-card">
      <div class="label">${escapeHtml(label)}</div>
      <div class="value">${Number(value || 0).toLocaleString('es-BO')}</div>
      <div class="hint">${escapeHtml(hint)}</div>
    </div>
  `).join('');
}

function renderTableList() {
  const container = $('#tableList');
  if (!container) {
    return;
  }

  if (!state.tables.length) {
    container.innerHTML = '<p class="muted small">No hay tablas disponibles.</p>';
    return;
  }

  if ($('#tableCount')) {
    $('#tableCount').textContent = `${state.tables.length} tablas`;
  }

  container.innerHTML = state.tables.map((table) => `
    <button class="table-item ${table.tabla === state.activeTable ? 'active' : ''}" type="button" data-table="${escapeHtml(table.tabla)}">
      <span>${escapeHtml(table.tabla)}</span>
      <span class="count">${Number(table.total || 0).toLocaleString('es-BO')}</span>
    </button>
  `).join('');
}

function formatCell(value) {
  if (value === null || value === undefined) {
    return '<span class="muted">NULL</span>';
  }
  if (typeof value === 'boolean') {
    return value ? 'Si' : 'No';
  }
  if (typeof value === 'object') {
    return escapeHtml(JSON.stringify(value));
  }
  const text = String(value);
  const shown = text.length > 70 ? `${text.slice(0, 67)}...` : text;
  return `<span title="${escapeHtml(text)}">${escapeHtml(shown)}</span>`;
}

function renderTable() {
  if (!state.tableData) {
    return;
  }
  const { tabla, total, columnas, filas } = state.tableData;
  const table = $('#tablePreview');
  if (!table) {
    return;
  }

  if ($('#tableTitle')) {
    $('#tableTitle').textContent = tabla;
  }
  if ($('#tableMeta')) {
    $('#tableMeta').textContent = `${Number(total || 0).toLocaleString('es-BO')} filas · mostrando ${filas.length}`;
  }

  table.querySelector('thead').innerHTML = `<tr>${columnas.map((column) => `<th>${escapeHtml(column.columna)}</th>`).join('')}</tr>`;
  table.querySelector('tbody').innerHTML = filas.length
    ? filas.map((row) => `<tr>${columnas.map((column) => `<td>${formatCell(row[column.columna])}</td>`).join('')}</tr>`).join('')
    : `<tr><td class="empty-cell" colspan="${Math.max(1, columnas.length)}">Sin registros.</td></tr>`;
}

async function loadTables() {
  const tables = await api('/api/admin/tablas');
  state.tables = tables;
  if (!state.activeTable || !tables.some((table) => table.tabla === state.activeTable)) {
    const preferred = tables.find((table) => table.tabla === 'peliculas') || tables[0];
    state.activeTable = preferred ? preferred.tabla : null;
  }
  renderTableList();
}

async function loadTable(tabla) {
  state.activeTable = tabla;
  renderTableList();

  try {
    state.tableData = await api(`/api/admin/tablas/${encodeURIComponent(tabla)}?limit=50`);
    renderTable();
  } catch (error) {
    if ($('#tableTitle')) {
      $('#tableTitle').textContent = 'Error';
    }
    if ($('#tableMeta')) {
      $('#tableMeta').textContent = '';
    }
    $('#tablePreview').querySelector('thead').innerHTML = '';
    $('#tablePreview').querySelector('tbody').innerHTML = '<tr><td class="empty-cell">No se pudo cargar la tabla.</td></tr>';
    showToast(`No se pudo cargar la tabla ${tabla}`, 'error');
  }
}

async function loadDbView() {
  try {
    if (!state.dashboard) {
      state.dashboard = await api('/api/dashboard');
      renderDbStats();
    }
    if (!state.tables.length) {
      await loadTables();
    } else {
      renderTableList();
    }
    if (state.activeTable) {
      await loadTable(state.activeTable);
    }
  } catch (error) {
    showToast(`No se pudo cargar la vista de base de datos: ${error.message}`, 'error');
  }
}

function formatDuration(seconds) {
  const total = Number(seconds) || 0;
  if (total < 60) {
    return `${total}s`;
  }
  const minutes = Math.floor(total / 60);
  if (minutes < 60) {
    return `${minutes}m ${total % 60}s`;
  }
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

function statusCard(name, status, details, options = {}) {
  const hasStatus = Boolean(status);
  const ok = Boolean(status?.ok);
  const degraded = Boolean(status?.degraded || options.warn);
  const className = !hasStatus ? 'warn' : !ok ? 'down' : degraded ? 'warn' : 'ok';
  const stateText = !hasStatus ? 'SIN DATOS' : !ok ? 'CAIDA' : degraded ? 'DEGRADADA' : 'OPERATIVA';

  return `
    <article class="status-card ${className}">
      <div class="status-head">
        <span class="status-name"><span class="status-dot"></span>${escapeHtml(name)}</span>
        <span class="status-state">${stateText}</span>
      </div>
      <div class="status-details">
        ${details.map(([label, value]) => `<span><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value ?? '—')}</span>`).join('')}
      </div>
    </article>
  `;
}

function renderStatus() {
  const container = $('#statusGrid');
  if (!container) {
    return;
  }

  const lb = state.status.lb;
  const api1 = state.status.api1;
  const api2 = state.status.api2;
  const databaseUp = Boolean(lb?.ok && lb?.data?.database === 'up');

  const apiDetails = (status) => {
    if (!status) {
      return [['Estado', 'Sin respuesta del balanceador']];
    }
    if (!status.ok) {
      const error = status.error === 'HTTP 504'
        ? 'Sin respuesta (timeout)'
        : status.error || 'Sin respuesta';
      return [['Error', error]];
    }
    return [
      ['Instancia', status.data?.instance || '—'],
      ['Peticiones', status.data?.requests ?? '—'],
      ['Uptime', formatDuration(status.data?.uptimeSeconds)],
      ['Base de datos', status.data?.database || '—']
    ];
  };

  const cards = [
    statusCard('API 1', api1, apiDetails(api1)),
    statusCard('API 2', api2, apiDetails(api2)),
    statusCard('Balanceador Nginx', lb, [
      ['Ultima instancia', state.lastInstance || '—'],
      ['Failover', 'proxy_next_upstream'],
      ['URL', window.location.origin]
    ]),
    statusCard('Base de datos MariaDB', lb ? { ok: databaseUp } : null, [
      ['Host', 'db:3306'],
      ['Base', 'streamflix'],
      ['Volumen', 'db_data'],
      ['Estado', databaseUp ? 'Conectada' : 'Sin respuesta']
    ])
  ];

  container.innerHTML = cards.join('');
}

function addStatusLog(level, text) {
  state.statusLog.unshift({
    level,
    text,
    time: new Date().toLocaleTimeString('es-BO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
  });
  state.statusLog = state.statusLog.slice(0, 30);
  renderStatusLog();
}

function renderStatusLog() {
  const container = $('#failoverLog');
  if (!container) {
    return;
  }

  if (!state.statusLog.length) {
    container.innerHTML = '<p class="muted small">Sin eventos registrados.</p>';
    return;
  }

  container.innerHTML = state.statusLog.map((entry) => `
    <div class="log-entry ${entry.level}">
      <span class="log-time">${escapeHtml(entry.time)}</span>
      <span>${escapeHtml(entry.text)}</span>
    </div>
  `).join('');
}

function levelLabel(level) {
  return level === 'critical' ? 'Critico' : level === 'warning' ? 'Alerta' : 'Normal';
}

function metricBar(value, threshold, level) {
  const ratio = threshold > 0 ? Math.min(100, Math.max(2, (value / threshold) * 100)) : 0;
  return `
    <span class="meter">
      <span class="meter-track"><span class="meter-fill ${level}" style="width:${ratio}%"></span></span>
    </span>
  `;
}

function sparklineSvg(values, color = 'var(--blue)') {
  const data = Array.isArray(values) ? values.filter((value) => Number.isFinite(Number(value))) : [];
  const width = 100;
  const height = 28;

  if (data.length < 2) {
    return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><line x1="0" y1="${height - 4}" x2="${width}" y2="${height - 4}" stroke="rgba(255,255,255,0.18)" stroke-width="1" stroke-dasharray="3 3"></line></svg>`;
  }

  const max = Math.max(...data) || 1;
  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - 3 - (Math.max(0, Number(value)) / max) * (height - 6);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');

  return `<svg class="sparkline" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><polyline points="${points}" style="stroke:${color}"></polyline></svg>`;
}

function renderMetricsSummary() {
  const container = $('#metricsSummary');
  if (!container) {
    return;
  }

  const instances = ['api1', 'api2'].map((id) => state.metrics[id]).filter(Boolean);
  if (!instances.length) {
    container.innerHTML = '<div class="metric-summary-card"><div class="label">Monitoreo</div><div class="value">Sin datos</div><div class="hint">No se pudo consultar /metrics en las instancias.</div></div>';
    return;
  }

  const highestCpu = Math.max(...instances.map((m) => Number(m.cpu?.percent) || 0));
  const highestMemory = Math.max(...instances.map((m) => Number(m.memory?.percent) || 0));
  const avgLatency = instances.reduce((total, m) => total + (Number(m.latency?.avgMs) || 0), 0) / instances.length;
  const totalRequests = instances.reduce((total, m) => total + (Number(m.requests?.total) || 0), 0);
  const simulated = instances.filter((m) => m.simulatedFailure).length;
  const overall = instances.some((m) => m.status === 'critical')
    ? 'critical'
    : instances.some((m) => m.status === 'warning')
      ? 'warning'
      : 'ok';

  const cards = [
    ['Estado global', levelLabel(overall), `${instances.length} instancia(s) monitoreadas`, overall],
    ['CPU mas alta', `${highestCpu.toFixed(1)}%`, 'porcentaje de proceso', highestCpu >= 70 ? 'warning' : 'ok'],
    ['Memoria mas alta', `${highestMemory.toFixed(1)}%`, 'del limite del contenedor', highestMemory >= 80 ? 'warning' : 'ok'],
    ['Latencia media', `${avgLatency.toFixed(0)} ms`, 'promedio de las instancias', avgLatency >= 500 ? 'warning' : 'ok'],
    ['Peticiones acumuladas', totalRequests.toLocaleString('es-BO'), simulated ? `${simulated} falla(s) simulada(s)` : 'sin fallas simuladas', simulated ? 'critical' : 'ok']
  ];

  container.innerHTML = cards.map(([label, value, hint, level]) => `
    <div class="metric-summary-card">
      <div class="label">${escapeHtml(label)}</div>
      <div class="value ${level === 'critical' ? 'accent' : ''}">${escapeHtml(value)}</div>
      <div class="hint">${escapeHtml(hint)}</div>
    </div>
  `).join('');
}

function renderThresholds() {
  const grid = $('#thresholdGrid');
  const updated = $('#metricsUpdated');
  if (!grid) {
    return;
  }

  if (updated) {
    updated.textContent = state.metrics.updatedAt
      ? `Actualizado ${new Date(state.metrics.updatedAt).toLocaleTimeString('es-BO')}`
      : 'Esperando datos...';
  }

  renderMetricsSummary();

  const table = $('#thresholdsTable');
  if (table) {
    const columns = ['Instancia', 'Estado', 'CPU', 'Memoria', 'Latencia', 'Peticiones/s', 'Errores'];
    table.querySelector('thead').innerHTML = `<tr>${columns.map((column) => `<th>${column}</th>`).join('')}</tr>`;
    table.querySelector('tbody').innerHTML = ['api1', 'api2'].map((id) => {
      const m = state.metrics[id];
      if (!m) {
        return `<tr><td>${id}</td><td><span class="level-badge critical">Sin datos</span></td><td colspan="5" class="muted">No se pudo consultar /metrics</td></tr>`;
      }
      const overall = m.simulatedFailure ? 'critical' : m.status;
      return `
        <tr>
          <td>${id}<span class="mini-caption">${m.simulatedFailure ? 'falla simulada' : levelLabel(m.status)}</span></td>
          <td><span class="level-badge ${overall}">${m.simulatedFailure ? 'Falla' : levelLabel(m.status)}</span></td>
          <td>${metricBar(Number(m.cpu.percent), Number(m.cpu.threshold), m.cpu.status)} ${Number(m.cpu.percent).toFixed(1)}%</td>
          <td>${metricBar(Number(m.memory.percent), Number(m.memory.threshold), m.memory.status)} ${Number(m.memory.percent).toFixed(1)}%</td>
          <td>${metricBar(Number(m.latency.avgMs), Number(m.latency.threshold), m.latency.status)} ${Number(m.latency.avgMs).toFixed(1)} ms</td>
          <td>${metricBar(Number(m.requests.rate), Number(m.requests.threshold), m.requests.status)} ${Number(m.requests.rate).toFixed(1)}/s</td>
          <td>${metricBar(Number(m.errors.percent), Number(m.errors.threshold), m.errors.status)} ${Number(m.errors.percent).toFixed(1)}%</td>
        </tr>
      `;
    }).join('');
  }

  const ids = ['api1', 'api2'];
  grid.innerHTML = ids.map((id) => {
    const m = state.metrics[id];
    if (!m) {
      return `
        <div class="threshold-card">
          <div class="threshold-card-head">
            <h3><span class="status-dot"></span>${id}</h3>
            <span class="level-badge critical">Sin datos</span>
          </div>
          <p class="muted small">No se pudo consultar /metrics en ${id}. Revisa que el contenedor este activo.</p>
        </div>
      `;
    }

    const history = state.metrics.history[id] || [];
    const cpuHistory = history.map((entry) => entry.cpu);
    const latencyHistory = history.map((entry) => entry.latency);
    const overallLevel = m.simulatedFailure ? 'critical' : m.status;
    const overallText = m.simulatedFailure ? 'Falla simulada' : levelLabel(m.status);

    const rows = [
      ['CPU', `${Number(m.cpu.percent).toFixed(1)}%`, m.cpu.percent, m.cpu.threshold, m.cpu.status, `${m.cpu.cores} nucleo(s) visibles`],
      ['Memoria', `${Number(m.memory.percent).toFixed(1)}%`, m.memory.percent, m.memory.threshold, m.memory.status, `${m.memory.usedMb} MB de ${m.memory.limitMb} MB (${m.memory.source})`],
      ['Latencia', `${Number(m.latency.avgMs).toFixed(1)} ms`, m.latency.avgMs, m.latency.threshold, m.latency.status, `p95 ${m.latency.p95Ms} ms · umbral ${m.latency.threshold} ms`],
      ['Peticiones', `${Number(m.requests.rate).toFixed(1)}/s`, m.requests.rate, m.requests.threshold, m.requests.status, `${m.requests.active} activas · ${m.requests.total} totales`],
      ['Errores', `${Number(m.errors.percent).toFixed(1)}%`, m.errors.percent, m.errors.threshold, m.errors.status, `${m.errors.total} respuestas 5xx · umbral ${m.errors.threshold}%`]
    ];

    return `
      <div class="threshold-card">
        <div class="threshold-card-head">
          <h3><span class="status-dot"></span>${id}</h3>
          <span class="level-badge ${overallLevel}">${escapeHtml(overallText)}</span>
        </div>
        ${rows.map(([name, reading, value, threshold, level, caption]) => `
          <div class="threshold-metric">
            <span class="name">${name}</span>
            ${metricBar(Number(value), Number(threshold), level)}
            <span class="reading">${escapeHtml(reading)}</span>
          </div>
          <p class="threshold-note" style="margin:-0.3rem 0 0.35rem;padding:0;border:0;font-size:0.68rem;">${escapeHtml(caption)}</p>
        `).join('')}
        <div class="sparkline-grid">
          <div class="sparkline-box">
            <span>CPU historica</span>
            ${sparklineSvg(cpuHistory, 'var(--blue)')}
          </div>
          <div class="sparkline-box">
            <span>Latencia historica</span>
            ${sparklineSvg(latencyHistory, 'var(--amber)')}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderControlInstances() {
  const container = $('#controlInstances');
  if (!container) {
    return;
  }

  container.innerHTML = ['api1', 'api2'].map((id) => {
    const m = state.metrics[id];
    const health = state.status[id];
    const failing = Boolean(m?.simulatedFailure);
    const status = health && !health.ok ? 'CAIDA' : failing ? 'FALLA SIMULADA' : 'OPERATIVA';
    const level = failing || (health && !health.ok) ? 'critical' : 'ok';

    return `
      <div class="instance-control-card">
        <div class="instance-control-top">
          <span class="instance-control-name"><span class="status-dot"></span>${id}</span>
          <span class="level-badge ${level}">${status}</span>
        </div>
        <div class="instance-control-metrics">
          <span>CPU <strong>${m ? `${Number(m.cpu.percent).toFixed(1)}%` : '—'}</strong></span>
          <span>Mem <strong>${m ? `${Number(m.memory.percent).toFixed(1)}%` : '—'}</strong></span>
          <span>Latencia <strong>${m ? `${Number(m.latency.avgMs).toFixed(1)} ms` : '—'}</strong></span>
          <span>Peticiones <strong>${m ? Number(m.requests.total) : '—'}</strong></span>
        </div>
        <div class="instance-actions">
          <button class="button ghost" type="button" data-admin-instance="${id}" data-admin-action="simulate-failure" ${failing ? 'disabled' : ''}>Simular falla</button>
          <button class="button ghost" type="button" data-admin-instance="${id}" data-admin-action="recover" ${failing ? '' : 'disabled'}>Recuperar</button>
        </div>
      </div>
    `;
  }).join('');
}

async function fetchMetricsFor(instance) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(`/${instance}/metrics`, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) {
      return null;
    }
    return await response.json();
  } catch (error) {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function refreshMetrics() {
  const [api1, api2] = await Promise.all([fetchMetricsFor('api1'), fetchMetricsFor('api2')]);
  state.metrics.api1 = api1;
  state.metrics.api2 = api2;
  state.metrics.history.api1 = Array.isArray(api1?.history) ? api1.history : [];
  state.metrics.history.api2 = Array.isArray(api2?.history) ? api2.history : [];
  const stamps = [api1?.timestamp, api2?.timestamp].filter(Boolean).map((value) => new Date(value).getTime());
  state.metrics.updatedAt = stamps.length ? Math.max(...stamps) : null;

  renderThresholds();
  renderControlInstances();
}

async function adminAction(instance, action) {
  try {
    const response = await fetch(`/${instance}/admin/${action}`, { method: 'POST', cache: 'no-store' });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error || `HTTP ${response.status}`);
    }
    showToast(data?.message || `${instance}: ${action} aplicado.`, 'ok');
    await refreshMetrics();
    await checkStatus();
  } catch (error) {
    showToast(`No se pudo aplicar la accion en ${instance}: ${error.message}`, 'error');
  }
}

function setBalanceMode(mode) {
  state.control.balanceMode = mode;
  $$('#balanceModes .mode-button').forEach((button) => {
    button.classList.toggle('active', button.dataset.balanceMode === mode);
  });
  const hint = $('#balanceHint');
  if (hint) {
    hint.textContent = mode === 'auto'
      ? 'El trafico se envia al balanceador y Nginx elige la instancia.'
      : `El trafico de la prueba se envia directamente a ${mode}, sin pasar por el balanceador.`;
  }
}

function renderLoadResults(result) {
  const container = $('#loadResults');
  const summary = $('#loadSummary');
  if (!container) {
    return;
  }

  if (!result) {
    container.innerHTML = '<p class="muted small">Ejecuta una prueba para ver la distribucion entre api1 y api2.</p>';
    if (summary) {
      summary.textContent = 'Sin pruebas ejecutadas';
    }
    return;
  }

  const total = result.total || 0;
  const p1 = total ? (result.byInstance.api1 / total) * 100 : 0;
  const p2 = total ? (result.byInstance.api2 / total) * 100 : 0;
  const other = total ? (result.byInstance.other / total) * 100 : 0;
  const avgLatency = result.durations.length
    ? result.durations.reduce((sum, value) => sum + value, 0) / result.durations.length
    : 0;
  const sorted = [...result.durations].sort((a, b) => a - b);
  const p95 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 0;

  if (summary) {
    summary.textContent = `${result.ok}/${total} exitosas · ${result.durationMs.toFixed(0)} ms totales`;
  }

  container.innerHTML = `
    <div class="load-stats">
      <div class="load-stat"><div class="label">Peticiones</div><div class="value">${total}</div></div>
      <div class="load-stat"><div class="label">Exitosas</div><div class="value">${result.ok}</div></div>
      <div class="load-stat"><div class="label">Errores</div><div class="value">${result.errors}</div></div>
      <div class="load-stat"><div class="label">Latencia media</div><div class="value">${avgLatency.toFixed(1)} ms</div></div>
      <div class="load-stat"><div class="label">p95</div><div class="value">${p95.toFixed(1)} ms</div></div>
      <div class="load-stat"><div class="label">Modo</div><div class="value">${escapeHtml(result.mode === 'auto' ? 'Nginx' : result.mode)}</div></div>
    </div>
    <div class="distribution">
      <div class="distribution-row">
        <span>api1</span>
        <span class="distribution-track"><span class="distribution-fill" style="width:${p1}%"></span></span>
        <span class="reading">${result.byInstance.api1} (${p1.toFixed(1)}%)</span>
      </div>
      <div class="distribution-row">
        <span>api2</span>
        <span class="distribution-track"><span class="distribution-fill api2" style="width:${p2}%"></span></span>
        <span class="reading">${result.byInstance.api2} (${p2.toFixed(1)}%)</span>
      </div>
      ${result.byInstance.other ? `
        <div class="distribution-row">
          <span>otras</span>
          <span class="distribution-track"><span class="distribution-fill errors" style="width:${other}%"></span></span>
          <span class="reading">${result.byInstance.other} (${other.toFixed(1)}%)</span>
        </div>
      ` : ''}
    </div>
    ${result.errorMessages.length ? `
      <div class="load-error-list">
        ${result.errorMessages.slice(0, 12).map((message) => `<span>${escapeHtml(message)}</span>`).join('')}
      </div>
    ` : '<p class="muted small">Sin errores en esta prueba.</p>'}
  `;
}

async function runLoadTest() {
  if (state.control.running) {
    return;
  }

  const countInput = $('#loadCount');
  const concurrencyInput = $('#loadConcurrency');
  const pathSelect = $('#loadPath');
  const total = Math.max(1, Math.min(500, Number(countInput?.value) || 40));
  const concurrency = Math.max(1, Math.min(30, Number(concurrencyInput?.value) || 8));
  const resource = pathSelect?.value || '/catalogo';
  const mode = state.control.balanceMode;
  const prefix = mode === 'auto' ? '/api' : `/${mode}/api`;
  const url = `${prefix}${resource}`;

  state.control.running = true;
  const runButton = $('#runLoad');
  if (runButton) {
    runButton.disabled = true;
    runButton.textContent = 'Ejecutando...';
  }
  const progress = $('#loadProgress');
  const progressBar = progress?.querySelector('.bar span');
  const progressText = $('#loadProgressText');
  progress?.classList.remove('hidden');

  const result = {
    total,
    ok: 0,
    errors: 0,
    byInstance: { api1: 0, api2: 0, other: 0 },
    durations: [],
    errorMessages: [],
    mode,
    resource,
    durationMs: 0
  };
  const startedAt = performance.now();
  let nextIndex = 0;
  let finished = 0;

  const updateProgress = () => {
    const percent = Math.round((finished / total) * 100);
    if (progressBar) {
      progressBar.style.width = `${percent}%`;
    }
    if (progressText) {
      progressText.textContent = `${finished}/${total} peticiones completadas (${percent}%)`;
    }
  };
  updateProgress();

  const worker = async () => {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= total) {
        return;
      }

      const requestStarted = performance.now();
      try {
        const response = await fetch(url, { cache: 'no-store' });
        const duration = performance.now() - requestStarted;
        result.durations.push(duration);

        let body = null;
        if (!response.ok) {
          body = await response.json().catch(() => null);
        }

        const instance = response.headers.get('X-API-Instance');
        if (instance === 'api1') {
          result.byInstance.api1 += 1;
        } else if (instance === 'api2') {
          result.byInstance.api2 += 1;
        } else {
          result.byInstance.other += 1;
        }

        if (response.ok) {
          result.ok += 1;
        } else {
          result.errors += 1;
          result.errorMessages.push(`HTTP ${response.status}${body?.error ? `: ${body.error}` : ''}`);
        }
      } catch (error) {
        result.errors += 1;
        result.errorMessages.push(error.message);
      }

      finished += 1;
      updateProgress();
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker));
  result.durationMs = performance.now() - startedAt;

  state.control.running = false;
  state.control.lastResult = result;
  if (runButton) {
    runButton.disabled = false;
    runButton.textContent = 'Ejecutar prueba de carga';
  }
  if (progressText) {
    progressText.textContent = `Completado: ${total} peticiones en ${(result.durationMs / 1000).toFixed(2)} s`;
  }

  renderLoadResults(result);
  await refreshMetrics();
  await checkStatus();
  showToast(`Prueba completada: ${result.ok}/${total} exitosas.`, result.errors ? 'error' : 'ok');
}

async function resetAllMetrics() {
  try {
    await Promise.all([
      fetch('/api1/admin/reset-metrics', { method: 'POST', cache: 'no-store' }),
      fetch('/api2/admin/reset-metrics', { method: 'POST', cache: 'no-store' })
    ]);
    state.metrics.history.api1 = [];
    state.metrics.history.api2 = [];
    state.control.lastResult = null;
    renderLoadResults(null);
    await refreshMetrics();
    await checkStatus();
    showToast('Metricas de ambas instancias reiniciadas.', 'ok');
  } catch (error) {
    showToast(`No se pudieron reiniciar las metricas: ${error.message}`, 'error');
  }
}

function updateServedPill() {
  const pill = $('#servedBy');
  if (!pill) {
    return;
  }

  const lbDown = state.status.lb && !state.status.lb.ok;
  const dbDown = state.status.lb?.ok && state.status.lb?.data?.database === 'down';
  const downApis = [
    state.status.api1 && !state.status.api1.ok ? 'api1' : null,
    state.status.api2 && !state.status.api2.ok ? 'api2' : null
  ].filter(Boolean);

  pill.innerHTML = `<span class="dot"></span> ${escapeHtml(state.lastInstance || (lbDown ? 'sin conexion' : 'conectando...'))}`;
  pill.classList.toggle('is-warn', downApis.length === 1 || dbDown);
  pill.classList.toggle('is-down', downApis.length === 2 || Boolean(lbDown));
}

function updateFailoverBanner() {
  const banner = $('#failoverBanner');
  const text = $('#failoverText');
  if (!banner || !text) {
    return;
  }

  const lb = state.status.lb;
  if (lb && !lb.ok) {
    banner.classList.remove('hidden');
    banner.classList.add('critical');
    text.textContent = 'No hay conexion con el balanceador Nginx. Revisa que los contenedores esten activos.';
    return;
  }

  if (lb?.ok && lb?.data?.database === 'down') {
    banner.classList.remove('hidden');
    banner.classList.add('critical');
    text.textContent = 'La base de datos MariaDB no responde. Las APIs siguen activas, pero no pueden consultar el catalogo.';
    return;
  }

  banner.classList.remove('critical');
  const downApis = [
    state.status.api1 && !state.status.api1.ok ? 'api1' : null,
    state.status.api2 && !state.status.api2.ok ? 'api2' : null
  ].filter(Boolean);

  if (!downApis.length) {
    banner.classList.add('hidden');
    return;
  }

  banner.classList.remove('hidden');
  if (downApis.length === 1) {
    const active = downApis[0] === 'api1' ? 'api2' : 'api1';
    text.textContent = `${downApis[0]} no responde. Nginx esta enrutando el trafico hacia ${active}; el frontend y la base de datos siguen operativos.`;
  } else {
    text.textContent = 'Ambas APIs no responden. El frontend carga, pero no puede consultar la base de datos hasta que una instancia vuelva.';
  }
}

function trackStatusChanges(snapshot) {
  if (!state.statusSnapshot) {
    addStatusLog('ok', 'Monitoreo iniciado. Esperando eventos del sistema.');
    if (!snapshot.api1) {
      addStatusLog('down', 'api1 no responde al iniciar el monitoreo.');
    }
    if (!snapshot.api2) {
      addStatusLog('down', 'api2 no responde al iniciar el monitoreo.');
    }
    if (!snapshot.db) {
      addStatusLog('down', 'La base de datos no responde al iniciar el monitoreo.');
    }
    state.statusSnapshot = snapshot;
    return;
  }

  const previous = state.statusSnapshot;
  if (previous.api1 !== snapshot.api1) {
    addStatusLog(snapshot.api1 ? 'ok' : 'down', snapshot.api1 ? 'api1 volvio a responder.' : 'api1 dejo de responder.');
  }
  if (previous.api2 !== snapshot.api2) {
    addStatusLog(snapshot.api2 ? 'ok' : 'down', snapshot.api2 ? 'api2 volvio a responder.' : 'api2 dejo de responder.');
  }
  if (previous.db !== snapshot.db) {
    addStatusLog(snapshot.db ? 'ok' : 'down', snapshot.db ? 'Base de datos conectada.' : 'Base de datos sin respuesta.');
  }

  state.statusSnapshot = snapshot;
}

async function fetchHealth(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const response = await fetch(path, { signal: controller.signal, cache: 'no-store' });
    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }
    if (data && data.simulatedFailure) {
      return { ok: false, error: 'Falla simulada', data, simulated: true };
    }
    if (response.ok || (response.status === 503 && data)) {
      return { ok: true, degraded: !response.ok, data };
    }
    return { ok: false, error: `HTTP ${response.status}`, data };
  } catch (error) {
    return {
      ok: false,
      error: error.name === 'AbortError' ? 'Tiempo de espera agotado' : error.message
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function checkStatus() {
  const [lb, api1, api2] = await Promise.all([
    fetchHealth('/api/health'),
    fetchHealth('/api1/health'),
    fetchHealth('/api2/health')
  ]);

  state.status = { lb, api1, api2 };
  if (lb.ok && lb.data?.instance) {
    state.lastInstance = lb.data.instance;
  }

  const snapshot = {
    api1: api1.ok,
    api2: api2.ok,
    db: Boolean(lb.ok && lb.data?.database === 'up')
  };

  trackStatusChanges(snapshot);
  renderStatus();
  updateServedPill();
  updateFailoverBanner();
}

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, { ...options, headers, cache: 'no-store' });
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  const instance = response.headers.get('X-API-Instance');
  if (instance) {
    state.lastInstance = instance;
    updateServedPill();
  }

  if (!response.ok) {
    throw new Error(data?.error || `HTTP ${response.status}`);
  }

  return data;
}

function updateProfileChrome() {
  const profile = state.catalog?.perfiles?.find((item) => Number(item.id) === Number(state.selectedProfileId));
  if ($('#profileAvatar') && profile) {
    $('#profileAvatar').textContent = getInitial(profile.nombre);
  }
  if ($('#profileLabel')) {
    $('#profileLabel').textContent = profile
      ? `${profile.nombre} · ${profile.usuario || 'perfil'}`
      : 'Selecciona un perfil.';
  }
}

function populateProfiles() {
  const select = $('#profileSelect');
  const profiles = state.catalog?.perfiles || [];

  if (!select) {
    return;
  }

  if (!profiles.length) {
    select.innerHTML = '<option>Sin perfiles</option>';
    select.disabled = true;
    return;
  }

  select.disabled = false;
  let saved = null;
  try {
    saved = Number(localStorage.getItem('streamflix.profile'));
  } catch (error) {
    saved = null;
  }

  const selected = profiles.find((profile) => Number(profile.id) === saved) || profiles[0];
  state.selectedProfileId = Number(selected.id);
  select.innerHTML = profiles.map((profile) => `
    <option value="${profile.id}" ${Number(profile.id) === state.selectedProfileId ? 'selected' : ''}>
      ${escapeHtml(profile.nombre)} · ${escapeHtml(profile.usuario || 'perfil')}
    </option>
  `).join('');
  updateProfileChrome();
}

async function loadProfileData() {
  if (!state.selectedProfileId) {
    state.favorites = [];
    state.history = [];
    return;
  }

  const [favorites, history] = await Promise.allSettled([
    api(`/api/perfiles/${state.selectedProfileId}/favoritos`),
    api(`/api/perfiles/${state.selectedProfileId}/visualizaciones`)
  ]);

  state.favorites = favorites.status === 'fulfilled' ? favorites.value : [];
  state.history = history.status === 'fulfilled' ? history.value : [];
}

async function loadCatalog() {
  let results = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    results = await Promise.allSettled([
      api('/api/catalogo'),
      api('/api/dashboard')
    ]);
    if (results[0].status === 'fulfilled') {
      break;
    }
    if (attempt === 1) {
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
  }

  try {
    const [catalogResult, dashboardResult] = results;
    if (catalogResult.status !== 'fulfilled') {
      throw catalogResult.reason;
    }

    state.catalog = catalogResult.value;
    state.dashboard = dashboardResult.status === 'fulfilled' ? dashboardResult.value : null;

    populateProfiles();
    await loadProfileData();

    renderHome();
    renderMovies();
    renderSeries();
    renderListView();
    renderDbStats();

    if (state.activeView === 'db') {
      loadDbView();
    }
  } catch (error) {
    state.catalog = null;
    renderHero();
    showToast(`No se pudo cargar el catalogo: ${error.message}`, 'error');
  }
}

async function openDetail(type, id) {
  if (!id) {
    return;
  }

  try {
    const path = type === 'serie' ? `/api/series/${id}` : `/api/peliculas/${id}`;
    const data = await api(path);
    state.detail = { type, data };
    renderModal();
    openModal();
  } catch (error) {
    showToast(`No se pudo abrir el detalle: ${error.message}`, 'error');
  }
}

function renderSeasons(temporadas) {
  if (!temporadas?.length) {
    return '<p class="muted small">Sin temporadas registradas.</p>';
  }

  return `
    <div class="seasons">
      ${temporadas.map((temporada, index) => `
        <details class="season" ${index === 0 ? 'open' : ''}>
          <summary>
            <span>${escapeHtml(temporada.titulo || `Temporada ${temporada.numero_temporada}`)}</span>
            <span class="muted small">${temporada.episodios.length} episodio${temporada.episodios.length === 1 ? '' : 's'}</span>
          </summary>
          ${temporada.episodios.map((episodio) => `
            <div class="episode">
              <span>
                <span class="ep-number">${episodio.numero_episodio}</span>
                ${escapeHtml(episodio.titulo)}
              </span>
              <span class="ep-duration">
                ${episodio.duracion_minutos ? `${episodio.duracion_minutos} min` : ''}
                <button class="button ghost" type="button" data-watch-episode="${episodio.id}">Ver</button>
              </span>
            </div>
          `).join('')}
        </details>
      `).join('')}
    </div>
  `;
}

function renderModal() {
  if (!state.detail) {
    return;
  }

  const { type, data } = state.detail;
  const title = data.titulo || 'Sin titulo';
  const colors = colorsFor(title);
  const saved = Boolean(isFavorite(type, data.id));
  const score = formatScore(data.calificacion);
  const year = data.anio || data.anio_lanzamiento;
  const genres = Array.isArray(data.generos) ? data.generos : String(data.generos || '').split(',').filter(Boolean);
  const firstEpisode = type === 'serie'
    ? (data.temporadas || []).flatMap((temporada) => temporada.episodios || [])[0]
    : null;
  const duration = type === 'pelicula'
    ? (data.duracion_minutos ? `${data.duracion_minutos} min` : '')
    : `${(data.temporadas || []).length} temporada${(data.temporadas || []).length === 1 ? '' : 's'}`;

  const content = `
    <div class="modal-hero" style="--c1:${colors.c1};--c2:${colors.c2}">
      <div>
        <p class="eyebrow">${type === 'serie' ? 'Serie' : 'Pelicula'}</p>
        <h2 id="modalTitle">${escapeHtml(title)}</h2>
        <div class="modal-meta">
          ${score ? `<span class="score">★ ${score}</span>` : ''}
          ${year ? `<span>${escapeHtml(year)}</span>` : ''}
          ${duration ? `<span>${escapeHtml(duration)}</span>` : ''}
          ${data.clasificacion ? `<span>${escapeHtml(data.clasificacion)}</span>` : ''}
          ${data.estado ? `<span>${escapeHtml(data.estado.replace('_', ' '))}</span>` : ''}
        </div>
      </div>
    </div>
    <div class="modal-body">
      <p class="modal-description">${escapeHtml(data.descripcion || 'Sin descripcion disponible.')}</p>
      <div class="modal-tags">
        ${genres.map((genre) => `<span>${escapeHtml(String(genre).trim())}</span>`).join('')}
      </div>
      <div class="modal-actions">
        <button class="button" type="button" data-modal-favorite>
          ${saved ? '✓ En Mi lista' : '+ Mi lista'}
        </button>
        ${type === 'pelicula'
          ? '<button class="button secondary" type="button" data-modal-watch="movie">Marcar como visto</button>'
          : firstEpisode
            ? `<button class="button secondary" type="button" data-modal-watch="first-episode">Ver primer episodio</button>`
            : ''
        }
      </div>
      ${type === 'serie' ? renderSeasons(data.temporadas) : ''}
    </div>
  `;

  $('#modalContent').innerHTML = content;
}

function openModal() {
  const modal = $('#detailModal');
  if (!modal) {
    return;
  }
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  const modal = $('#detailModal');
  if (!modal) {
    return;
  }
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  state.detail = null;
}

async function toggleFavorite(type, id) {
  if (!state.selectedProfileId) {
    showToast('Selecciona un perfil para usar Mi lista.', 'error');
    return;
  }

  try {
    const existing = isFavorite(type, id);
    if (existing) {
      await api(`/api/favoritos/${existing.id}`, { method: 'DELETE' });
      showToast('Eliminado de Mi lista.', 'ok');
    } else {
      const body = type === 'pelicula' ? { pelicula_id: id } : { serie_id: id };
      await api(`/api/perfiles/${state.selectedProfileId}/favoritos`, {
        method: 'POST',
        body: JSON.stringify(body)
      });
      showToast('Agregado a Mi lista.', 'ok');
    }

    await loadProfileData();
    renderHome();
    renderListView();
    if (state.detail) {
      renderModal();
    }
  } catch (error) {
    showToast(`No se pudo actualizar Mi lista: ${error.message}`, 'error');
  }
}

async function recordView(payload) {
  if (!state.selectedProfileId) {
    showToast('Selecciona un perfil para registrar visualizaciones.', 'error');
    return;
  }

  try {
    await api(`/api/perfiles/${state.selectedProfileId}/visualizaciones`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, porcentaje_visto: 100 })
    });
    showToast('Visualizacion registrada.', 'ok');
    await loadProfileData();
    renderHome();
    renderListView();
    if (state.detail) {
      renderModal();
    }
  } catch (error) {
    showToast(`No se pudo registrar la visualizacion: ${error.message}`, 'error');
  }
}

function setView(view) {
  const validViews = ['home', 'peliculas', 'series', 'lista', 'db', 'status', 'umbrales', 'control'];
  if (!validViews.includes(view)) {
    return;
  }

  state.activeView = view;
  $$('.nav-link').forEach((button) => {
    button.classList.toggle('active', button.dataset.view === view);
  });
  $$('.view').forEach((section) => {
    section.classList.toggle('active', section.id === `view-${view}`);
  });

  if (view === 'db') {
    loadDbView();
  }
  if (view === 'status') {
    checkStatus();
  }
  if (view === 'umbrales' || view === 'control') {
    refreshMetrics();
    checkStatus();
  }
  if (view === 'lista') {
    renderListView();
  }

  if (window.location.hash !== `#${view}`) {
    window.history.replaceState(null, '', `#${view}`);
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showToast(message, type = '') {
  const toast = $('#toast');
  if (!toast) {
    return;
  }
  toast.textContent = message;
  toast.className = `toast show ${type}`.trim();
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => {
    toast.className = 'toast';
  }, 3400);
}

function bindEvents() {
  document.addEventListener('click', async (event) => {
    const viewButton = event.target.closest('[data-view]');
    if (viewButton) {
      event.preventDefault();
      setView(viewButton.dataset.view);
      return;
    }

    const detailButton = event.target.closest('[data-detail-type]');
    if (detailButton) {
      event.preventDefault();
      await openDetail(detailButton.dataset.detailType, Number(detailButton.dataset.detailId));
      return;
    }

    if (event.target.closest('[data-close-modal]')) {
      closeModal();
      return;
    }

    const chip = event.target.closest('[data-chip-kind]');
    if (chip) {
      const kind = chip.dataset.chipKind;
      state.filters[`${kind}Genre`] = chip.dataset.chipValue;
      if (kind === 'pelicula') {
        renderMovies();
      } else {
        renderSeries();
      }
      return;
    }

    const tableButton = event.target.closest('[data-table]');
    if (tableButton) {
      await loadTable(tableButton.dataset.table);
      return;
    }

    const adminButton = event.target.closest('[data-admin-instance]');
    if (adminButton) {
      await adminAction(adminButton.dataset.adminInstance, adminButton.dataset.adminAction);
      return;
    }

    const balanceButton = event.target.closest('[data-balance-mode]');
    if (balanceButton) {
      setBalanceMode(balanceButton.dataset.balanceMode);
      return;
    }

    const toggleFavoriteButton = event.target.closest('[data-toggle-favorite-type]');
    if (toggleFavoriteButton) {
      await toggleFavorite(
        toggleFavoriteButton.dataset.toggleFavoriteType,
        Number(toggleFavoriteButton.dataset.toggleFavoriteId)
      );
      return;
    }

    if (event.target.closest('[data-modal-favorite]') && state.detail) {
      await toggleFavorite(state.detail.type, state.detail.data.id);
      return;
    }

    const modalWatch = event.target.closest('[data-modal-watch]');
    if (modalWatch && state.detail) {
      if (modalWatch.dataset.modalWatch === 'movie') {
        await recordView({ pelicula_id: state.detail.data.id });
      } else {
        const firstEpisode = (state.detail.data.temporadas || [])
          .flatMap((temporada) => temporada.episodios || [])[0];
        if (firstEpisode) {
          await recordView({ episodio_id: firstEpisode.id });
        }
      }
      return;
    }

    const episodeWatch = event.target.closest('[data-watch-episode]');
    if (episodeWatch) {
      await recordView({ episodio_id: Number(episodeWatch.dataset.watchEpisode) });
      return;
    }

    if (event.target.closest('[data-retry-catalog]')) {
      loadCatalog();
    }
  });

  $('#profileSelect')?.addEventListener('change', async (event) => {
    state.selectedProfileId = Number(event.target.value);
    try {
      localStorage.setItem('streamflix.profile', String(state.selectedProfileId));
    } catch (error) {
      // localStorage puede no estar disponible en algunos navegadores.
    }
    updateProfileChrome();
    await loadProfileData();
    renderHome();
    renderListView();
  });

  $('#searchInput')?.addEventListener('input', (event) => {
    state.filters.search = event.target.value;
    renderHome();
    renderMovies();
    renderSeries();
  });

  $('#refreshStatus')?.addEventListener('click', () => {
    checkStatus();
    showToast('Estado actualizado.', 'ok');
  });

  $('#refreshMetrics')?.addEventListener('click', async () => {
    await refreshMetrics();
    showToast('Metricas actualizadas.', 'ok');
  });

  $('#refreshControl')?.addEventListener('click', async () => {
    await refreshMetrics();
    await checkStatus();
    showToast('Estado de control actualizado.', 'ok');
  });

  $('#toggleMetricsPoll')?.addEventListener('click', (event) => {
    state.metrics.polling = !state.metrics.polling;
    if (state.metrics.polling) {
      refreshMetrics();
      state.metrics.timer = setInterval(refreshMetrics, 2500);
    } else {
      clearInterval(state.metrics.timer);
      state.metrics.timer = null;
    }
    event.currentTarget.textContent = state.metrics.polling ? 'Pausar monitoreo' : 'Reanudar monitoreo';
  });

  $('#runLoad')?.addEventListener('click', () => {
    runLoadTest();
  });

  $('#resetMetrics')?.addEventListener('click', () => {
    resetAllMetrics();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeModal();
    }
  });
}

function init() {
  bindEvents();

  const initialView = window.location.hash.replace('#', '');
  if (['home', 'peliculas', 'series', 'lista', 'db', 'status', 'umbrales', 'control'].includes(initialView)) {
    setView(initialView);
  }

  loadCatalog();
  checkStatus();
  refreshMetrics();
  setInterval(checkStatus, 4000);
  state.metrics.timer = setInterval(refreshMetrics, 2500);

  window.addEventListener('hashchange', () => {
    const view = window.location.hash.replace('#', '');
    if (view !== state.activeView) {
      setView(view);
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
