# Despliegue en tres maquinas VMware

## Direcciones previstas

| VM | Nombre | IP | Servicio | Puerto |
|---|---|---|---|---|
| 1 | FRONTEND | 192.168.235.10 | Nginx + frontend | 8090 |
| 2 | BACKEND | 192.168.235.11 | API 1 + API 2 | 3000, 3001 |
| 3 | DATABASE | 192.168.235.12 | MariaDB | 3306 |

La configuracion usa la red NAT de VMware (`VMnet8`). Si VMware asigna otro rango, cambia las IPs en los archivos `.env` y en el firewall.

## Crear las maquinas

1. Crear tres VMs Ubuntu Server 24.04 LTS con 2 vCPU, 2 GB RAM y 20 GB de disco.
2. Usar `NAT` como adaptador de red.
3. Nombrarlas exactamente `FRONTEND`, `BACKEND` y `DATABASE`.
4. Durante la instalacion, crear un usuario con acceso sudo y activar OpenSSH.
5. Configurar las IPs estaticas con Netplan:

```yaml
network:
  version: 2
  ethernets:
    ens33:
      addresses:
        - 192.168.235.10/24
      routes:
        - to: default
          via: 192.168.235.2
      nameservers:
        addresses: [1.1.1.1, 8.8.8.8]
```

Usa `.11` en BACKEND y `.12` en DATABASE. El gateway puede variar; revisalo con `ip route` en cada VM.

## Copiar el proyecto

En cada VM:

```bash
git clone https://github.com/<usuario>/d-zabala.git
cd d-zabala
```

## Configurar y desplegar

### DATABASE

```bash
cd deploy/database
cp .env.example .env
nano .env
cd ../..
sudo ./deploy/configure-firewall.sh database
./deploy/deploy-role.sh database
```

### BACKEND

```bash
cd deploy/backend
cp .env.example .env
nano .env
cd ../..
sudo ./deploy/configure-firewall.sh backend
./deploy/deploy-role.sh backend
```

### FRONTEND

```bash
cd deploy/frontend
cp .env.example .env
nano .env
cd ../..
sudo ./deploy/configure-firewall.sh frontend
./deploy/deploy-role.sh frontend
```

## Verificacion

Desde el equipo anfitrion:

```powershell
Invoke-WebRequest http://192.168.235.10:8090/healthz
Invoke-WebRequest http://192.168.235.10:8090/api/health
```

Desde FRONTEND:

```bash
curl -fsS http://192.168.235.11:3000/health
curl -fsS http://192.168.235.11:3001/health
curl -fsS http://192.168.235.12:3306 >/dev/null
```

## Actualizacion

En cada VM:

```bash
git pull
./deploy/deploy-role.sh <rol>
```
