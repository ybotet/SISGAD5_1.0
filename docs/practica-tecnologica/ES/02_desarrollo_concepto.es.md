# 2. DESARROLLO DEL CONCEPTO DEL PROYECTO

## 2.1 Análisis del dominio

### 2.1.1 Aspectos socioeconómicos del proyecto

El desarrollo de SISGAD5 no constituye únicamente una mejora técnica del flujo operativo de la DAG5. Su implementación genera impactos medibles en la dimensión operativa, económica y estratégica de la empresa, que se describen a continuación a partir del contexto real de ETECSA y del marco de política nacional vigente.

**Dimensión operativa: reducción de tiempos y trazabilidad del ciclo de la queja.**

En el esquema actual, la gestión de una queja técnica en ETECSA atraviesa múltiples niveles de atención presencial y telefónica, con plazos de respuesta que en la práctica pueden dilatarse durante semanas. Un reportaje del diario Juventud Rebelde documentó el caso de un usuario cuyo servicio permaneció interrumpido desde julio de 2024 hasta octubre de 2025, con repetidas quejas registradas en los números 114 y 118, visitas a la oficina de Atención a la Población de Lawton y cartas a la Presidencia de ETECSA, sin que se resolviera la causa raíz del problema [10]. El propio sistema de gestión de incidencias de ETECSA establece un plazo promedio de 18 días para la respuesta, pero reconoce que "algunas se tramitan en menor plazo y otras por su complejidad demoran más". Esta variabilidad en los tiempos de resolución es precisamente el indicador que SISGAD5 busca reducir mediante la trazabilidad completa del ciclo queja → diagnóstico → asignación → ejecución → resolución.

La centralización del flujo en un único punto de consulta elimina la fragmentación actual entre planillas, registros locales y correo electrónico. Cada transición de estado queda registrada en `tb_auditoria` con usuario, IP y marca temporal, lo que permite identificar en qué etapa del ciclo se producen las demoras y actuar sobre ellas. Para la DAG5, esto se traduce en una mejora directa de los indicadores de calidad que la empresa reporta trimestralmente a las Subcomisiones Territoriales de Protección al Consumidor.

**Dimensión económica: sustitución de importaciones y retención de divisas.**

El uso exclusivo de tecnologías de código abierto (Node.js, Go, Python, React, PostgreSQL, Redis, Docker) elimina el pago de licencias recurrentes en divisas, resultado imposible para una empresa cubana sometida a restricciones de importación y acceso a servicios en la nube. Pero el impacto económico va más allá del ahorro en licencias. El Ministerio de Comunicaciones ha identificado explícitamente la sustitución efectiva de importaciones de productos y servicios informáticos como uno de los indicadores de impacto de la política para el fortalecimiento de la empresa estatal de aplicaciones y servicios informáticos. El Programa Sectorial de Ciencia, Tecnología e Innovación de Transformación Digital (2026–2030) del MINCOM y el GEIC establece entre sus metas "fortalecer la soberanía tecnológica en el desarrollo de la informática y las telecomunicaciones" y promover el desarrollo de plataformas y aplicaciones nacionales. SISGAD5 se alinea directamente con ese objetivo: es un desarrollo propio, desplegado en infraestructura de ETECSA, que retiene el conocimiento técnico y las divisas dentro de la economía nacional. [11]

**Dimensión estratégica: alineación con la política de informatización y la Agenda Digital Cubana.**

El proyecto responde a los Lineamientos de la Política Económica y Social del Partido y la Revolución, que reconocen la informatización de la sociedad como eje estratégico, y se inserta en la Agenda Digital Cubana al 2030. Esta agenda establece, entre sus objetivos, "transformar los sistemas económicos, financieros, comerciales, logísticos y productivos, de manera que tributen al crecimiento económico del país y del bienestar de la población, introduciendo tecnologías digitales en el diseño e implementación de los procesos de gestión, producción y distribución de bienes y servicios". La DAG5, como dirección responsable de los Servicios Especiales de Gobierno, opera en un ámbito donde la oportunidad y la seguridad de las comunicaciones tienen implicaciones que trascienden la operación comercial ordinaria. Un sistema que garantice la trazabilidad completa de cada queja y anticipe fallos de equipamiento contribuye directamente a la misión de la Dirección: "la implementación y mantenimiento de forma oportuna y segura de los Servicios Especiales de Gobierno, en función de la Defensa tanto en tiempo de paz, como en Situaciones Excepcionales".

