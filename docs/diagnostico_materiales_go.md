# Diagnóstico del Servicio `backend-materiales-go` para Fase 3B

**Fecha:** 2026-12-11  
**Objetivo:** Verificar endpoints, esquemas y capacidades actuales para implementar la notificación `Cerrada → Completada` desde Materials hacia Gateway.

---

## 1. Endpoints de consumo existentes

| Método | Ruta | Handler | Implementado |
|--------|------|---------|--------------|
| `POST` | `/api/materiales/consumos` | `CrearConsumo` | ✅ Sí (`consumo_handler.go:35`) |
| `GET` | `/api/materiales/consumos` | `ListarConsumos` | ✅ Sí (`consumo_handler.go:222`) |
| `GET` | `/api/materiales/consumos/trabajo/{id}` | `ListarPorTrabajo` | ✅ Sí (`consumo_handler.go:63`) |
| `GET` | `/api/materiales/consumos/trabajador/{id}` | `ListarPorTrabajador` | ✅ Sí (`consumo_handler.go:95`) |
| `GET` | `/api/materiales/consumos/{id}` | `ObtenerConsumo` | ✅ Sí (`consumo_handler.go:147`) |
| `PUT` | `/api/materiales/consumos/{id}` | `ActualizarConsumo` | ⚠️ Stub (501) (`consumo_handler.go:194`) |
| `DELETE` | `/api/materiales/consumos/{id}` | `EliminarConsumo` | ⚠️ Stub (501) (`consumo_handler.go:213`) |

**Validaciones en `CrearConsumo`** (`consumo_service.go:32-42`):
- `id_trabajo > 0` (obligatorio)
- `id_trabajador > 0` (obligatorio)
- `detalles.length ≥ 1` (al menos un detalle)
- Cada detalle: `id_material > 0`, `cantidad > 0`
- `fecha_consumo` se setea a `time.Now()` si no viene
- `verificarStockAsignacion` es **placeholder** (línea 118-136) — no valida stock real

---

## 2. Endpoint "sin materiales" — **NO EXISTE**

No hay endpoint para declarar que un trabajo no consumió materiales.  
**Requerido para Fase 3B:** `POST /api/materiales/trabajos/{id}/sin-materiales` o similar que registre la declaración y permita al MP consultar "¿este trabajo tiene consumo o declaración?".

---

## 3. Consulta de estado de consumo por queja — **NO EXISTE**

El MP necesita saber, dado un `quejaId`, cuáles de sus trabajos tienen consumo registrado o declaración "sin materiales".  
El modelo `Consumo` tiene `id_trabajo` (FK a `tb_trabajo` del MP), pero **no hay `id_queja`** en `tb_consumos`.  
Endpoints actuales:
- `GET /consumos/trabajo/{id}` — por trabajo individual
- `GET /consumos/trabajador/{id}` — por trabajador con fechas

**Falta:** endpoint que acepte `queja_id` y devuelva resumen por trabajo (consumido / sin materiales / pendiente).

---

## 4. Comunicación saliente hacia Gateway — **NO EXISTE**

- No hay variable `GATEWAY_HOST` / `GATEWAY_URL` en `config.go` ni `.env.example`
- No hay cliente HTTP saliente en ningún handler/servicio
- No hay callback/hook post-consumo
- El MP llama a Materials (entrada), pero **Materials nunca llama al Gateway** (salida)

**Requerido para Fase 3B:** Materials debe hacer `POST /api/mp/quejas/{id}/completar` (vía Gateway) cuando:
- Se crea un consumo para el último trabajo pendiente de una queja, **O**
- Se registra "sin materiales" para el último trabajo pendiente

---

## 5. Esquema de BD (modelos GORM)

### `tb_consumos` (`models/consumo.go:8-21`)
```go
type Consumo struct {
    ID           int       `gorm:"primaryKey;column:id_consumo;autoIncrement"`
    IDTrabajo    int       `gorm:"column:id_trabajo"`           // FK a trabajo (MP)
    IDTrabajador int       `gorm:"column:id_trabajador"`
    FechaConsumo time.Time `gorm:"column:fecha_consumo"`
    Observaciones string   `gorm:"column:observaciones"`
    CreatedAt    time.Time `gorm:"column:created_at"`
    UpdatedAt    time.Time `gorm:"column:updated_at"`
    Detalles     []ConsumoDetalle `gorm:"foreignKey:IDConsumo"`
}
```

### `tb_consumo_detalle` (`models/consumo.go:23-35`)
```go
type ConsumoDetalle struct {
    ID             int     `gorm:"primaryKey;column:id_detalle"`
    IDConsumo      int     `gorm:"column:id_consumo"`
    IDMaterial     int     `gorm:"column:id_material"`
    Cantidad       int     `gorm:"column:cantidad_usada"`
    CostoUnitario  float64 `gorm:"column:costo_unitario_momento"`
    TbMaterial     *Material `gorm:"foreignKey:IDMaterial;references:ID"`
}
```

### `tb_asignaciones` (`models/asignacion.go:7-21`)
```go
type Asignacion struct {
    ID              int       `gorm:"primaryKey;column:id_asignacion;autoIncrement"`
    IDTrabajador    int       `gorm:"column:id_trabajador"`
    FechaAsignacion time.Time `gorm:"column:fecha_asignacion"`
    IDTrabajo       *int      `gorm:"column:id_trabajo"`  // **nullable**, FK opcional a trabajo
    Observaciones   string    `gorm:"column:observaciones"`
    Detalles        []AsignacionDetalle
}
```

