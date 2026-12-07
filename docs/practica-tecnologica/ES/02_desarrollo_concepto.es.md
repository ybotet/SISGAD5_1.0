# 2. DESARROLLO DEL CONCEPTO DEL PROYECTO

## 2.1 Análisis del dominio

### 2.1.1 Aspectos socioeconómicos del proyecto

El proyecto SISGAD5 se desarrolla para la Dirección de Atención al Gobierno 5 (DAG5) de ETECSA S.A., única operadora integral de servicios de telecomunicaciones de Cuba [1]. La DAG5 tiene como misión fundamental la implementación y el mantenimiento de forma oportuna y segura de los Servicios Especiales de Gobierno, en función de la Defensa tanto en tiempo de paz como en Situaciones Excepcionales, lo que le confiere un carácter estratégico para la empresa y el país.

Entre los servicios que gestiona la DAG5 se encuentran: telefonía básica, telefonía móvil, transmisión de datos, y venta de mercancías de telefonía básica, móvil y de transmisión de datos. Además, se debe llevar el control de los materiales utilizados en cada actividad, la demanda de los mismos y la asignación de labores a los trabajadores de la entidad.

El proceso operativo actual se caracteriza por la fragmentación de la información operativa: los datos de quejas, asignaciones de personal y consumo de materiales residen en sistemas o soportes heterogéneos (planillas, registros locales, correo electrónico), lo que impide una visión unificada del estado operativo y retrasa la toma de decisiones del personal directivo [1].

El sistema propuesto introduce una plataforma de microservicios que centraliza el ciclo operativo completo: registro de queja, diagnóstico, asignación de brigadas, ejecución del trabajo y resolución, con trazabilidad financiera (precio congelado en el momento de la operación) y auditoría de acciones (quién, qué, cuándo).

### 2.1.2 Modelos matemáticos de los procesos del dominio

El dominio se modela mediante una máquina de estados finitos para la queja. Las transiciones permitidas son:

- Abierta → Probada: tras crear una prueba
- Probada → Pendiente: posponer
- Pendiente → Probada: reprobar
- Pendiente → Asignada: reasignar (genera nuevo trabajo abierto)
- Probada → Asignada: crear asignación (genera trabajo abierto automáticamente)
- Asignada → Resuelta: resolver trabajo (completado)
- Asignada → Pendiente: resolver trabajo (pendiente)
- Resuelta → Cerrada: cerrar queja

Esta máquina de estados garantiza que no existan transiciones directas no autorizadas desde el estado Asignada, salvo a través de la resolución de un trabajo asociado. Cada transición queda registrada en el sistema de auditoría.

El diagrama de estados de la queja se presenta a continuación:

```mermaid
stateDiagram-v2
    [*] --> Abierta
    Abierta --> Probada: crear prueba
    Probada --> Pendiente: posponer
    Pendiente --> Probada: reprobar
    Pendiente --> Asignada: reasignar
    Probada --> Asignada: crear asignación (genera Trabajo Abierto)
    Asignada --> Resuelta: resolver trabajo (completado)
    Asignada --> Pendiente: resolver trabajo (pendiente)
    Resuelta --> Cerrada: cerrar queja
```

*Figura 2.1. Máquina de estados de la queja.*

El modelo de datos relacional incluye las siguientes entidades principales:

| Entidad | Descripción |
|---|---|
| tb_queja | Quejas técnicas con estado, fecha, prioridad, probador, y referencias a teléfono/línea/pizarra |
| tb_asignacion | Asignaciones de brigadas a quejas, con fecha de asignación |
| tb_asignacion_trabajadores | Relación muchos-a-muchos entre asignaciones y trabajadores |
| tb_trabajo | Trabajos de mantenimiento asociados a quejas, con estado FK a tb_clave |
| tb_trabajo_trabajadores | Relación muchos-a-muchos entre trabajos y trabajadores |
| tb_clave | Catálogo de claves para estados de trabajo (ABIERTO, RESUELTO, PEND) |
| tb_auditoria | Registro de acciones con entidad, usuario, IP y timestamp |

