# Auditoría de la máquina de estados y la lógica de trabajos

> **Tipo:** auditoría estática de código (solo lectura). No se modificó ningún archivo de código, no se ejecutaron pruebas, migraciones ni seeds.
> **Alcance:** `backend-mp` (núcleo transaccional, puerto 5002, `bd_mp`) y su integración con `backend-materiales-go` (puerto 5003, `bd_materiales`) vía la saga de cierre.
> **Referencia:** definición del documento de tesis facilitada para esta auditoría (7 estados de queja, 9 transiciones y reglas adicionales).
> **Método:** búsqueda exhaustiva de asignaciones a `estado` en controladores, servicios compartidos, scripts y seeds; lectura completa de los controladores de queja, prueba, asignación, trabajo y clave; del servicio de auditoría, de la saga de cierre y del servicio Go de consumos; inspección (sin ejecución) de la suite `backend-mp/tests/`.

## 1. Resumen ejecutivo

- **Incoherencias encontradas: 21** — **7 críticas, 8 medias y 6 bajas** (INC-01 a INC-21, detalle en la sección 8).
- **Veredicto general: el código NO implementa fielmente la máquina de estados del documento, aunque el camino feliz principal sí coincide.** El flujo feliz (crear queja → prueba → asignación con trabajo automático → resolver → cerrar) funciona y está bien implementado en lo esencial (asignación y resolver son los endpoints más correctos del sistema). Sin embargo, la máquina de estados **no es una fuente única de verdad**: hay dos tablas de transiciones divergentes, un validador muerto, un endpoint genérico (`PUT /queja/:id`) que permite saltarse el flujo completo, un endpoint legacy de trabajos (`POST /trabajo`) que resuelve trabajos sin ejecutarlos, una saga de cierre que acepta orígenes prohibidos (`Probada`) y cuyo contrato con Materials está roto, y el estado terminal **Completada no existe en el código** (0 ocurrencias en todo `backend-mp`).

Las 7 incoherencias críticas, en síntesis:

1. **INC-01 — `Completada` no existe.** Ni en el modelo (`isIn` de 6 valores), ni en los esquemas Zod, ni en las tablas de transiciones (`Cerrada: []` terminal), ni como endpoint. La transición `Cerrada → Completada` del documento no está implementada en ningún lugar.
2. **INC-02 — La saga cierra desde `Probada` y sin trabajos.** `estadosValidos = ["Resuelta", "Probada"]` (`cierreQuejaSaga.js:40`); si no hay trabajos, salta el consumo y confirma el cierre (`:62`). Viola `Resuelta → Cerrada` y la regla «toda queja cerrada debe tener al menos un trabajo resuelto».
3. **INC-03 — `PUT /api/mp/queja/:id` permite cualquier transición de la tabla del controlador**, incluidas `Asignada → Resuelta/Pendiente` sin trabajo ni resolver, `Probada → Asignada` sin asignación, `Abierta → Probada` sin prueba y `Resuelta → Cerrada` sin saga ni consumo (solo exige clave de cierre no pendiente y `fechaok`).
4. **INC-04 — `POST /api/mp/trabajo` (legacy) resuelve al crear.** El cliente envía el `estado` (id de clave `tb_clave`) y el endpoint mueve la queja a `Resuelta` o `Pendiente` al instante según `es_pendiente` de esa clave (`trabajo.controller.js:181-192`), sin que el trabajo se haya ejecutado. Además exige `id_queja`, por lo que el supuesto uso «trabajo sin queja» es imposible vía API.
5. **INC-05 — La saga de cierre está rota contra Materials.** Nunca envía `detalles`, y Go exige ≥1 detalle, `id_trabajo > 0` e `id_trabajador > 0` (`consumo_service.go:34-42` → HTTP 400). Agravante: la saga lee el atributo `id_trabajador` de `Trabajo`, campo que no existe en el modelo (el real es `probador`); el error queda tragado por un `catch` que deja `trabajos = []` y entonces la saga cierra sin consumo. Con trabajos, el cierre siempre compensa (502); sin ellos, cierra sin registrar nada.
6. **INC-06 — Dos tablas de transiciones divergentes y un validador sin usar.** `queja.validation.js:110-117` y `queja.controller.js:592-599` difieren (`Probada → Pendiente` y `Pendiente → Probada` solo existen en la del controlador); `validateStateTransition` (`queja.validation.js:119-123`) se exporta pero no se invoca en ningún sitio.
7. **INC-07 — La transición por prueba no es atómica ni auditable.** `POST /prueba` crea la prueba y actualiza la queja a `Probada` en dos operaciones sin transacción (`prueba.controller.js:140-155`), con `validate: false` y **sin registro en `tb_auditoria`**.

## 2. Estados y transiciones de la queja

### 2.1 Estados encontrados en el código

El campo `tb_queja.estado` es `STRING` con validación Sequelize `isIn` de **6 valores** (`queja.model.js:76-86`):

```
Abierta, Probada, Pendiente, Asignada, Resuelta, Cerrada
```

Los esquemas Zod declaran el mismo enum de 6 (`queja.validation.js:61-64` para body y `:99` para la query de listado). No hay CHECK de BD en las migraciones (solo existen `20261027000000-add-indexes-bd-mp.js` y `20261119000000-create-tb-auditoria.js`): la unicidad de valores depende de la validación del modelo, que varias rutas eluden con `validate: false` en updates masivos (ver INC-21).