**Observación crítica:** `Asignacion.IDTrabajo` es `*int` (nullable). El MP saga asume que existe y filtra por `trabajo_id`, pero el endpoint `GET /asignaciones?trabajo_id=` **no existe** en Go (ver sección 6).

---

## 6. Endpoint que `_registrarConsumosMaterials` intenta llamar — **NO EXISTE**

En `cierreQuejaSaga.js:150`:
```js
const asignacionesUrl = `${serviceUrl}/api/materiales/asignaciones?trabajo_id=${trabajo.id_trabajo}`;
```

**En Go no existe:**
- Ruta registrada: solo `/asignaciones` (lista todas) y `/asignaciones/trabajador/{id}` (`main.go:186-191`)
- Servicio: no hay `ObtenerAsignacionesPorTrabajo` en `asignacion_service.go` ni en `asignacion_repo.go`
- Repositorio: no hay query por `id_trabajo`

**Resultado:** la saga fallará al cerrar queja (HTTP 404 o 400) y saltará el consumo (línea 161-168 del saga).

---

## 7. Resumen de gaps para Fase 3B

| Gap | Archivo(s) a tocar | Prioridad |
|-----|-------------------|-----------|
| Endpoint `GET /asignaciones?trabajo_id=` | `asignacion_handler.go`, `asignacion_service.go`, `asignacion_repo.go`, `main.go` (ruta) | 🔴 Crítico (saga rota hoy) |
| Endpoint "sin materiales" | Nuevo handler + service + repo + ruta | 🔴 Crítico (requisito Completada) |
| Consulta consumo por queja | Nuevo handler + service + repo + ruta (requiere join con MP o `id_queja` en consumo) | 🔴 Crítico |
| Callback a Gateway post-consumo | `config.go` (env), HTTP client, hook en `CrearConsumo` y "sin materiales" | 🔴 Crítico |
| `verificarStockAsignacion` real | `consumo_service.go:118-136` | 🟡 Media (deuda técnica BUS-01) |
| `ActualizarConsumo` / `EliminarConsumo` implementados | `consumo_handler.go:194,213`, service, repo | 🟢 Baja |

---

## 8. Decisiones de diseño propuestas

### 8.1 Endpoint asignaciones por trabajo
```
GET /api/materiales/asignaciones?trabajo_id={id}
```
- Reusa `ListarAsignaciones` añadiendo query param opcional
- Service: `ObtenerAsignacionesPorTrabajo(trabajoID int)`
- Repo: query `WHERE id_trabajo = $1`

### 8.2 Endpoint "sin materiales"
```
POST /api/materiales/trabajos/{id}/sin-materiales
Body: { "id_trabajador": 123, "observaciones": "Sin consumo", "id_creado_por": 456 }
Response: 201 { "trabajo_id": 123, "sin_materiales": true, "fecha": "..." }
```
- Crea registro en tabla nueva `tb_trabajo_sin_materiales` o usa `tb_consumos` con flag/detalles vacíos
- **Recomendación:** tabla aparte `tb_declaraciones_sin_materiales` para claridad auditoría

### 8.3 Consulta por queja
Opción A (sin migración): MP pasa lista de `trabajo_ids` y Materials responde por cada uno  
Opción B (con migración): añadir `id_queja` a `tb_consumos` y `tb_declaraciones_sin_materiales`  
**Recomendación:** Opción A (sin migración, coherente con "no DB migrations" de la fase)

### 8.4 Callback a Gateway
- Env var: `GATEWAY_URL=http://gateway:5000` (docker) / `http://localhost:5000` (dev)
- En `CrearConsumo` y "sin materiales": tras commit, goroutine `POST {GATEWAY_URL}/api/mp/quejas/{quejaId}/completar` con JWT service-to-service
- **Cómo saber `quejaId`:** MP debe pasarlo en la request de consumo/declaración (campo opcional `id_queja`)

---

## 9. Próximos pasos

1. **Inmediato:** Implementar `GET /asignaciones?trabajo_id=` (desbloquea saga actual)
2. **Fase 3B core:** Añadir "sin materiales" + callback a Gateway
3. **Fase 3B core:** Añadir endpoint consulta por queja (acepta array `trabajo_ids`)
4. **Config:** Añadir `GATEWAY_URL` y `SERVICE_JWT_SECRET` a `config.go` y `.env.example`
5. **Tests:** Añadir tests para nuevos endpoints y callback

---

## 10. Referencias de código clave

| Archivo | Línea | Qué hace |
|---------|-------|----------|
| `cmd/api/main.go` | 186-200 | Registro de rutas (falta `trabajo_id` query) |
| `internal/handlers/asignacion_handler.go` | 63-103 | `ListarAsignaciones` y `ListarPorTrabajador` |
| `internal/services/asignacion_service.go` | 105-125 | `ListarAsignaciones`, `ObtenerAsignacionesPorTrabajador` |
| `internal/repositories/postgres/asignacion_repo.go` | — | Falta `ObtenerAsignacionesPorTrabajo` |
| `internal/handlers/consumo_handler.go` | 35-53 | `CrearConsumo` (aquí iría callback post-commit) |
| `internal/services/consumo_service.go` | 32-103 | Validaciones + `verificarStockAsignacion` placeholder |
| `internal/config/config.go` | 1-25 | Solo `JWT_SECRET`, falta `GATEWAY_URL` |