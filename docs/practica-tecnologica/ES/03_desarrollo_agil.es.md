# 3. DESARROLLO DEL PROYECTO CON METODOLOGÍAS ÁGILES

## 3.1 Desarrollo de algoritmos del IS

Esta sección formaliza los algoritmos que sustentan el núcleo funcional de SISGAD5: la máquina de estados de la queja, el algoritmo de asignación con generación automática de trabajo, el algoritmo de resolución de trabajo y los algoritmos predictivos del Prediction Service.

### 3.1.1 Algoritmo de la máquina de estados de la queja

El ciclo de vida de una queja se modela como una máquina de estados finitos determinista M = (S, Σ, δ, s₀, F), donde S = {Abierta, Probada, Asignada, Pendiente, Resuelta, Cerrada, Completada} y F = {Completada}. La función de transición δ es parcial: no todas las combinaciones estado-evento están definidas, lo que impide transiciones no autorizadas (p. ej., no existe transición directa de Asignada a Cerrada).

El algoritmo de validación de transición se implementa en el MP Service y se ejecuta antes de cualquier cambio de estado:

1. Recibir evento Σ con identificador de queja y estado destino solicitado.
2. Consultar el estado actual de la queja en tb_queja.
3. Verificar que la pareja (estado_actual, evento) exista en la tabla de transiciones δ (Tabla 2.1 del Capítulo 2).
4. Si la transición es válida, ejecutar la acción asociada dentro de una transacción de base de datos.
5. Registrar la transición en tb_auditoria con usuario, IP y marca temporal.
6. Confirmar la transacción o revertirla ante cualquier error.

Este algoritmo garantiza la integridad del ciclo de vida de la queja y constituye la base del servicio MP (puerto 5002).

### 3.1.2 Algoritmo de asignación con generación automática de trabajo

El algoritmo de asignación se ejecuta en el endpoint `POST /api/mp/asignacion` y consta de las siguientes etapas, todas dentro de una única transacción SQL:

1. **Validar estado de la queja:** la queja debe estar en estado Probada o Pendiente. Si ya está Asignada, se rechaza con código 409 (acción obsoleta).
2. **Crear la asignación:** insertar en `tb_asignacion` con los datos recibidos (id_queja, fechaAsignacion).
3. **Asociar trabajadores:** insertar en `tb_asignacion_trabajadores` los operarios recibidos en el cuerpo de la solicitud.
4. **Generar trabajo automático:** insertar en `tb_trabajo` con estado ABIERTO (clave FK a tb_clave), fecha = fecha de asignación como fecha de inicio, y probador = primer trabajador asignado.
5. **Asociar trabajadores al trabajo:** insertar en `tb_trabajo_trabajadores` los mismos operarios de la asignación.
6. **Transicionar la queja:** actualizar `tb_queja` a estado Asignada.
7. **Auditar:** registrar en `tb_auditoria` la creación del trabajo y el cambio de estado de la queja, dentro de la misma transacción.
8. **Responder:** devolver HTTP 201 con el cuerpo de la asignación y el campo `trabajoId`.

El diagrama de secuencia de este algoritmo se presenta en la Figura 2.3 del Capítulo 2.

### 3.1.3 Algoritmo de resolución de trabajo

El algoritmo de resolución se ejecuta en el endpoint `PATCH /api/mp/trabajo/:id/resolver` y consta de las siguientes etapas:

1. **Validar existencia del trabajo:** buscar el trabajo por su ID. Si no existe, devolver HTTP 404.
2. **Validar estado del trabajo:** el trabajo debe estar en estado ABIERTO. Si ya fue resuelto, devolver HTTP 409.
3. **Validar estado de la queja asociada:** la queja debe estar en estado Asignada. Si no, devolver HTTP 409.
4. **Calcular fecha de fin:** usar la fechaFin proporcionada o la fecha actual si no se especifica.
5. **Calcular duración real:** calcular en horas a partir de `trabajo.fecha` (fecha de inicio) y `fechaFin`, redondeada a un decimal.
6. **Actualizar el trabajo:** cambiar estado a RESUELTO (si resultado = completado) o PEND (si resultado = pendiente), establecer `fecha` = fechaFin, y actualizar observaciones.
7. **Transicionar la queja:** a Resuelta (si completado) o Pendiente (si pendiente).
8. **Auditar:** registrar en `tb_auditoria` la transición del trabajo y de la queja, con la duración real calculada, dentro de la misma transacción.
9. **Responder:** devolver HTTP 200 con el trabajo actualizado y los trabajadores asociados.