Adicionalmente, el desarrollo de SISGAD5 genera capacidad técnica local. El personal de la DAG5 que participe en la validación del sistema y en la interpretación de los dashboards predictivos adquiere competencias en el uso de herramientas de analítica que hoy no forman parte de su rutina operativa. Esta transferencia de conocimiento es un activo intangible que permanece en la empresa y reduce la dependencia de consultoría externa.

SISGAD5 no es solo un software, sino un instrumento para cerrar la brecha entre la gestión logística empresarial (cubierta por SAP) y la ejecución del mantenimiento en terreno, que hoy depende de procesos manuales y dispersos. Su valor socioeconómico radica en que ataca un problema existente: la dilatación de los tiempos de respuesta y la pérdida de trazabilidad en el ciclo de la queja, con una solución alineada con la política nacional de soberanía tecnológica y sustitución de importaciones.

### 2.1.2 Modelos matemáticos de los procesos del dominio

Esta sección formaliza dos componentes del dominio: la máquina de estados que gobierna el ciclo de vida de la queja técnica, y los modelos predictivos que se emplearán para anticipar fallos de equipamiento y demanda de materiales. La formalización de la máquina de estados permite verificar la completitud del flujo y sirve de base para la implementación del servicio MP en el Capítulo 3. Los modelos predictivos, por su parte, definen la familia de algoritmos y las variables de entrada que se utilizarán en la Fase D del proyecto.

#### 2.1.2.1 Máquina de estados finitos de la queja técnica

El ciclo de vida de una queja en la DAG5 se modela como una máquina de estados finitos determinista, definida formalmente como la tupla M = (S, Σ, δ, s₀, F), donde:

- **S** = {Abierta, Probada, Asignada, Pendiente, Resuelta, Cerrada, Completada} es el conjunto finito de estados.
- **Σ** = {crear_queja, realizar_prueba, asignar_trabajador, crear_trabajo, asignar_materiales, cerrar_queja} es el alfabeto de eventos que disparan transiciones.
- **δ : S × Σ → S** es la función de transición parcial, definida en la Tabla 2.1.
- **s₀** = Abierta es el estado inicial.
- **F** = {Cerrada} es el conjunto de estados de aceptación.

**Tabla 2.1 – Función de transición δ de la máquina de estados de la queja**

| Estado Actual | Estado Siguiente | Condición | Acción |
|---|---|---|---|
| Abierta | Probada | Prueba/diagnóstico registrado (no requiere resultado exitoso) | Registrar prueba, cambiar estado. |
| Probada | Asignada | Trabajador (operario) asignado a la queja | Asignar trabajador a la QUEJA |
| Probada | Resuelta | Queja resuelta sin intervención de un trabajo (diagnóstico resolutivo) | Marcar resolución directa tras la prueba |
| Asignada | Resuelta | Decisión "Trabajo de campo": Sí, se resolvió | Cerrar con resolución obtenida en el trabajo |
| Asignada | Pendiente | Decisión "Trabajo de campo": No resuelta | El trabajo ejecutado no resolvió la queja |
| Pendiente | Pendiente | Nuevo trabajo realizado sobre la queja sin resolverla (re-iteración) | Registrar otro intento de reparación |
| Pendiente | Probada | Se realiza otra prueba (diagnóstico) | Registrar nueva prueba |
| Pendiente | Asignada | Cambio de trabajadores para otra reparación | Reasignar trabajadores a la queja |
| Pendiente | Resuelta | Trabajo cerrado con resolución | Cerrar trabajo con resultado positivo |
| Resuelta | Cerrada | Confirmación final del cierre | Cambiar estado |
| Cerrada | Completada | Tras el cierre: registra consumo de materiales o declara explícitamente "no se necesitaron materiales" | Culminar el ciclo (única salida válida del cierre) |