Comparación con el documento (7 estados):

| Estado del documento | ¿En el modelo/Zod? | ¿Alcanzable? |
|---|---|---|
| Abierta | Sí (default) | Sí (`create` fuerza `Abierta`, `queja.controller.js:442`) |
| Probada | Sí | Sí (prueba y PUT genérico) |
| Asignada | Sí | Sí (asignación, y también PUT genérico sin trabajo) |
| Pendiente | Sí | Sí (resolver, prueba inversa vía PUT, create legacy de trabajo) |
| Resuelta | Sí | Sí (resolver, create legacy, PUT genérico) |
| Cerrada | Sí | Sí (saga y PUT genérico) |
| **Completada** | **No** | **No: 0 ocurrencias en `backend-mp`** |

No hay estados adicionales no documentados. El problema es el inverso: **falta el séptimo estado terminal**.

### 2.2 Tabla comparativa documento vs código

| Transición (documento) | ¿Implementada? | Dónde / cómo | ¿Valida origen? | ¿Audita? |
|---|---|---|---|---|
| Abierta → Probada (`crear_prueba`) | Sí, parcial | `POST /prueba` (`prueba.controller.js:148-155`) y `PUT /queja/:id` | POST prueba bloquea Asignada/Resuelta/Cerrada (409), no exige origen exacto; PUT valida contra su tabla | **No** en POST prueba; sí en PUT |
| Probada → Pendiente (`posponer`) | Solo vía PUT genérico | Tabla del controlador (`queja.controller.js:594`); **no** está en la tabla de `queja.validation.js:112` | Sí, en PUT | Sí, en PUT |
| Pendiente → Probada (`reprobar`) | Sí | `POST /prueba` (permite Pendiente) y PUT (`:595`) | Parcial en POST prueba | **No** en POST prueba |
| Pendiente → Asignada (`reasignar`, nuevo trabajo) | Sí | `POST /asignacion` (`asignacion.controller.js:50-57`) | Sí (Probada o Pendiente) | Sí (Queja ESTADO + Trabajo CREATE) |
| Probada → Asignada (`crear_asignación`, trabajo auto) | Sí | `POST /asignacion` (misma ruta) | Sí | Sí |
| Asignada → Resuelta (`resolver_completado`) | Sí | `PATCH /trabajo/:id/resolver` (`trabajo.controller.js:414-444`) | Sí (trabajo ABIERTO + queja Asignada) | Sí (doble, en tx) |
| Asignada → Pendiente (`resolver_pendiente`) | Sí | `resolver` (idem) | Sí | Sí (doble, en tx) |
| Resuelta → Cerrada (`cerrar`) | Sí, desvirtuada | Saga (`cierreQuejaSaga.js:40,47`) y PUT genérico (`:597,606-615`) | Saga acepta también Probada; PUT solo exige clave + fechaok | Saga: fuera de tx y tras la respuesta (INC-09); PUT: sí |
| Cerrada → Completada (`completar`) | **No** | — | — | — |

Transiciones implementadas que **no** están en la tabla del documento:

- `Probada → Resuelta` (ambas tablas, `queja.validation.js:112`, `queja.controller.js:594`): resolución sin trabajo ni endpoint dedicado; solo alcanzable por el PUT genérico. (La Figura 2.1 de la tesis sí la contempla; la tabla facilitada para esta auditoría, no.)
- `Probada → Cerrada` (saga, `cierreQuejaSaga.js:40`): cierre sin pasar por Resuelta ni sin trabajo.
- `Pendiente → Resuelta` vía PUT genérico y vía `POST /trabajo` legacy, sin pasar por Asignada ni por resolver.
- `Asignada → Resuelta/Pendiente` vía PUT genérico y vía `POST /trabajo` legacy, sin que el trabajo se ejecute (bypass del resolver; ver INC-03 e INC-04).

Transiciones documentadas **no** implementadas o solo parciales:

- `Cerrada → Completada`: inexistente (INC-01). Tampoco existe el campo/endpoint de «declaración sin materiales» (0 resultados para `sin_materiales|sinMateriales|declarac…material` en el backend).
- `Pendiente → Pendiente` («otro trabajo sin resolver», presente en la Figura 2.1): no está en ninguna tabla; el resolver exige queja `Asignada` (`trabajo.controller.js:405`), así que un segundo trabajo sobre una queja `Pendiente` solo puede crearse por el legacy `POST /trabajo`, que de inmediato la mueve a `Resuelta`/`Pendiente` según la clave enviada.
- `Probada → Pendiente` (`posponer`) y `Pendiente → Probada` (`reprobar`) no tienen endpoint propio: dependen del PUT genérico o, para `reprobar`, de crear una prueba nueva.

### 2.3 Inventario: todos los lugares que modifican `tb_queja.estado`

