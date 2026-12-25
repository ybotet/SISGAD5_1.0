# Despliegue SISGAD5

## Requisitos previos
- Docker Engine 24+
- Docker Compose V2 (`docker compose`, no `docker-compose`)
- 8 GB de RAM, 20 GB de disco

## Variables de entorno
Copiar `.env.example` a `.env` y ajustar valores:
```bash
cp .env.example .env
```
Variables clave: `DB_PASSWORD`, `JWT_SECRET`, `USERS_DB_NAME`, `MP_DB_NAME`, `MATERIALES_DB_NAME`, `PREDICTION_DB_NAME`, `CORS_ORIGIN`, `FRONTEND_URL`, `GRAFANA_ADMIN_PASSWORD`.

## Levantar el sistema
```bash
docker compose up -d --build
```

## Puertos expuestos
| Puerto | Servicio |
|--------|----------|
| 5000 | API Gateway |
| 5001 | Users Service |
| 5002 | MP Service |
| 5003 | Materials Service |
| 5004 | Frontend |
| 5005 | Prediction Service |
| 5432 | PostgreSQL |
| 6379 | Redis |
| 3000 | Grafana |
| 9090 | Prometheus |

## Verificar funcionamiento
```bash
docker compose ps
docker compose logs -f api-gateway
curl http://localhost:5000/health
```

## Ejecutar tests
```bash
cd backend-mp && npm test
cd backend-materiales-go && go test ./...
```

## Secrets necesarios en GitHub Actions
- `GITHUB_TOKEN` (automático)
- Configurar en Settings > Secrets: `DB_PASSWORD`, `JWT_SECRET` (si se usan en CI)