La función δ es parcial: no todas las combinaciones estado-evento están definidas. Por ejemplo, desde el estado Asignada no existe una transición directa a Cerrada, lo que impide cerrar una queja sin haber pasado por Resuelta. Esta restricción garantiza que toda queja cerrada tenga al menos un trabajo de mantenimiento asociado y resuelto, condición necesaria para la trazabilidad financiera que exige la DAG5.

El diagrama de estados correspondiente se presenta en la Figura 2.1.

**Figura 2.1. Máquina de estados de la queja.**

```mermaid
stateDiagram-v2
    [*] --> Abierta: Crear queja (Probador)
    Abierta --> Probada: Registrar prueba / diagnostico
    Probada --> Asignada: Supervisor asigna trabajador
    Probada --> Resuelta: Diagnostico resuelve (sin trabajo)
    Probada --> Pendiente: Otra prueba (iteracion)
    state "Trabajo de campo?" as TD {
        [*] --> Ejecucion
    }
    Asignada --> TD: Trabajo ejecutado en campo
    TD --> Resuelta: Si se resolvio
    TD --> Pendiente: No resuelta
    Pendiente --> Pendiente: Otro trabajo sin resolver
    Pendiente --> Probada: Otra prueba (diagnostico)
    Pendiente --> Asignada: Cambio de trabajadores
    Pendiente --> Resuelta: Trabajo cerrado con resolucion
    Resuelta --> Cerrada: Confirmar cierre (Probador)
    Cerrada --> Completada: Analista registra consumo O declara sin materiales
    Completada --> [*]: Fin del ciclo (unico terminal)
    note right of Abierta
        Estado inicial
        Prioridad calculada
    end note
    note right of Probada
        Basta el resultado de una prueba
        (diagnostico), no requiere exito
    end note
    note right of Asignada
        Trabajador (operario) asignado a la QUEJA
    end note
    note right of Pendiente
        Trabajo en ejecucion o pendiente
        de re-intento. Puede iterar
        Pendiente -> Pendiente si el nuevo
        trabajo no resolvio la queja
    end note
    note right of Resuelta
        Via trabajo de campo o resuelta
        sin trabajo (diagnostico)
    end note
    note right of Cerrada
        Cierre confirmado por el Probador.
        NO es terminal: espera al Analista
        de materiales
    end note
    note right of Completada
        Unico fin de ciclo. El Analista
        registro materiales o declaro
        que no se necesitaron
    end note
```

Cada transición ejecutada por δ se registra en la tabla `tb_auditoria` con el identificador de la queja, el usuario que ejecutó la acción, la dirección IP y la marca temporal. Este registro constituye la evidencia de trazabilidad del ciclo de vida completo.

#### 2.1.2.2 Modelos predictivos

El sistema incorpora dos modelos predictivos cuyas salidas alimentan los dashboards de soporte a la decisión: uno para la probabilidad de fallo de equipamiento y otro para la demanda de materiales críticos. Ambos se entrenarán sobre el histórico operativo de la empresa y se evaluarán con las métricas MAE y RMSE, que son estándar en la literatura de pronóstico de series temporales.

**Predicción de fallo de equipamiento.** Se empleará un modelo de clasificación supervisada basado en Random Forest. La selección de esta familia de modelos se fundamenta en evidencia empírica reciente: un estudio comparativo entre Random Forest y LSTM para predecir el estado de redes FTTH reportó que Random Forest alcanzó una precisión del 98.41 %, con un MAE de 0,0173 y un RMSE de 0,1420, superando a LSTM tanto en exactitud como en tiempo de entrenamiento (2,667 segundos frente a 189,98 segundos). Para el contexto de la DAG5, esta ventaja computacional es relevante porque el modelo deberá reentrenarse con frecuencia sobre datos operativos cambiantes [12].

Las variables de entrada previstas para este modelo son: historial de fallos del equipo (frecuencia y tipo), tiempo transcurrido desde el último mantenimiento, tipo de equipo (radiobase, nodo de transmisión, central), provincia donde está desplegado, y mes del año. La variable de salida es una etiqueta ternaria: Normal, Advertencia, Crítico.

