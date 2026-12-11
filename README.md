# Streamflix HA

Proyecto dockerizado que muestra el catalogo de la base de datos **`streamflix`** de XAMPP a traves de **dos instancias de API** y un **balanceador Nginx**, con failover automatico cuando una instancia falla.

Tambien puede desplegarse en tres maquinas VMware separadas: [FRONTEND, BACKEND y DATABASE](deploy/VMWARE.md).

## Arquitectura

```text
Navegador
   |
   v
Frontend + Balanceador :8090  (Nginx)
   |                    |
   v                    v
API 1 :3000          API 2 :3000  (Node.js + Express)
   |                    |
   +---------+----------+
             |
             v
   MariaDB :3306 interno
   (volumen persistente db_data, base streamflix)
```

- `web`: Nginx sirve el frontend y actua como balanceador.
- `api1` y `api2`: dos replicas sin estado de la misma API.
- `db`: MariaDB 10.11 con el dump de `streamflix` importado automaticamente.
- `db_data`: volumen persistente. La base no se pierde al reiniciar contenedores.
- Si `api1` se detiene, Nginx envia las peticiones a `api2` y el frontend sigue funcionando.

## Requisitos

- Docker Desktop iniciado.
- Docker Compose v2.
- Puerto **8090** libre.
- XAMPP no necesita estar detenido. El proyecto no ocupa el puerto 80 ni el 3306 del host.
- Si el **8090** tambien esta ocupado, copia `.env.example` a `.env` y cambia `WEB_PORT` por otro puerto libre. Luego ejecuta `docker compose up -d`.
- Los scripts de demostracion usan `http://localhost:8090` por defecto. Si cambias el puerto, pasales `-BaseUrl http://localhost:TU_PUERTO`.

## Iniciar el proyecto

Desde `C:\Users\ADMIN\Desktop\practica final`:

```powershell
docker compose up -d --build
```

Abrir:

```text
http://localhost:8090
```

Ver el estado de los contenedores:

```powershell
docker compose ps
```

Ver logs:

```powershell
docker compose logs -f web
docker compose logs -f api1
docker compose logs -f db
```

Detener todo:

```powershell
docker compose down
```

Detener y borrar tambien la base de datos del volumen:

```powershell
docker compose down -v
```

> `down -v` elimina el volumen `db_data`. La proxima vez se vuelve a importar el dump.

## Demostracion de failover

### Opcion manual

```powershell
# 1. Comprobar que ambas APIs responden
powershell -ExecutionPolicy Bypass -File .\scripts\status.ps1

# 2. Simular la caida de api1
docker compose stop api1

# 3. El frontend sigue funcionando por api2
#    Abrir http://localhost:8090 y mirar el panel "Estado"

# 4. Recuperar api1
docker compose start api1
```

### Opcion automatica

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\demo-failover.ps1
```

El script:

1. Muestra el estado inicial.
2. Detiene `api1`.
3. Hace varias peticiones al balanceador y muestra que las atiende `api2`.
4. Verifica que `api2` sigue operativa.
5. Reinicia `api1`.
6. Comprueba la recuperacion.

### Modo chaos

Alterna fallas entre `api1` y `api2` durante varios ciclos:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\chaos.ps1 -Cycles 6 -IntervalSeconds 12
```

## Que se ve en el frontend

- **Inicio**: hero con el contenido mejor calificado, tendencias, peliculas, series, Mi lista y Seguir viendo.
- **Peliculas / Series**: filtros por genero y busqueda.
- **Mi lista**: favoritos del perfil seleccionado. Se pueden agregar o quitar.
- **Base de datos**: conteos reales y explorador de las 12 tablas de `streamflix`.
- **Estado**: salud de `api1`, `api2`, Nginx y MariaDB, instancia que atendio la ultima peticion e historial de eventos de failover.
- **Umbrales**: CPU, memoria, latencia, tasa de peticiones y errores de cada instancia, con medidores, estado (normal/alerta/critico), comparativa y sparklines historicas.
- **Control**: simular falla o recuperar cada API, reiniciar metricas y ejecutar pruebas de carga en modo automatico (Nginx) o forzando `api1` / `api2`, mostrando la distribucion real de las respuestas.

Los umbrales se configuran por variables de entorno en `docker-compose.yml`:

```text
CPU_THRESHOLD=70              # porcentaje de CPU del proceso
MEMORY_THRESHOLD=80           # porcentaje del limite de memoria
MEMORY_LIMIT_MB=512           # limite usado si el cgroup no lo informa
LATENCY_THRESHOLD=500         # milisegundos promedio
ERROR_RATE_THRESHOLD=5        # porcentaje de respuestas 5xx
REQUEST_RATE_THRESHOLD=60     # peticiones por segundo
```