Este algoritmo es el único camino válido de salida del estado Asignada, cumpliendo la restricción de máquina de estados del Capítulo 2.

### 3.1.4 Algoritmos predictivos

El Prediction Service (puerto 5005) implementa dos algoritmos de aprendizaje supervisado:

**Algoritmo de predicción de fallo de equipamiento (Random Forest):**
- Tipo: clasificación supervisada ternaria (Normal, Advertencia, Crítico).
- Variables de entrada: historial de fallos del equipo (frecuencia y tipo), tiempo transcurrido desde el último mantenimiento, tipo de equipo, provincia de despliegue, mes del año.
- Salida: etiqueta de estado del equipo.
- Justificación: evidencia empírica muestra que Random Forest supera a LSTM en precisión y tiempo de entrenamiento para redes FTTH [12].

**Algoritmo de predicción de demanda de materiales (ARIMA):**
- Tipo: pronóstico de series temporales.
- Variables de entrada: serie histórica de consumo trimestral por tipo de material, número de quejas en la provincia durante el trimestre anterior, estacionalidad del tráfico.
- Salida: pronóstico de demanda para el trimestre siguiente con intervalo de confianza.
- Justificación: ARIMA presentó menor error porcentual absoluto medio que la media móvil simple para la demanda de routers en una empresa proveedora de Internet [13].

Ambos algoritmos se exponen mediante endpoints REST consumidos por el API Gateway para alimentar los dashboards interactivos.

---

## 3.2 Desarrollo de software con metodologías ágiles

### 3.2.1 Metodología Scrum aplicada

El proyecto SISGAD5 se desarrolla bajo un enfoque ágil basado en Scrum, adaptado a un equipo de un único investigador que asume los roles de Product Owner, Scrum Master y Developer [VERIFICAR-D2].

**Product Owner:** define las prioridades del backlog, elabora las historias de usuario y valida los criterios de aceptación de cada incremento.

**Scrum Master:** facilita la planificación de sprints, elimina impedimentos y asegura el cumplimiento de los rituales (planificación, daily, revisión y retrospectiva).

**Developer:** ejecuta el desarrollo, las pruebas unitarias y de integración, y la documentación técnica.

Cada sprint entrega un incremento funcional verificable. La definición de terminado (Definition of Done) de un incremento incluye:

- El código pasa las pruebas unitarias y de integración correspondientes.
- La documentación de API está actualizada.
- Se ha verificado el cumplimiento de los controles de seguridad (JWT, RBAC, CORS).
- El incremento ha sido revisado contra los criterios de aceptación definidos en el sprint.

### 3.2.2 Artefactos de software

El sistema se organiza en cinco microservicios, cada uno dueño exclusivo de su base de datos PostgreSQL, cumpliendo el principio de Database per Service. El frontend se comunica únicamente con el API Gateway, nunca directamente con los microservicios.

**Tabla 3.1 – Servicios del sistema y puertos**

| Servicio | Tecnología | Puerto | Base de datos | Responsabilidad |
|---|---|---|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind | 5004 | — | Interfaz de usuario y dashboards |
| API Gateway | Node.js + Express + http-proxy-middleware | 5000 | — | Punto único de entrada, validación JWT, propagación de claims |
| Users Service | Node.js + Express + Sequelize | 5001 | bd_users | Autenticación, usuarios, roles, permisos RBAC |
| MP Service | Node.js + Express + Sequelize + Zod | 5002 | bd_mp | Ciclo de quejas, asignaciones, trabajos, auditoría |
| Materials Service | Go + gorilla/mux + GORM | 5003 | bd_materiales | Inventario, consumo de materiales, catálogos |
| Prediction Service | Python 3.11+ + FastAPI + scikit-learn | 5005 | bd_predictions | Entrenamiento e inferencia de modelos predictivos |
| PostgreSQL | 17+ | 5432 | 4 bases de datos | Una BD por microservicio |
| Redis | 7+ | 6379 | caché | Sesiones y datos temporales |