**Predicción de demanda de materiales.** Se empleará un modelo ARIMA para pronosticar la demanda trimestral de materiales críticos (repuestos de telefonía y transmisión). La justificación proviene de un trabajo aplicado en una empresa proveedora de Internet, donde ARIMA presentó un menor error porcentual absoluto medio en comparación con la media móvil simple para la demanda de routers, demostrando su utilidad para optimizar el planeamiento de compras y la gestión de inventario en el sector de telecomunicaciones [13].

Las variables de entrada son la serie histórica de consumo trimestral por tipo de material, complementada con variables exógenas: número de quejas en la provincia durante el trimestre anterior y estacionalidad del tráfico. La salida es el pronóstico de demanda para el trimestre siguiente, con un intervalo de confianza que el dashboard mostrará como banda de incertidumbre.

Ambos modelos se implementarán en el Prediction Service (Python + FastAPI + scikit-learn) y se expondrán mediante endpoints REST que el API Gateway consumirá para alimentar los dashboards. La validación experimental de su desempeño se documentará en el Capítulo 4.

## 2.2 Aseguramiento y protección del proyecto

### 2.2.1 Acta de constitución del equipo y acuerdo de trabajo

El proyecto SISGAD5 es desarrollado por un único investigador en el marco de su tesis de maestría, quien asume simultáneamente los roles de Product Owner, Scrum Master y Developer.

**Roles y responsabilidades.** El investigador asume la responsabilidad integral del proyecto: define las prioridades del backlog (Product Owner), facilita la planificación de sprints y elimina impedimentos (Scrum Master), y ejecuta el desarrollo, las pruebas y la documentación (Developer). El tutor académico actúa como revisor externo en los hitos de entrega y valida que los incrementos cumplan con los objetivos declarados en la introducción. La DAG5, como entidad beneficiaria, participa en la validación funcional del sistema en la Fase D, aportando los criterios de aceptación desde la perspectiva del usuario operativo.

**Mecanismo de toma de decisiones.** Las decisiones técnicas (selección de tecnologías, diseño de API, esquema de base de datos) son tomadas por el investigador y documentadas en el repositorio del proyecto mediante archivos de decisión de arquitectura (Architecture Decision Records).

**Definición de Terminado (Definition of Done).** Un incremento se considera terminado cuando: el código pasa las pruebas unitarias y de integración correspondientes; la documentación de API está actualizada; se ha verificado el cumplimiento de los controles de seguridad (JWT, RBAC, CORS); y el incremento ha sido revisado contra los criterios de aceptación definidos en el sprint.

### 2.2.2 Evaluación del aseguramiento de recursos del proyecto

El sistema se despliega sobre una infraestructura de contenedores Docker que puede ejecutarse tanto en un entorno de desarrollo local como en los servidores de ETECSA. La Tabla 2.2 resume los servicios que componen la arquitectura y sus recursos asociados.

**Tabla 2.2 – Servicios del sistema y recursos asociados**

| Servicio | Tecnología | Puerto | Base de datos | Observaciones de recursos |
|---|---|---|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind | 5004 | — | Servido como estático en producción; no requiere BD propia |
| API Gateway | Node.js + Express + http-proxy-middleware | 5000 | — | Punto único de entrada; sin estado persistente |
| Users Service | Node.js + Express + Sequelize | 5001 | bd_users | Autenticación y RBAC |
| MP Service | Node.js + Express + Sequelize + Zod | 5002 | bd_mp | Quejas, asignaciones y trabajos. |
| Materials Service | Go + gorilla/mux + GORM | 5003 | bd_materiales | Gestión de inventario y consumo |
| Prediction Service | Python 3.11+ + FastAPI + scikit-learn | 5005 | bd_predictions | Entrenamiento e inferencia de modelos |
| PostgreSQL | 17+ | 5432 | 4 bases de datos | Una BD por microservicio |
| Redis | 7+ | 6379 | caché | Sesiones y datos temporales |

Cada microservicio es dueño exclusivo de su base de datos y el frontend se comunica únicamente con el API Gateway, nunca directamente con los servicios de backend. Esta separación garantiza que un fallo en un servicio no comprometa los datos de los demás y permite escalar horizontalmente los componentes que lo requieran.