| # | Archivo y línea | Origen → Destino | Evento | ¿Valida transición? | ¿Transacción? | ¿Audita? |
|---|---|---|---|---|---|---|
| 1 | `queja.controller.js:442,449` (create) | — → Abierta | `POST /queja` | Fuerza el valor | Sí | Sí (`CREATE`, `:452-461`) |
| 2 | `queja.controller.js:630-634` (update) | Según tabla local `:592-599` | `PUT /queja/:id` | Sí, contra su propia tabla (divergente) | Sí | Sí (`ESTADO`/`UPDATE`, `:644-655`) |
| 3 | `queja.controller.js:700` (delete) | Cualquiera → (fila destruida) | `DELETE /queja/:id` | **No** (sin guard de estado) | Sí | Sí (`DELETE`) |
| 4 | `cierreQuejaSaga.js:96-109` (vía `cerrar`, `queja.controller.js:742-748`) | Resuelta **o Probada** → Cerrada | `PATCH /queja/:id/cerrar` | Parcial (lista propia `:40`) | Sí (saga) | No en la saga; el controlador audita tras responder, con errores tragados (INC-09) |
| 5 | `prueba.controller.js:148-155` | Abierta/Pendiente/Probada → Probada | `POST /prueba` | Parcial (bloquea 3 estados, `:129`) | **No** (create + update separados) | **No** |
| 6 | `asignacion.controller.js:98-106` | Probada/Pendiente → Asignada | `POST /asignacion` | Sí (`:42-57`) | Sí (única) | Sí (Queja `ESTADO` + Trabajo `CREATE`) |
| 7 | `trabajo.controller.js:184-192` (create legacy) | Asignada/Pendiente → Resuelta o Pendiente según clave del cliente | `POST /trabajo` | Origen sí (`:151`); **destino lo elige el cliente** | Sí | Solo el Trabajo; **la queja no se audita** |
| 8 | `trabajo.controller.js:444` (resolver) | Asignada → Resuelta/Pendiente | `PATCH /trabajo/:id/resolver` | Sí (ABIERTO + Asignada, `:390-412`) | Sí | Sí (doble) |
| 9 | `trabajo.controller.js:275-315` (update) | — (no toca la queja) | `PUT /trabajo/:id` | No sincroniza estados | Sí | Sí (solo Trabajo) |
| 10 | `asignacion.controller.js:198-211` (delete) | — (no revierte la queja) | `DELETE /asignacion/:id` | No | No | **No** |
| 11 | `scripts/backfill-trabajos-desde-asignaciones.js:57-73` | — (crea trabajo; la queja ya está Asignada) | Script `--apply` | Idempotente (omite si hay abierto) | Por queja | **No** |

Notas del inventario:

- La compensación de la saga (`cierreQuejaSaga.js:137-152`) restaura `estado: "Resuelta"` fijo (`:140`), aunque el origen pudiera ser `Probada`; en la práctica queda cubierta por el `rollback` posterior (`:75`), pero la lógica es incorrecta si alguna vez se ejecuta fuera de la transacción.
- Ningún lugar escribe `Completada`. `Cerrada` actúa como terminal de facto en ambas tablas (`queja.validation.js:116`, `queja.controller.js:598`).
- `HistorialService.js:25` define `ESTADOS_COMPLETADOS = ["Resuelta", "Cerrada"]`, constante muerta (sin usos en `src`) y divergente del documento (INC-21).

## 3. Estados y ciclo de vida del trabajo

### 3.1 Valores del campo `estado`

`tb_trabajo.estado` es un **entero nullable sin validación ni `references` en el modelo** (`trabajo.model.js:21-24`), asociado como FK a `tb_clave` solo a nivel de asociación Sequelize (`src/features/index.js:233`, `Trabajo.belongsTo(Clave, { foreignKey: "estado", as: "tb_clave" })`). Por tanto, los valores posibles son los `id_clave` que existan en el catálogo: el campo no tiene enum propio.

El código garantiza la existencia perezosa de **tres** claves (`trabajoEstados.js:15-19,36-60`, codes ≤8 caracteres por la restricción de `tb_clave.clave`, `clave.model.js:16-20`):

| Clave (`tb_clave.clave`) | Descripción | `es_pendiente` | Uso |
|---|---|---|---|
| `ABIERTO` | Abierto | false | Trabajo recién generado (asignación automática, backfill) |
| `RESUELTO` | Resuelto | false | Cierre con resolución → queja `Resuelta` |
| `PEND` | Pendiente | true | Cierre sin resolver → queja `Pendiente` |

**No existe una clave `CERRADO`**: en este código «cerrar un trabajo» significa llevarlo a `RESUELTO` o `PEND` (el resolver, `trabajo.controller.js:415`). Otras claves legacy en la BD (si las hay) no son reconocidas por el flujo nuevo: el resolver exige igualdad exacta con el id de `ABIERTO` (`:391-392`) y cualquier otra clave (incluidas las de cierre de queja, que comparten catálogo) se trata como «ya resuelto».

### 3.2 Relación trabajo ↔ queja