La columna `tb_trabajo.estado` es una clave foránea a `tb_clave`. Mientras el trabajo está abierto, `tb_trabajo.fecha` representa la fecha de inicio; al resolver, pasa a ser la fecha de fin.

Los modelos predictivos utilizan series temporales de fallos históricos para predecir la probabilidad de fallo de equipamiento y la demanda de inventario de materiales, con métricas de evaluación como MAE y RMSE [3, 5].

---

## 2.2 Aseguramiento y protección del proyecto

### 2.2.1 Acuerdo del equipo y responsabilidades

El desarrollo sigue un enfoque ágil basado en Scrum, con roles definidos para el desarrollo de microservicios, diseño de bases de datos, implementación del frontend y validación experimental del modelo predictivo. Cada miembro del equipo tiene responsabilidades claras en la entrega de incrementos funcionales por sprint.

### 2.2.2 Evaluación de recursos del proyecto

El sistema se despliega sobre una infraestructura de contenedores Docker con los siguientes servicios:

| Servicio | Tecnología | Puerto | Base de datos |
|---|---|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind | 5004 | — |
| API Gateway | Node.js + Express + http-proxy-middleware | 5000 | — |
| Users Service | Node.js + Express + Sequelize | 5001 | bd_users |
| MP Service | Node.js + Express + Sequelize + Zod | 5002 | bd_mp |
| Materials Service | Go + gorilla/mux + GORM | 5003 | bd_materiales |
| Prediction Service | Python 3.11+ + FastAPI + scikit-learn | 5005 | bd_predictions |
| PostgreSQL | 17+ | 5432 | 4 bases de datos |
| Redis | 7+ | 6379 | caché |

Cada microservicio es dueño exclusivo de su base de datos, y el frontend se comunica únicamente con el API Gateway, nunca directamente con los microservicios.

### 2.2.3 Gestión de riesgos de implementación

Los principales riesgos identificados y sus estrategias de mitigación son:

1. **Dependencia de divisas para licencias comerciales:** mitigada usando tecnologías de código abierto exclusivas (Node.js, Go, Python, React, PostgreSQL, Redis, Docker).
2. **Restricciones de infraestructura de red en Cuba:** mitigada con despliegue contenedorizado en infraestructura propia de ETECSA, sin dependencia de nube externa.
3. **Integración con SAP MM/PP existente:** el sistema propuesto no sustituye a SAP, sino que cubre el vacío operativo entre la gestión logística empresarial y el mantenimiento en terreno, preservando la trazabilidad de materiales por orden de trabajo [7].
4. **Seguridad de la información:** implementada mediante JWT con validación de arranque (sin fallbacks de secretos), middleware de autenticación y autorización (RBAC), y CORS con lista blanca.

---

## 2.3 Planificación arquitectónica y de calendario

### 2.3.1 Arquitectura del sistema

El sistema sigue una arquitectura de microservicios con comunicación REST/JSON entre servicios. El API Gateway es el único punto de entrada para el frontend y propaga los claims del JWT a los servicios de backend. Cada servicio es autónomo y posee su propia base de datos PostgreSQL, cumpliendo el principio de que cada microservicio es dueño exclusivo de su BD.

```mermaid
flowchart TD
    FE[Frontend React 18] --> GW[API Gateway Node.js/Express]
    GW --> US[Users Service]
    GW --> MPS[MP Service]
    GW --> MS[Materials Service Go]
    GW --> PS[Prediction Service Python]
    US --> UDB[(bd_users)]
    MPS --> MPDB[(bd_mp)]
    MS --> MSDB[(bd_materiales)]
    PS --> PSDB[(bd_predictions)]
    GW -.-> Redis[(Redis Cache)]
```

*Figura 2.2. Arquitectura de componentes del sistema SISGAD5.*