**Requerimientos mínimos de infraestructura.** Para el entorno de desarrollo y pruebas se requiere una máquina con Docker Engine 24+, al menos 8 GB de RAM y 20 GB de espacio en disco. Para el despliegue en producción en ETECSA, los requerimientos se ajustarán a la infraestructura disponible en la DAG5, que se determinará durante la Fase D en coordinación con el personal técnico de la entidad.

**Recursos humanos y de conocimiento.** El proyecto no requiere contratación de personal externo. La capacitación del personal de la DAG5 para la operación del sistema se realizará como parte de la entrega final, mediante sesiones de transferencia técnica y documentación de usuario.

### 2.2.3 Gestión de riesgos de implementación del proyecto

Los riesgos identificados se evalúan según su probabilidad de ocurrencia (1 = raro, 5 = casi seguro) y su impacto en el proyecto (1 = mínimo, 5 = severo). El nivel de riesgo resulta del producto de ambas dimensiones, clasificado como bajo (1–5), moderado (6–10), elevado (11–15) o crítico (16–25). La Tabla 2.3 presenta el registro de riesgos del proyecto.

**Tabla 2.3 – Registro de riesgos del proyecto SISGAD5**

| ID | Riesgo | Prob. | Imp. | Nivel | Estrategia de mitigación | Responsable |
|---|---|---|---|---|---|---|
| R-01 | Calidad insuficiente de los datos históricos para entrenar los modelos predictivos | 4 | 4 | 16 (crítico) | Validación temprana del dataset en Fase A; si la calidad es insuficiente, reducir el alcance a un modelo basado en reglas con umbrales calibrados por el personal de la DAG5 | Investigador |
| R-02 | Retrabajo por diseño incompleto del contrato OpenAPI del Prediction Service | 3 | 2 | 6 (moderado) | Definir el contrato OpenAPI completo antes de implementar el servicio, incluyendo esquemas de request/response y códigos de error; revisión del contrato contra los requisitos del dashboard antes de codificar | Investigador |
| R-03 | Retraso en la disponibilidad del dataset histórico depurado por parte de la DAG5 | 3 | 4 | 12 (elevado) | Acordar con la DAG5 un calendario de entrega del dataset al inicio de la Fase A; prever un conjunto de datos sintético para desarrollo mientras se espera el real | Investigador / DAG5 |
| R-04 | Restricciones de infraestructura de red en ETECSA que impidan el despliegue contenedorizado | 3 | 4 | 12 (elevado) | Coordinar con el personal técnico de la DAG5 los requerimientos de Docker y puertos antes de la Fase D; prever un despliegue alternativo en máquinas virtuales | Investigador / DAG5 |
| R-05 | Pérdida de trazabilidad entre SISGAD5 y SAP MM/PP en la gestión de materiales | 3 | 3 | 9 (moderado) | Diseñar el Materials Service para que registre el consumo por orden de trabajo sin duplicar la lógica de inventario de SAP; validar con el área logística de ETECSA | Investigador |

El riesgo R-01 es el de mayor criticidad porque compromete directamente el componente predictivo, que es uno de los aportes centrales del trabajo. Por ello, la validación temprana del dataset es una actividad prioritaria en la Fase A, antes de invertir esfuerzo en el entrenamiento de modelos. Si los datos resultan insuficientes, el sistema seguirá aportando valor a través de la trazabilidad del ciclo de la queja y la gestión de materiales, pero el alcance predictivo se reducirá a un sistema de alertas basado en umbrales configurables. Los riesgos R-03 y R-04, ambos de nivel elevado, dependen de la coordinación con la DAG5 y con el área técnica de ETECSA; por ello, las primeras reuniones de la Fase A deben dedicarse a acordar el calendario de entrega del dataset y los requerimientos de infraestructura.

Los riesgos se revisan al final de cada sprint y se actualiza su nivel según la evolución del proyecto. Los riesgos que superen el nivel 12 se escalan al tutor para su seguimiento conjunto.

## 2.3 Planificación arquitectónica y de calendario

### 2.3.1 Arquitectura del sistema