- Al asignar, se crea **un** trabajo `ABIERTO` por asignación, con los mismos operarios en `tb_asignacion_trabajadores` y `tb_trabajo_trabajadores`, `probador` = primer operario y `fecha` = fecha de asignación como inicio (`asignacion.controller.js:74-95`). La queja acumula trabajos vía `hasMany` (`queja.model.js:201-205`), conservando la trazabilidad que pide el documento.
- Al resolver (`PATCH /trabajo/:id/resolver`), el trabajo pasa a `RESUELTO`/`PEND`, su `fecha` pasa a ser la fecha de fin y la queja a `Resuelta`/`Pendiente`, todo en una transacción con doble auditoría y duración real calculada en servidor (`trabajo.controller.js:414-444`). Esta parte **sí coincide** con el documento, con dos matices: la decisión no se toma por la clave enviada por el cliente sino por el enum `resultado: "completado"|"pendiente"` (`:414`), y el esquema aún acepta un `duracionReal` del cliente que el controlador ignora (`trabajo.validation.js:63`, INC-19).
- El `PUT /trabajo/:id` genérico **rompe el contrato**: permite cambiar `estado` (cualquier id de clave), `id_queja`, `fecha` y `probador` sin tocar el estado de la queja (solo ajusta arrays de «flujo», `trabajo.controller.js:275-347`). Cerrar un trabajo por esa vía no mueve la queja a `Resuelta`/`Pendiente`, y un trabajo ya resuelto puede «reabrirse» con la clave `ABIERTO` y volverse a resolver (INC-08).
- El `POST /trabajo` legacy crea el trabajo con el `estado` que envía el cliente y mueve la queja en el mismo acto (INC-04). Además, su esquema **exige** `id_queja` (`trabajo.validation.js:31-34`), así que la interpretación «trabajos sin queja» no es posible por API.
- `DELETE /trabajo/:id` destruye el trabajo en cualquier estado sin revertir la queja (una queja `Asignada` puede quedarse sin trabajo abierto; el backfill mitiga ese caso concreto) (INC-14).

La sobrecarga de la columna `fecha` (inicio mientras está abierto, fin al resolver, `asignacion.controller.js:80`, `trabajo.controller.js:433-437`) es coherente con el cálculo de duración, pero impide conservar ambas fechas en la fila: la trazabilidad depende de `created_at` + auditoría.

## 4. Claves de queja (`tb_clave`)

`tb_clave` (`clave.model.js:7-41`) es un **catálogo genérico compartido**, no un catálogo exclusivo de estados: campos `id_clave`, `clave` (única, ≤8 caracteres), `descripcion` (≤25), `valor_p`, `id_clasificadorclave` (FK a `tb_clasificadorclave`, sin enforcement de uso en los flujos auditados) y `es_pendiente` (booleano, default false). Lo referencian, entre otros: `tb_trabajo.estado`, `tb_queja.id_clave` (clasificación de la queja), `tb_queja.id_clavecierre` (asociación en `src/features/index.js:184`; en el modelo la columna no declara `references`, `queja.model.js:67-70`) y `tb_prueba.id_clave`.

Valores garantizados por el código (no hay seeds en el repositorio; las demás filas dependen de la BD poblada):

| Clave | `es_pendiente` | Papel |
|---|---|---|
| `ABIERTO` | false | Estado inicial del trabajo |
| `RESUELTO` | false | Trabajo completado; también sirve como clave de cierre al tener `es_pendiente=false` |
| `PEND` | true | Trabajo pospuesto; **no** puede usarse como clave de cierre |

- **¿Qué clave indica resolución?** El cierre de queja (tanto en el PUT genérico como en `PATCH /cerrar`) solo comprueba que la clave exista y que `es_pendiente !== true` (`queja.controller.js:618-628` y `:734-740`). **Cualquier** clave no pendiente sirve como «clave de cierre» —incluida la propia `ABIERTO`—, porque no se exige pertenecer a un clasificador de cierre ni un código concreto (INC-11).
- **¿Qué clave indica pendiente?** `PEND` (para trabajos). En el resolver la decisión no usa `es_pendiente` sino el campo `resultado` enviado por el cliente, mapeado en código a `RESUELTO`/`PEND` (`trabajo.controller.js:414-416`). En cambio, el `POST /trabajo` legacy **sí** decide por `es_pendiente` de la clave recibida (`:185`). Dos mecanismos de decisión distintos para el mismo concepto (INC-13).
- El CRUD de claves (`POST/PUT/DELETE /tbClave`, permiso `nomencladores.gestionar`, `clave.routes.js:27-53`) permite crear/borrar claves y alternar `es_pendiente` (el update pasa `req.body` sin sanitizar, `clave.controller.js:159-161`) **sin auditoría**: renombrar `RESUELTO` o ponerle `es_pendiente=true` cambia el comportamiento de los flujos anteriores sin dejar rastro (INC-13).

## 5. Asignación y generación de trabajo

Endpoint: `POST /api/mp/asignacion`, permiso `asignaciones.crear` (ruta en `asignacion.routes.js`; lógica en `asignacion.controller.js:26-154`).

| Pregunta de la auditoría | Respuesta en el código |
|---|---|
| ¿Valida Probada/Pendiente? | **Sí.** 409 si ya está `Asignada` (`:42-49`), 400 si no es `Probada` ni `Pendiente` (`:50-57`), 404 si no existe (`:38-41`). |
| ¿Genera trabajo ABIERTO automático? | **Sí** (`:74-86`), con `getEstadoClave("ABIERTO")` idempotente. |
| ¿Asocia trabajadores a asignación y trabajo? | **Sí** (`:64-72` y `:88-95`); el esquema exige ≥1 trabajador (`asignacion.validation.js:30-33`). |
| ¿Pasa la queja a Asignada en la misma transacción? | **Sí** (`:29`, `:98-106`, commit `:136`). El update usa `validate: false` (INC-21), pero el valor escrito es correcto. |
| ¿Audita? | **Sí, doble y en la misma transacción:** Trabajo `CREATE` (`:109-123`) y Queja `ESTADO Probada/Pendiente → Asignada` (`:124-134`), con usuario e IP. |