El perfil activo se guarda en `localStorage`. Las visualizaciones y favoritos se escriben en la base de datos real del contenedor.

## API

La API se puede consultar directamente a traves de Nginx:

| Metodo | Ruta | Descripcion |
|---|---|---|
| GET | `/api/health` | Salud de la instancia y de la base |
| GET | `/api/catalogo` | Planes, usuarios, perfiles, generos, peliculas y series |
| GET | `/api/planes` | Planes |
| GET | `/api/usuarios` | Usuarios con su plan |
| GET | `/api/perfiles` | Perfiles |
| GET | `/api/generos` | Generos |
| GET | `/api/peliculas` | Peliculas con generos |
| GET | `/api/peliculas/:id` | Detalle de pelicula |
| GET | `/api/series` | Series con generos, temporadas y episodios contados |
| GET | `/api/series/:id` | Detalle con temporadas y episodios |
| GET | `/api/perfiles/:id/favoritos` | Favoritos del perfil |
| POST | `/api/perfiles/:id/favoritos` | Agregar favorito (`pelicula_id` o `serie_id`) |
| DELETE | `/api/favoritos/:id` | Quitar favorito |
| GET | `/api/perfiles/:id/visualizaciones` | Historial del perfil |
| POST | `/api/perfiles/:id/visualizaciones` | Registrar visualizacion |
| GET | `/api/dashboard` | Metricas para el panel |
| GET | `/api/admin/tablas` | Tablas y cantidad de filas |
| GET | `/api/admin/tablas/:tabla` | Muestra de una tabla (maximo 100 filas) |
| GET | `/metrics` | Metricas y umbrales de la instancia (directo, sin balanceador) |
| GET | `/admin/state` | Estado de la falla simulada, umbrales y metricas |
| POST | `/admin/simulate-failure` | Activa una falla simulada: las rutas de datos responden 503 |
| POST | `/admin/recover` | Desactiva la falla simulada |
| POST | `/admin/reset-metrics` | Reinicia contadores e historial de la instancia |

Las rutas `/metrics` y `/admin/*` se consultan directamente por instancia. Por ejemplo:

```text
http://localhost:8090/api1/metrics
http://localhost:8090/api1/admin/state
POST http://localhost:8090/api1/admin/simulate-failure
POST http://localhost:8090/api1/admin/recover
```

Cuando una instancia tiene una falla simulada, sus rutas de datos y de salud responden `503`; Nginx lo detecta y envia el trafico a la otra instancia, igual que con una caida real.

Cada respuesta incluye la cabecera `X-API-Instance` para saber que replica respondio.

Tambien se puede consultar cada instancia directamente:

```text
http://localhost:8090/api1/health
http://localhost:8090/api2/health
```

## Base de datos

La base se llama **`streamflix`** dentro del contenedor. Se importa desde:

```text
db/init/01-streamflix.sql
```

Ese archivo se genero con `mysqldump` desde la base `streamflix` de XAMPP.

Credenciales por defecto:

```text
Host: db
Puerto: 3306
Base: streamflix
Usuario: streamflix
Password: streamflix
Root: rootpass
```

Se pueden cambiar copiando `.env.example` a `.env` y editando los valores antes de levantar el proyecto.

Para entrar a MariaDB:

```powershell
docker compose exec db mariadb -u streamflix -pstreamflix streamflix
```

Si cambias datos en la base de XAMPP y quieres regenerar el dump:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\export-db.ps1
docker compose down -v
docker compose up -d --build
```

Los scripts de inicializacion solo se ejecutan cuando el volumen de datos esta vacio.

## Estructura

```text
practica final/
├─ docker-compose.yml
├─ .env.example
├─ api/
│  ├─ Dockerfile
│  ├─ package.json
│  └─ src/
│     ├─ db.js
│     └─ server.js
├─ db/
│  └─ init/
│     └─ 01-streamflix.sql
├─ scripts/
│  ├─ chaos.ps1
│  ├─ demo-failover.ps1
│  ├─ export-db.ps1
│  └─ status.ps1
└─ web/
   ├─ Dockerfile
   ├─ nginx.conf
   └─ public/
      ├─ index.html
      ├─ css/styles.css
      └─ js/app.js
```

## Notas

- Nginx usa `proxy_next_upstream` y `max_fails` para reintentar en la otra instancia.
- La base de datos es un unico punto. La alta disponibilidad aplicada en este proyecto es la de las **APIs**. Una replica maestro-esclavo de MariaDB quedaria como una segunda fase.
- El frontend no necesita build: es HTML, CSS y JavaScript vanilla.
- `api1` y `api2` no publican puertos al host; solo Nginx expone el 8090.