El sistema sigue una arquitectura de microservicios con comunicación REST/JSON entre servicios. El API Gateway es el único punto de entrada para el frontend y propaga los claims del JWT a los servicios de backend. Cada servicio es autónomo y posee su propia base de datos PostgreSQL, cumpliendo el principio de que cada microservicio es dueño exclusivo de su BD. La Figura 2.2 presenta los componentes y sus interacciones.

**Figura 2.2. Arquitectura de componentes del sistema SISGAD5.**

```mermaid
flowchart TD
    FE["Frontend React 18"] --> GW["API Gateway Node.js/Express"]
    GW --> US["Сервис пользователей"]
    GW --> MPS["Сервис MP"]
    GW --> MS["Сервис материалов Go"]
    GW --> PS["Сервис прогнозирования Python"]
    US --> UDB[("бд_пользователей")]
    MPS --> MPDB[("бд_mp")]
    MS --> MSDB[("бд_материалов")]
    PS --> PSDB[("бд_прогнозов")]
    PS -.->|"задача обучения: постраничный запрос"| GW
    GW -.-> Redis[("Кэш Redis")]
```

La descomposición en microservicios responde a criterios de autonomía funcional y de evolución independiente. El Users Service gestiona autenticación y RBAC; el MP Service cubre el ciclo de la queja, las asignaciones y los trabajos; el Materials Service administra inventario y consumo; y el Prediction Service expone los modelos predictivos. Esta separación permite que, por ejemplo, el modelo predictivo se reentrene o se sustituya sin afectar el flujo transaccional de la queja.

El Prediction Service obtiene los datos de entrenamiento a través del API Gateway, que actúa como único punto de entrada del sistema. El Gateway expone endpoints de lectura paginada sobre el histórico de quejas, trabajos y consumo de materiales; el job de entrenamiento del Prediction Service itera esas páginas una vez al día, acumula los registros y entrena los modelos. Esta decisión respeta el principio de Database per Service: el Prediction Service nunca accede directamente a `bd_mp` ni a `bd_materiales`, de modo que cualquier cambio en sus esquemas queda absorbido por el contrato de API de los servicios propietarios.

Uno de los flujos principales del sistema: la asignación de una queja y la generación automática del trabajo asociado se ilustra en la Figura 2.3. Cuando el usuario registra una asignación, el MP Service valida que la queja esté en estado Probada o Pendiente, inserta la asignación y sus trabajadores, genera un trabajo en estado ABIERTO, actualiza el estado de la queja a ASIGNADA y registra la acción en la auditoría. Todo ocurre en una única transacción de base de datos, de modo que si falla cualquier paso, no queda un trabajo huérfano ni una queja en estado inconsistente.

**Figura 2.3. Secuencia del flujo de asignación y generación automática de trabajo.**

```mermaid
sequenceDiagram
    participant FE as Frontend
    participant GW as API Gateway
    participant MPS as Сервис MP
    participant MPDB as БД MP

    FE->>GW: POST /api/mp/asignacion {id_queja, fechaAsignacion, trabajadores}
    GW->>MPS: POST /api/mp/asignacion (JWT проверен, разрешение asignaciones.crear)
    MPS->>MPDB: Проверить жалобу (статус Probada/Pendiente, не Asignada)
    MPS->>MPDB: INSERT tb_asignacion + tb_asignacion_trabajadores
    MPS->>MPDB: INSERT tb_trabajo (статус ABIERTO, дата=fechaInicio)
    MPS->>MPDB: INSERT tb_trabajo_trabajadores
    MPS->>MPDB: UPDATE tb_queja SET estado='Asignada'
    MPS->>MPDB: INSERT tb_auditoria (Trabajo и Queja)
    MPS-->>GW: 201 {trabajoId, ...}
    GW-->>FE: 201 {trabajoId, ...}
```

El diagrama de flujo completo de la máquina de estados de la queja, con todas las transiciones y condiciones, se presenta en la Figura A1 del Anexo A.