**Tabla 3.2 – Endpoints principales del MP Service**

| Método | Endpoint | Descripción | Permiso requerido |
|---|---|---|---|
| POST | /api/mp/asignacion | Crear asignación con generación automática de trabajo | asignaciones.crear |
| GET | /api/mp/asignacion | Listar asignaciones | asignaciones.leer |
| GET | /api/mp/asignacion/:id | Obtener asignación por ID | asignaciones.leer |
| DELETE | /api/mp/asignacion/:id | Eliminar asignación | asignaciones.eliminar |
| PATCH | /api/mp/trabajo/:id/resolver | Resolver trabajo abierto (completado → Resuelta, pendiente → Pendiente) | trabajos.actualizar |
| GET | /api/mp/trabajo/:id | Obtener trabajo por ID | trabajos.leer |
| POST | /api/mp/trabajo | Crear trabajo sin queja (uso interno) | trabajos.crear |
| POST | /api/mp/prueba | Registrar prueba de diagnóstico | quejas.crear |
| POST | /api/mp/queja | Crear nueva queja | quejas.crear |

La validación de entradas se realiza con Zod en el MP Service, y los códigos HTTP semánticos (400, 401, 403, 404, 409, 500) se aplican según corresponda.

### 3.2.3 Pruebas y calidad de software

El proyecto incluye suites de pruebas automatizadas para verificar la corrección del núcleo transaccional y del componente predictivo.

**Pruebas en backend-mp (Node.js + Jest + Supertest):**

La suite completa de backend-mp incluye 55 pruebas distribuidas en 8 suites, todas pasando. Las pruebas relevantes para el flujo de asignación y trabajo se encuentran en `tests/asignacion-trabajo.test.js` y cubren:

- (a) Crear asignación genera trabajo Abierto con operarios y mueve la queja a Asignada en una sola transacción, devolviendo `trabajoId`.
- (b) Resolver trabajo con resultado `completado` lleva la queja a Resuelta y el trabajo a RESUELTO.
- (c) Resolver trabajo con resultado `pendiente` lleva la queja a Pendiente y el trabajo a PEND.
- (d) Transición ilegal desde una queja no Asignada devuelve HTTP 409.
- (e) La asignación sigue exigiendo estado Probada o Pendiente (estado Abierta devuelve 400).
- Resolver un trabajo que no está Abierto devuelve HTTP 409.
- Asignar una queja ya Asignada devuelve HTTP 409.

**Pruebas de seguridad:** las pruebas verifican que el middleware `tienePermiso` rechace solicitudes sin el permiso requerido (HTTP 403) y que las acciones obsoletas (prueba/asignación sobre queja ya Asignada) devuelvan HTTP 409.

**Cobertura:** el objetivo de cobertura es ≥ 70 % en servicios críticos, verificado al final de cada fase.

### 3.2.4 Integración continua y despliegue (CI/CD)

El despliegue se realiza mediante contenedores Docker, permitiendo ejecutar el sistema tanto en entornos de desarrollo local como en los servidores de ETECSA.

**Requerimientos mínimos de infraestructura:**
- Entorno de desarrollo y pruebas: Docker Engine 24+, al menos 8 GB de RAM y 20 GB de espacio en disco.
- Producción en ETECSA: los requerimientos se ajustarán a la infraestructura disponible en la DAG5, determinada durante la Fase D en coordinación con el personal técnico de la entidad.

**Seguridad en el despliegue:**
- JWT con validación de arranque: falla si falta `JWT_SECRET` (no hay fallbacks de credenciales hardcodeadas).
- Middleware de autenticación y autorización en todas las rutas sensibles.
- CORS con lista blanca de orígenes permitidos.
- Los materiales (puerto 5003) son accesibles solo a través del API Gateway en producción.