El diagrama de secuencia del flujo principal (asignación de una queja y generación automática de trabajo) es:

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant GW as API Gateway
    participant MPS as MP Service
    participant MPDB as MP DB

    FE->>GW: POST /api/mp/asignacion {id_queja, fechaAsignacion, trabajadores}
    GW->>MPS: POST /api/mp/asignacion (JWT validado, permiso asignaciones.crear)
    MPS->>MPDB: Validar queja (estado Probada/Pendiente, no Asignada)
    MPS->>MPDB: INSERT tb_asignacion + tb_asignacion_trabajadores
    MPS->>MPDB: INSERT tb_trabajo (estado ABIERTO, fecha=fechaInicio)
    MPS->>MPDB: INSERT tb_trabajo_trabajadores
    MPS->>MPDB: UPDATE tb_queja SET estado='Asignada'
    MPS->>MPDB: INSERT tb_auditoria (Trabajo y Queja)
    MPS-->>GW: 201 {trabajoId, ...}
    GW-->>FE: 201 {trabajoId, ...}
```

*Figura 2.3. Secuencia del flujo de asignación y generación automática de trabajo.*

### 2.3.2 Plan de implementación

El desarrollo se organiza en fases siguiendo metodologías ágiles:

| Fase | Contenido | Estado |
|---|---|---|
| Fase A | Limpieza y seguridad (JWT, CORS, RBAC, puertos cerrados) | Completada |
| Fase B | Reorganización y correcciones (migraciones, rutas, tests, saga) | En progreso |
| Fase C | Documentación del informe de práctica | En progreso |
| Fase D | Predictivo (setup, features, modelos, API, MLOps, tests) | Pendiente |

Cada fase incluye pruebas funcionales y de integración, con suites automatizadas en los servicios Node.js (Jest/Supertest) y Go (testing nativo).

### 2.3.3 Cronograma de desarrollo

El cronograma se ajusta a la planificación arquitectónica y a las entregas parciales del proyecto de práctica tecnológica, con hitos definidos para cada fase y revisión periódica del avance.

---

## Fuentes citadas en esta sección (borrador — pendientes de verificación)

> Conforme a REGLAS_BASE.md, ninguna cita queda cerrada hasta verificar autor/título/año/URL reales. Estado: BORRADOR.

[1] ETECSA S.A. — información institucional sobre la operadora integral de telecomunicaciones de Cuba. Sitio web oficial: https://www.etecsa.cu [VERIFICAR: página exacta y fecha de acceso]. (reutilizada del Cap. 1)

[3] Nurcahyanto et al. — IEEE Access 2025 (machine learning para fiabilidad de redes de telecomunicaciones). [VERIFICAR]. (reutilizada del Cap. 1)

[5] Gui et al. — FITEE 2025 (AIOps como estándar emergente para predicción de fallos). [VERIFICAR]. (reutilizada del Cap. 1)

[6] Lineamientos de la Política Económica y Social y Política Nacional de Desarrollo Científico-Tecnológico e Innovación de Cuba (2021–2030). [VERIFICAR: edición oficial]. (reutilizada del Cap. 1)

[7] Empresa de Telecomunicaciones de Cuba S.A. (ETECSA). Uso de SAP para la gestión logística (módulos MM y PP) desde el año 2000 [Текст]. – La Habana : ETECSA, [s.a.]. – [VERIFICAR: documento interno / memoria corporativa]. (reutilizada del Cap. 1)

>[VERIFICAR-D1] Schwaber, M. The Scrum Guide (2020) — versión oficial en scrumguides.org (RU/ES). Candidata para fundamentar el uso de metodologías ágiles (Cap. 2.2.1 y 3.1/3.2). NO citada en el texto pendiente de verificación.

>[VERIFICAR-D2] ГОСТ 34.601-90 (этапы создания автоматизированных sistemas). Candidata para la planificación de etapas (Cap. 2.3). NO citada en el texto pendiente de verificación.

>[VERIFICAR-B2] Richards, M. «Fundamentals of Software Architecture» u obra posterior de O'Reilly. Candidata para arquitectura de microservicios (Cap. 2.3.1). NO citada en el texto pendiente de verificación.

>[VERIFICAR-B3] Documentación oficial de Docker, Kubernetes, Node.js, Go, React como recursos electrónicos con fecha de acceso (Cap. 2.2.2 y 2.3.1). NO citada en el texto pendiente de verificación.