La seguridad se articula en tres capas: autenticación mediante JWT con validación de arranque (sin fallbacks de secretos), autorización mediante RBAC con permisos granulares por recurso y acción, y CORS con lista blanca de orígenes. El API Gateway valida el token y propaga los claims a los servicios, que a su vez verifican los permisos antes de ejecutar cualquier operación.

### 2.3.2 Plan de implementación

El desarrollo se organiza en cinco fases que agrupan los incrementos funcionales del sistema, desde el núcleo transaccional hasta el componente predictivo y la validación final. La Tabla 2.4 resume el contenido, la duración estimada y las dependencias de cada fase.

**Tabla 2.4 – Fases del plan de implementación**

| Fase | Contenido | Duración estimada | Dependencias | Estado |
|---|---|---|---|---|
| Fase A | Núcleo transaccional: servicios de usuarios (autenticación, RBAC), quejas (máquina de estados), asignaciones y trabajos; API Gateway; frontend base | 8 semanas | — | Completada |
| Fase B | Gestión de materiales: Materials Service (inventario, consumo por orden de trabajo), integración con el flujo de quejas y trabajos | 4 semanas | Fase A | Completada |
| Fase C | Seguridad y consolidación: JWT con validación de arranque, CORS, RBAC granular, migraciones, pruebas unitarias y de integración, patrón saga | 6 semanas | Fases A y B | En progreso |
| Fase D | Componente predictivo: preparación de features, entrenamiento de modelos, API del Prediction Service, MLOps básico, integración con dashboards | 8 semanas | Fase C (datos consolidados) | Pendiente |
| Fase E | Dashboards interactivos, validación funcional del sistema completo y documentación final | 4 semanas | Fases C y D | Pendiente |

La Fase A construyó el núcleo del sistema: autenticación, gestión de quejas con su máquina de estados, asignaciones y generación automática de trabajos. La Fase B añadió la gestión de materiales, que es la que permite cerrar el ciclo queja → trabajo → consumo de materiales. La Fase C consolida la seguridad y la calidad del código, y es la base sobre la que se apoyan las fases posteriores. La Fase D incorpora el componente predictivo, que se alimenta de los datos consolidados en las fases anteriores. La Fase E cierra el proyecto con los dashboards, la validación funcional y la documentación.

Cada fase incluye pruebas funcionales y de integración, con suites automatizadas en los servicios Node.js (Jest/Supertest) y Go (testing nativo). Al final de cada fase se realiza una revisión contra los criterios de aceptación definidos en el sprint correspondiente.

### 2.3.3 Cronograma de desarrollo

El cronograma se estructura en semanas a partir del inicio del proyecto de práctica tecnológica. La Tabla 2.5 presenta los hitos principales y su ubicación temporal.

**Tabla 2.5 – Cronograma de hitos del proyecto**

| Semana | Hito | Fase | Entregable verificable |
|---|---|---|---|
| 1 | Autenticación y RBAC: Users Service con JWT y roles | A | Endpoints de login y gestión de usuarios operativos |
| 2–5 | Gestión de quejas: máquina de estados y CRUD | A | Queja creada, probada, asignada y resuelta en entorno de pruebas |
| 5–6 | Asignaciones y generación automática de trabajos | A | Flujo queja → asignación → trabajo verificado |
| 7–8 | API Gateway y frontend base | A | Frontend consumiendo el Gateway; login y listado de quejas |
| 9–11 | Materials Service: inventario y consumo | B | Materiales registrados y consumidos por orden de trabajo |
| 12 | Integración del consumo de materiales con el cierre de trabajos | B | Ciclo queja → trabajo → materiales cerrado |
| 13–14 | Seguridad: JWT con validación de arranque, CORS, RBAC granular | C | Suite de pruebas de seguridad aprobada |
| 15–16 | Migraciones, rutas y pruebas unitarias | C | Esquema de BD versionado; cobertura ≥ 70 % en servicios críticos |
| 17 | Patrón saga para transacciones distribuidas entre MP y Materials | C | Prueba de fallo controlado con compensación exitosa |
| 18–29 | Validación del dataset y definición de features | D | Informe de calidad del dataset; variables seleccionadas |
| 20–23 | Entrenamiento y validación de los modelos de fallo y de demanda | D | Métricas MAE/RMSE documentadas; modelos serializados |
| 24–26 | API del Prediction Service e integración con el Gateway | D | Endpoints del Prediction Service consumibles desde el Gateway |
| 27–28 | Dashboards interactivos | E | Dashboards operativos con datos reales |
| 29–30 | Validación funcional del sistema completo y documentación final | E | Capítulo 4 del informe; manual de usuario |