Esta es la ruta **más fiel al documento**. Incoherencias asociadas:

- `DELETE /asignacion/:id` (`:198-211`) destruye la asignación sin revertir la queja `Asignada`, sin borrar/marcar el trabajo generado y sin auditar: la queja queda asignada a un trabajo huérfano (INC-10).
- La respuesta devuelve `trabajoId` duplicado en el cuerpo (`:140-141`), detalle menor de contrato.

## 6. Resolución de trabajo

Endpoint: `PATCH /api/mp/trabajo/:id/resolver`, permiso `trabajos.actualizar` (`trabajo.routes.js:91`; lógica en `trabajo.controller.js:376-503`).

| Pregunta de la auditoría | Respuesta en el código |
|---|---|
| ¿Valida trabajo ABIERTO? | **Sí**: compara contra el id de la clave `ABIERTO`; si no, 409 (`:390-397`). |
| ¿Valida queja Asignada? | **Sí**: 404 si no existe el trabajo/la queja; 409 si la queja no está `Asignada` (`:399-412`). |
| ¿Cómo decide Resuelta/Pendiente? ¿Usa la clave de cierre? | Por `resultado` (`completado`→ clave `RESUELTO` + queja `Resuelta`; `pendiente`→ clave `PEND` + queja `Pendiente`), `:414-416`. **No** usa una clave enviada por el cliente ni `es_pendiente`: la clave de trabajo destino la fija el servidor. Coincide en efecto con el documento, difiere en mecanismo (aceptable, pero ver INC-04/INC-13 para las otras dos vías de cierre de trabajo). |
| ¿Calcula duración real? | **Sí**, en servidor desde `trabajo.fecha` (inicio) hasta `fechaFin` (o ahora), redondeada a 0,1 h (`:421-431`); no se acepta la del cliente (aunque el esquema aún la declara, INC-19). |
| ¿Audita? | **Sí, doble y en transacción:** Trabajo `Abierto → Resuelto/Pendiente` con `duracionReal` en `detalle` (`:447-457`) y Queja `Asignada → destino` (`:458-468`). |

Matices: si `fechaFin < fechaInicio`, la duración queda `null` en silencio en lugar de rechazarse (`:428`); los `desde/hacia_estado` del trabajo se escriben como etiquetas fijas (`"Abierto"`, `"Resuelto"`) en vez de leer la clave real.

## 7. Auditoría (`tb_auditoria`)

### 7.1 Esquema

Definida en el modelo (`auditoria.model.js:8-49`) y en la migración (`20261119000000-create-tb-auditoria.js:10-21`), coincidentes: `id_auditoria` (BIGSERIAL), `entidad` VARCHAR(64) NOT NULL, `id_entidad` INT NOT NULL, `accion` VARCHAR(32) NOT NULL, `desde_estado`/`hacia_estado` VARCHAR(64) nullable, `usuario_id` INT NOT NULL, `detalle` JSONB, `ip` INET, `created_at` TIMESTAMP DEFAULT NOW. Indices por (entidad, id_entidad), usuario, created_at y acción. **Sí** se registran usuario (`req.userId` del JWT), IP (`getClientIp`, `auditService.js:63-65`) y timestamp (NOW() en BD, `auditService.js:36`). El servicio (`auditService.js:20-58`) inserta con placeholders parametrizados, y la convención declarada es llamarlo **dentro** de la transacción de la operación.

### 7.2 Cobertura por transición

| Flujo | ¿Audita la transición? | Observación |
|---|---|---|
| Crear queja | Sí | `CREATE → Abierta`, en tx |
| Prueba → Probada | **No** | Sin ninguna llamada en `prueba.controller.js` (INC-07) |
| Asignación → Asignada (+ trabajo) | Sí | Doble, en tx |
| Resolver trabajo | Sí | Doble, en tx, con duración |
| PUT genérico queja/trabajo | Sí | En tx; en trabajo guarda **ids enteros** en desde/hacia (`trabajo.controller.js:341-342`) frente a etiquetas en el resto (INC-16) |
| Cerrar queja (saga) | **Frágil** | Fuera de la tx de la saga, **después** de `res.json`, con `try/catch` que solo loguea; `desde_estado` por defecto `"Resuelta"` aunque se cierre desde `Probada` (`queja.controller.js:795-809`) (INC-09) |
| `POST /trabajo` legacy (mueve la queja) | **No** (la queja) | Solo audita el Trabajo `CREATE` |
| DELETE queja / trabajo | Sí | `DELETE` con estado anterior; sin guard de estado (INC-14) |
| DELETE asignación | **No** | Ni siquiera audita la asignación |
| CRUD de claves | **No** | Cambios de `es_pendiente`/borrados sin rastro (INC-13) |
| Backfill | **No** | Crea trabajos sin fila de auditoría (INC-17) |
| Compensación de la saga | **No** | La reversión no deja fila (el rollback borraría anyway cualquier fila en la misma tx) |

Consecuencias: el historial de una queja (`GET /:id/historial`, `AuditoriaController`) puede presentar saltos inexplicados (p. ej., `Abierta → Asignada` sin el paso por `Probada` causado por la prueba), orígenes falsos en cierres desde `Probada`, y tipos mezclados (enteros vs etiquetas) en los estados de trabajo.

## 8. Tabla comparativa completa