Cada microservicio es dueño exclusivo de su base de datos, y no está permitido acceder directamente a la BD de otro microservicio, garantizando el acoplamiento débil y la independencia de despliegue.

### 3.2.5 Gestión de riesgos del desarrollo

Los riesgos identificados durante el desarrollo se evalúan según probabilidad (1 = raro, 5 = casi seguro) e impacto (1 = mínimo, 5 = severo), con nivel resultante del producto de ambas dimensiones.

**Tabla 3.3 – Registro de riesgos del desarrollo**

| ID | Riesgo | Prob. | Imp. | Nivel | Estrategia de mitigación | Responsable |
|---|---|---|---|---|---|---|
| R-01 | Calidad insuficiente de datos históricos para modelos predictivos | 4 | 4 | 16 (crítico) | Validación temprana del dataset en Fase A; reducir alcance a reglas con umbrales si es insuficiente | Investigador |
| R-02 | Retrabajo por diseño incompleto del contrato OpenAPI del Prediction Service | 3 | 2 | 6 (moderado) | Definir contrato OpenAPI completo antes de implementar | Investigador |
| R-03 | Retraso en disponibilidad del dataset histórico depurado | 3 | 4 | 12 (elevado) | Acordar calendario de entrega con la DAG5; usar datos sintéticos mientras se espera | Investigador / DAG5 |
| R-04 | Restricciones de red en ETECSA que impidan despliegue contenedorizado | 3 | 4 | 12 (elevado) | Coordinar requerimientos de Docker y puertos con la DAG5; prever despliegue en VM | Investigador / DAG5 |
| R-05 | Pérdida de trazabilidad entre SISGAD5 y SAP MM/PP | 3 | 3 | 9 (moderado) | Materials Service registra consumo por orden de trabajo sin duplicar lógica de SAP | Investigador |

Los riesgos se revisan al final de cada sprint. Los que superen el nivel 12 se escalan al tutor académico.

---

## Fuentes citadas en esta sección

> Conforme a REGLAS_BASE.md, ninguna cita queda cerrada hasta verificar autor/título/año/URL reales. Estado: BORRADOR.

Las fuentes citadas en este capítulo son las ya verificadas del documento final:

[1] ETECSA S.A. — información institucional sobre la operadora integral de telecomunicaciones de Cuba. Sitio web oficial: https://www.etecsa.cu [VERIFICAR: página exacta y fecha de acceso].

[6] Lineamientos de la Política Económica y Social y Política Nacional de Desarrollo Científico-Tecnológico e Innovación de Cuba (2021–2030). [VERIFICAR: edición oficial].

[7] Revista Tono (ETECSA). Empleo de SAP en la gestión logística de ETECSA [Текст]. – La Habana : ETECSA. – URL: [URL exacta del artículo en la Revista Tono] (дата обращения: 08.12.2026). [VERIFICAR: localizar el artículo exacto].

[12] Hermansyah, H. Comparative Analysis of Random Forest and Long Short-Term Memory for Predicting Optical Power Degradation in FTTH Networks [Текст] / H. Hermansyah, T. Taufiq, D. Hamdhana, M. Ula, M. Ikhwanus // Jurnal Applied Information Communication (JAIC). – 2026. – Vol. 10, no. 4. – DOI 10.30871/jaic.v10i4.13717.

[13] Ferreira, M. V. dos S. Previsão de demanda de insumos críticos na área de telecomunicações [Текст] / M. V. dos S. Ferreira, T. Magalhães Amaral, A. C. Gonçalves Castro Silva, P. Vieira Souza Santos // Iberoamerican Journal of Industrial Engineering. – 2026. – Vol. 18. – DOI 10.5007/2175-8018.2026.e109487.

>[VERIFICAR-D2] Schwaber, M. The Scrum Guide (2020) — versión oficial en scrumguides.org (RU/ES). Candidata para fundamentar el uso de metodologías ágiles (Cap. 3.2.1). NO citada en el texto pendiente de verificación.

>[VERIFICAR-B3] Documentación oficial de Docker, Kubernetes, Node.js, Go, React como recursos electrónicos con fecha de acceso (Cap. 3.2.2 y 3.2.4). NO citada en el texto pendiente de verificación.