El cronograma es una estimación y se revisa al final de cada sprint. Los hitos de las semanas 19–20 son críticos porque de ellos depende la calidad del componente predictivo. Si la validación del dataset revela que la calidad es insuficiente, se activa la estrategia de contingencia del riesgo R-01: reducir el alcance predictivo a un sistema de alertas basado en umbrales configurables, y redistribuir las semanas 21–24 hacia la consolidación de los dashboards y la validación funcional.

---

## Fuentes citadas en esta sección

> Conforme a REGLAS_BASE.md, ninguna cita queda cerrada hasta verificar autor/título/año/URL reales. Estado: BORRADOR.

[1] ETECSA S.A. — información institucional sobre la operadora integral de telecomunicaciones de Cuba. Sitio web oficial: https://www.etecsa.cu [VERIFICAR: página exacta y fecha de acceso]. (reutilizada del Cap. 1)

[6] Lineamientos de la Política Económica y Social y Política Nacional de Desarrollo Científico-Tecnológico e Innovación de Cuba (2021–2030). [VERIFICAR: edición oficial]. (reutilizada del Cap. 1)

[7] Revista Tono (ETECSA). Empleo de SAP en la gestión logística de ETECSA [Текст]. – La Habana : ETECSA. – URL: [URL exacta del artículo en la Revista Tono] (дата обращения: 08.12.2026). [VERIFICAR: localizar el artículo exacto en la Revista Tono que documenta el uso de SAP MM/PP desde 2000].

[8] Panel de control para indicadores logísticos en la División Territorial de ETECSA en Guantánamo [Текст] // Convención Científica de Ingeniería y Arquitectura (CCIA 2024). – 2024. [VERIFICAR: completar autores, título exacto, lugar de publicación y URL o DOI].

[9] IBM. Maximo Application Suite: licensing and predictive maintenance add-on [Текст]. – IBM, 2026. – URL: [URL de la documentación de licenciamiento de Maximo] (дата обращения: 08.12.2026). [VERIFICAR: sustituir por la documentación oficial de IBM sobre Maximo Application Suite y su módulo de analítica predictiva; si no se encuentra, citar el comparativo de mercado disponible].

[10] Juventud Rebelde. Problemas objetivos, de organización e información [Текст]. – 2025. – URL: https://juventudrebelde.cu/index.php/columnas/acuse-recibo/2025-10-17/problemas-objetivos-de-organizacion-e-informacion (дата обращения: 08.12.2026).

[11] Ministerio de Comunicaciones de Cuba (MINCOM). Ficha del Programa Sectorial de Ciencia, Tecnología e Innovación de Transformación Digital (2026–2030) [Текст]. – La Habana : MINCOM, 2026. – URL: https://www.mincom.gob.cu/sites/default/files/convocatorias/documentos/ficha_del_pscti_de_transformacion_digital_mincom_geic_2026-2030_v2.0_1.pdf (дата обращения: 08.12.2026).

[12] Hermansyah, H. Comparative Analysis of Random Forest and Long Short-Term Memory for Predicting Optical Power Degradation in FTTH Networks [Текст] / H. Hermansyah, T. Taufiq, D. Hamdhana, M. Ula, M. Ikhwanus // Jurnal Applied Information Communication (JAIC). – 2026. – Vol. 10, no. 4. – DOI 10.30871/jaic.v10i4.13717.

[13] Ferreira, M. V. dos S. Previsão de demanda de insumos críticos na área de telecomunicações [Текст] / M. V. dos S. Ferreira, T. Magalhães Amaral, A. C. Gonçalves Castro Silva, P. Vieira Souza Santos // Iberoamerican Journal of Industrial Engineering. – 2026. – Vol. 18. – DOI 10.5007/2175-8018.2026.e109487.