Severidad: 🔴 crítica (viola la máquina/reglas del documento o rompe el flujo), 🟠 media (incoherencia con impacto operativo/de trazabilidad), 🟡 baja (deuda menor o caso borde).

| ID | Documento dice | Código hace | ¿Coincide? | Gravedad | Propuesta de corrección |
|---|---|---|---|---|---|
| INC-01 | 7 estados; `Cerrada → Completada` tras consumo o declaración «sin materiales» | 6 estados (`queja.model.js:82`, Zod `:62,99`); `Cerrada` terminal en ambas tablas; sin endpoint ni declaración; 0 ocurrencias de «Completada» | **No** | 🔴 Crítica | Añadir `Completada` al modelo/Zod, transición `Cerrada → Completada` en la tabla única y endpoint `PATCH /queja/:id/completar` que exija consumo en Materials o declaración explícita |
| INC-02 | `Resuelta → Cerrada`; toda cerrada con ≥1 trabajo resuelto | Saga acepta `Probada` (`cierreQuejaSaga.js:40`) y cierra sin trabajos saltando el consumo (`:62`) | **No** | 🔴 Crítica | Restringir la saga a `Resuelta` y exigir ≥1 trabajo con clave `RESUELTO` antes de cerrar |
| INC-03 | Transiciones solo por sus eventos (prueba/asignación/resolver/cerrar) | `PUT /queja/:id` permite `Asignada→Resuelta/Pendiente`, `Probada→Asignada`, `Abierta→Probada`, `Resuelta→Cerrada` sin ejecutar el evento asociado (`queja.controller.js:592-615`) | **No** | 🔴 Crítica | Retirar `estado` del PUT genérico (o limitarlo a datos no estatales) y dejar cada cambio de estado a su endpoint dedicado |
| INC-04 | El trabajo se abre al asignar y se cierra por resolución | `POST /trabajo` crea el trabajo ya en la clave que envíe el cliente y mueve la queja a `Resuelta`/`Pendiente` al instante (`trabajo.controller.js:181-192`); exige `id_queja` (sin-queja imposible) | **No** | 🔴 Crítica | Forzar estado `ABIERTO` al crear por esta vía y no tocar la queja, o retirar el endpoint legacy en favor de la asignación automática |
| INC-05 | `Cerrada → Completada` registra consumo en Materials | Saga envía consumo sin `detalles`; Go exige detalles/trabajador válidos → 400 → compensación 502; además lee `id_trabajador` inexistente (real: `probador`) tragado por catch → cierre sin consumo (`cierreQuejaSaga.js:51-65,124-135`; `consumo_service.go:34-42`) | **No** | 🔴 Crítica | Construir el payload con `probador` y `detalles` reales (materiales del consumo del trabajo) o mover el registro de consumo al paso `completar`; no tragar el error de `findAll` |
| INC-06 | Una máquina de estados (una tabla δ) | Dos tablas divergentes (`queja.validation.js:110-117` vs `queja.controller.js:592-599`); `validateStateTransition` exportado y nunca usado | **No** | 🔴 Crítica | Una única tabla δ compartida (p. ej. en `queja.validation.js`) consumida por todos los endpoints; borrar la duplicada |
| INC-07 | `crear_prueba` → `Probada` registrada | Create + update sin transacción, `validate:false`, sin auditoría (`prueba.controller.js:140-155`) | Parcial | 🔴 Crítica | Envolver en transacción y auditar `Abierta/Pendiente → Probada` con usuario/IP |
| INC-08 | Al cerrar el trabajo con clave de resolución, la queja pasa a `Resuelta` (y viceversa) | `PUT /trabajo/:id` cambia la clave sin tocar la queja y permite resucitar trabajos resueltos a `ABIERTO` (`trabajo.controller.js:275-347`) | **No** | 🟠 Media | Prohibir cambios de `estado` por el PUT genérico; todo cierre/reapertura por el resolver |
| INC-09 | Cada transición se registra en `tb_auditoria` (usuario, IP, timestamp) | El cierre se audita tras `res.json`, fuera de tx, con error tragado y `desde_estado` inventado (`Queja` `Resuelta` por defecto) (`queja.controller.js:795-809`) | Parcial | 🟠 Media | Auditar dentro de la tx de la saga con el estado real leído al inicio; no responder antes de persistir la auditoría |
| INC-10 | La queja acumula sus trabajos/asignaciones | `DELETE /asignacion/:id` destruye sin revertir queja ni trabajo ni auditar (`asignacion.controller.js:198-211`); `PUT /trabajo` reasigna `id_queja` sin sincronizar estados | **No** | 🟠 Media | Borrado lógico con reversión compensada (volver a `Probada/Pendiente` y anular el trabajo) o prohibir el borrado con efectos vivos |
| INC-11 | Cierre con clave de queja (`tb_clave`) que indica resolución | Basta cualquier clave existente con `es_pendiente=false` (sirve hasta `ABIERTO`); sin exigir clasificador de cierre; `id_clavecierre` sin FK en el modelo | Parcial | 🟠 Media | Exigir clave del clasificador de cierre (o código `RESUELTO`) y añadir FK/`references` a `id_clavecierre` |
| INC-12 | (Figura 2.1) `Pendiente → Pendiente` por nuevo trabajo sin resolver | No implementada: ninguna tabla la contiene y el resolver exige `Asignada` | **No** (vs Figura) | 🟠 Media | Decidir la norma: o se elimina de la Figura, o el resolver acepta también origen `Pendiente` con trabajo propio |
| INC-13 | Claves estables de trabajo/cierre | Catálogo compartido editable por CRUD sin auditoría (update con body crudo); la decisión de destino usa `es_pendiente` en un sitio (`trabajo.controller.js:185`) y `resultado` en otro (`:414`); `RESUELTO` y `ABIERTO` comparten `es_pendiente=false` | Parcial | 🟠 Media | Proteger las claves de trabajo/cierre frente a edición/borrado, auditar el CRUD de claves y unificar el criterio de decisión |
| INC-14 | Ciclo de vida completo trazable de la queja | `DELETE` físico de queja y trabajo en cualquier estado, sin revertir estados asociados (solo audita el borrado) | Parcial | 🟠 Media | Borrado lógico o guardas por estado (no borrar en `Asignada`/`Cerrada` con trabajo vivo) |
| INC-15 | Cierre atómico con compensación si Materials falla | La llamada HTTP a Materials (con hasta 3 reintentos y timeouts de 10 s, `materialesService.js:7-34`) ocurre **dentro** de la transacción abierta de la saga (`cierreQuejaSaga.js:61-79`) | Parcial | 🟠 Media | Sacar la llamada de la tx (patrón reserva/compensa con estados intermedios) o acotar reintentos dentro de la saga |
| INC-16 | Auditoría uniforme por transición | El PUT de trabajo guarda ids enteros en `desde/hacia_estado`; el resto guarda etiquetas (`trabajo.controller.js:341-342` vs `:451-452`) | Parcial | 🟡 Baja | Normalizar a la descripción de la clave (o a su código) en todos los registros de Trabajo |
| INC-17 | (Trazabilidad de trabajos generados) | El backfill crea trabajos `ABIERTO` sin fila de auditoría (`backfill-…js:57-73`) | **No** | 🟡 Baja | Auditar con usuario de sistema o documentar la excepción operativa |
| INC-18 | `Probada` resulta de una prueba registrada | Editar/borrar la prueba no revierte el estado (solo ajusta «flujo», `prueba.controller.js:179-274`) | Parcial | 🟡 Baja | Al borrar/editar, recalcular el estado desde las pruebas restantes o prohibir la edición de pruebas que ya transicionaron |
| INC-19 | Contrato del resolver limpio | El esquema acepta `duracionReal` del cliente (ignorado) y no rechaza `fechaFin < fechaInicio` (duración `null` en silencio) (`trabajo.validation.js:63`, `trabajo.controller.js:428-431`) | Parcial | 🟡 Baja | Retirar `duracionReal` del esquema y validar `fechaFin >= fechaInicio` con 400 |
| INC-20 | Errores semánticos (404/400) | `POST /trabajo` sin null-check de queja → 500 si no existe; clave inexistente → `Pendiente` silencioso (`trabajo.controller.js:146-151,181-185`) | Parcial | 🟡 Baja | 404 explícito si la queja no existe; 400 si la clave de estado no existe |
| INC-21 | Validación de estados en el modelo | Varios updates masivos con `validate:false` eluden el `isIn` (asignación, prueba, saga, trabajo create); constante muerta y divergente `ESTADOS_COMPLETADOS` (`HistorialService.js:25`) | Parcial | 🟡 Baja | Quitar los `validate:false` donde el valor ya es válido, añadir CHECK de BD para `estado`, borrar la constante muerta |

Coincidencias fieles al documento (sin incoherencia): el camino feliz completo —crear (`Abierta`) → prueba (`Probada`) → asignación con trabajo `ABIERTO` y operarios → resolver (`Resuelta`/`Pendiente`) → reasignación desde `Pendiente`— está implementado y transaccionado; no existe transición directa `Asignada → Cerrada` en ninguna tabla; cada transición auditada guarda usuario, IP y timestamp; la queja acumula todos sus trabajos/resoluciones vía `hasMany`.

## 9. Impacto en las pruebas existentes

Suite inspeccionada (sin ejecutar): `backend-mp/tests/` — `queja.test.js`, `asignacion-trabajo.test.js`, `cierreSaga.test.js`, `auditoria.test.js`, `historial.test.js`, `auth.test.js`, `security.test.js`, `linea.test.js` (8 ficheros).

**Qué cubre hoy la máquina de estados:**

- `asignacion-trabajo.test.js` (7 casos, a–e + 409): (a) asignación crea trabajo abierto y mueve a `Asignada`; (e) exige `Probada/Pendiente`; 409 si ya `Asignada`; (b/c) resolver completado/pendiente; (d) resolver con queja no `Asignada` → 409; resolver trabajo no abierto → 409. **Es la única cobertura directa de transiciones, y coincide con el documento.**
- `cierreSaga.test.js` (6 casos): no encontrada, ya cerrada, estado inválido (desde `Abierta`), cierre sin trabajos, cierre con trabajos (mock de Materials), compensación si Materials falla. **Dos casos codifican el comportamiento incoherente actual** (ver abajo).
- `auditoria.test.js`: unidad de `logAuditoria` (INSERT parametrizado) y lectura de historial/listado con permisos. No verifica que cada transición audite.
- `queja.test.js`: solo health y listado con auth mockeada. **Sin cobertura de transiciones.**
- `historial.test.js`: lectura de historial unificado; sin transiciones.
- **Sin suite**: no existen tests de `prueba.controller`, del `create`/`update` legacy de trabajo, del `update`/`cerrar` de queja a nivel controlador, ni del CRUD de claves.

**Qué se rompería al corregir (conservando el espíritu de los tests fieles a–e):**

| Corrección | Tests que se romperían | Acción |
|---|---|---|
| INC-02 (saga solo desde `Resuelta` + exigir trabajo resuelto) | `cierreSaga.test.js:138-165` (parte de `Probada` y espera éxito) y `:114-136` (sin trabajos espera éxito) | Reescribir ambos casos: `Probada` → `ESTADO_INVALIDO`; sin trabajo resuelto → compensación |
| INC-05 (payload con `probador` + `detalles`) | `cierreSaga.test.js:158-164` espera `id_trabajador: 5` (campo que el mock inventa); el resto del caso puede mantenerse | Actualizar la expectativa al nuevo payload |
| INC-01/INC-03/INC-04/INC-06/INC-07/INC-08/INC-09 (fuente única de transiciones, retirar bypasses, auditar prueba y cierre en tx) | **Ninguno de la suite actual** (no hay tests de PUT genérico, POST trabajo legacy, prueba ni del controlador `cerrar`) | Añadir suites nuevas para cada endpoint afectado |
| Resto (INC-10 a INC-21) | Ninguno identificado | Añadir regresión específica por endpoint |

## 10. Plan de corrección propuesto

Orden de mayor a menor gravedad (sin implementar en esta auditoría). Esfuerzos: B = bajo (horas), M = medio (días), A = alto (semanas, incluye coordinación con Materials/frontend).

| Orden | Corrección | Esfuerzo | Riesgos |
|---|---|---|---|
| 1 | **Fuente única de la máquina (INC-06 + INC-01):** una sola tabla δ compartida; añadir `Completada` a modelo/Zod/tabla; borrar `validateStateTransition` muerto y la tabla duplicada del controlador. | M | Datos existentes con estados fuera de la nueva tabla (no debería haberlos: el universo actual es subconjunto). Tests de la suite no dependen de la tabla muerta. |
| 2 | **Cerrar los bypasses (INC-03 + INC-04 + INC-08):** retirar `estado` del PUT genérico de queja y del PUT de trabajo; forzar `ABIERTO` y no transicionar la queja en el `POST /trabajo` legacy (o retirarlo). | M–A | **Riesgo principal:** si el frontend usa el PUT genérico para alguna acción de UI, se rompería; hay que inventariar el uso en `QuejaDetallesModal` y flujos relacionados antes de tocar. Los tests fieles (asignación/resolver) no se ven afectados. |
| 3 | **Saga y Materials (INC-02 + INC-05 + INC-15):** cerrar solo desde `Resuelta` con ≥1 trabajo `RESUELTO`; payload de consumo real (con `probador` y `detalles`) o mover el consumo al nuevo paso `completar` con su declaración «sin materiales»; sacar la HTTP de la tx. | A | Contrato con `backend-materiales-go`; los casos de `cierreSaga.test.js` citados se reescriben. Coordinar con el flujo de consumo de materiales del Analista ( Materials ya tiene asignación/consumo propios). |
| 4 | **Completar el ciclo (INC-01):** endpoint `PATCH /queja/:id/completar` (`Cerrada → Completada`) exigiendo consumo registrado o declaración explícita, con auditoría. | M | Depende del orden 3 (qué significa «consumo registrado» tras la saga). Migración para el nuevo estado en modelo/Zod (sin cambio de BD si no hay CHECK). |
| 5 | **Auditoría completa (INC-07 + INC-09 + INC-17 + INC-16):** prueba con transacción + auditoría; cierre auditado dentro de la tx de la saga con el estado real; backfill con usuario de sistema; normalizar etiquetas de trabajo. | M | La auditoría dentro de la saga exige pasar usuario/IP a la saga; el historial mostrará entradas nuevas (impacto cosmético en reportes que cuenten transiciones). |
| 6 | **Endurecimiento (INC-10 a INC-15, INC-18 a INC-21):** borrados con guarda/reversión, clave de cierre restringida por clasificador, protección del catálogo de claves, validaciones de fechas, CHECK de BD para `estado`, limpieza de `validate:false` innecesarios. | M | Datos legacy que no cumplan las nuevas guardas (p. ej., quejas `Asignada` sin trabajo: mitigado por el backfill ya existente; claves de cierre históricas fuera del clasificador). Requiere ventana de mantenimiento o despliegue tolerante. |
| 7 | **Decisión normativa (INC-12):** resolver si `Pendiente → Pendiente` (Figura 2.1) se implementa en el resolver o se retira del documento; alinear Figura 2.1, Tabla 2.1 y la tabla fijada para esta auditoría. | B | Solo documental si se retira; funcional si se implementa (tocar el resolver y sus tests b/c). |

**Riesgo transversal:** ningún cambio de la máquina debe desplegarse sin (a) inventariar qué endpoints usa realmente el frontend para cada acción, (b) ejecutar el backfill de trabajos abiertos para las quejas `Asignada` heredadas, y (c) correr la suite completa de `backend-mp` (55 pruebas según el registro del proyecto) más las nuevas suites de prueba/trabajo/cierre que hoy no existen.
