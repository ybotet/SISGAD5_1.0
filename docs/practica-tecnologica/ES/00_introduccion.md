# ВВЕДЕНИЕ (Introducción)

## Planteamiento del problema

Las empresas de telecomunicaciones operan infraestructuras de gran escala cuya disponibilidad continua es un requisito crítico, tanto contractual como social. En el caso de ETECSA S.A., única operadora integral de servicios de telecomunicaciones de Cuba [1], la red abarca decenas de miles de radiobases de telefonía móvil, una red troncal que interconecta las regiones del país y numerosos nodos de acceso a Internet fijo y móvil [2]. El mantenimiento correctivo y preventivo de esta infraestructura se gestiona mediante flujos de trabajo donde convergen solicitudes ciudadanas (quejas), brigadas técnicas especializadas y almacenes provinciales de materiales y repuestos.

El análisis del proceso actual permite identificar tres problemas entrelazados:

1. **Fragmentación de la información operativa.** Los datos de quejas, asignaciones de personal y consumo de materiales residen en sistemas o soportes heterogéneos (planillas, registros locales, correo electrónico), lo que impide una visión unificada del estado operativo y retrasa la toma de decisiones del personal directivo [3].
2. **Reactividad frente a proactividad.** Las decisiones sobre reposición de inventario y priorización de fallas se toman cuando el fallo ya ocurrió o el material ya se agotó. La experiencia internacional demuestra que este patrón incrementa el tiempo medio de reparación (MTTR) y los costos logísticos de forma significativa [4].
3. **Ausencia de analítica predictiva aplicada al contexto local.** Existen soluciones comerciales de gestión de servicio (ITSM) con módulos de predicción, pero no consideran variables propias del contexto cubano —disponibilidad energética, restricciones de importación de repuestos, estacionalidad del tráfico—, por lo que su transferencia directa resulta inviable [5].

La conjunción de estos factores genera cuellos de botella en el ciclo *queja → diagnóstico → asignación → ejecución del trabajo → resolución*, donde cada transición de estado mal controlada multiplica los tiempos muertos de las brigadas y degrada los indicadores de calidad de servicio exigidos por el regulador nacional (MINCOM) [6].

## Relevancia (actualidad)

La pertinencia del proyecto se sustenta en tres planos:

**Plano tecnológico.** La adopción de arquitecturas de microservicios para sistemas empresariales de telecomunicaciones muestra crecimiento sostenido; los estudios de mercado sitúan el segmento de software OSS/BSS en tasas de crecimiento anual compuestas de dos dígitos hasta 2028 [7]. Paradigmas como *event-driven architecture* y el despliegue contenedorizado (Docker/Kubernetes) han reducido la complejidad operativa de estos enfoques, haciéndolos accesibles incluso para equipos de desarrollo reducidos [8]. Simultáneamente, la convergencia AIOps —aplicación de aprendizaje automático a operaciones de TI— se posiciona como estándar emergente para la predicción de fallos en redes [9].

**Plano nacional.** Los Lineamientos de la Política Económica y Social del Partido y la Revolución reconocen la informatización de la sociedad como eje estratégico, y la Política Nacional de Desarrollo Científico-Tecnológico e Innovación (2021–2030) prioriza la sustitución de soluciones importadas por desarrollos nacionales con base en analítica de datos [10]. ETECSA, como empresa rectora del sector, ha declarado entre sus objetivos estratégicos la transformación digital de sus procesos internos de mantenimiento y logística [2]. Un sistema desarrollado íntegramente con tecnologías de código abierto y adaptado a las condiciones operativas cubanas responde directamente a esa línea estratégica.

**Plano académico.** El trabajo sintetiza dos campos maduros por separado —ingeniería de software distribuida y minería de datos aplicada a series temporales de fallas— en una solución integrada validada sobre datos reales de una empresa en operación, lo cual aporta evidencia empírica poco frecuente en la literatura regional [5].

## Objetivo y tareas

**Objetivo general:** desarrollar un sistema de soporte a la toma de decisiones basado en arquitectura de microservicios, con dashboards interactivos y analítica predictiva, para la prevención de fallos y la planificación de existencias en una empresa de telecomunicaciones, aplicándolo al caso de ETECSA S.A.

Para el cumplimiento del objetivo general se plantearon las siguientes **tareas**:

1. Realizar el análisis comparativo de soluciones existentes de gestión de servicio y mantenimiento (CMMS/ITSM) y fundamentar la necesidad de un desarrollo propio adaptado al contexto cubano.
2. Efectuar el análisis de la esfera temática: modelar los procesos de negocio de quejas, asignación de brigadas y gestión de materiales, incluyendo la máquina de estados de la queja y los modelos matemáticos de los procesos de falla y de demanda de inventario.
3. Definir y documentar la arquitectura del sistema: descomposición en microservicios, contratos de API, modelo de datos, matriz RBAC y mecanismos de seguridad de la información.
4. Desarrollar el núcleo funcional del sistema (gateway de API, servicios de usuarios, quejas, materiales y trabajos de mantenimiento) con despliegue contenedorizado y monitoreo integrado.
5. Diseñar, entrenar y validar los modelos predictivos de probabilidad de fallo de equipamiento y de demanda de materiales, seleccionando las métricas de evaluación apropiadas.
6. Implementar los dashboards interactivos de soporte a la decisión y realizar las pruebas funcionales y experimentales del sistema, evaluando su significación práctica.

## Objeto y campo de investigación

- **Objeto de investigación:** los procesos de gestión del mantenimiento correctivo y la logística de materiales en empresas de telecomunicaciones.
- **Campo de investigación:** el soporte informático a la toma de decisiones en dichos procesos mediante arquitecturas de microservicios y técnicas de analítica predictiva.

## Métodos de investigación

Durante el trabajo fueron empleados: métodos de análisis y síntesis para el estudio de la esfera temática; modelado de procesos (BPMN, máquinas de estados finitos); métodos de la ingeniería de software ágil (Scrum, diseño dirigido por contratos); métodos de probabilidad y estadística para los modelos de falla y de demanda; métodos de aprendizaje automático (regresión, árboles de decisión boosteados y validación cruzada temporal) para el componente predictivo; y métodos de visualización de datos para los paneles interactivos.

## Hipótesis científica

Se supone que la integración, en una única plataforma de microservicios, del flujo transaccional queja–trabajo–materiales con modelos predictivos entrenados sobre el histórico operativo de la empresa permitirá reducir el tiempo medio de respuesta ante fallos y optimizar los niveles de stock de repuestos críticos, en comparación con el esquema actual de gestión reactiva, siempre que la frecuencia de reentrenamiento de los modelos se ajuste a la estacionalidad observada de las fallas.

## Significación práctica

Los resultados del trabajo se materializan en un sistema de información funcional desplegable en la infraestructura de ETECSA, cuyo valor práctico radica en: (a) la trazabilidad completa del ciclo de vida de la queja; (b) la asignación automática de trabajos al vincular brigadas, eliminando pasos manuales del flujo actual; (c) alertas anticipadas de posible fallo de equipamiento; y (d) recomendaciones de reposición de inventario basadas en pronósticos de demanda. El documento constituye además la base documental de la tesis de maestría asociada.

## Estructura del trabajo

El informe de prácticas está compuesto de: introducción, cuatro capítulos, conclusiones, lista de fuentes utilizadas y apéndices. En el capítulo 1 se analiza el estado del arte de las soluciones existentes; el capítulo 2 desarrolla la concepción del proyecto (análisis de la esfera temática, aseguramiento y protección, planificación arquitectónica y de calendario); el capítulo 3 describe el desarrollo con metodologías ágiles (algoritmos y artefactos de software); el capítulo 4 recoge la validación experimental del modelo predictivo. En las conclusiones se resumen los resultados y perspectivas. Los apéndices contienen fragmentos de la base de código y documentos complementarios.

---

## Fuentes referenciadas en esta sección (borrador — pendientes de verificación definitiva)

> ⚠️ Conforme a REGLAS_BASE.md, ninguna referencia se considera cerrada hasta su verificación. Se marca `[VERIFICAR]` lo que requiere comprobación en web/eLibrary o aporte de dato interno de ETECSA.

[1] Empresa de Telecomunicaciones de Cuba S.A. (ETECSA). *Perfil corporativo / Quiénes somos*. Sitio oficial: www.etecsa.cu. [VERIFICAR URL exacta y fecha de consulta]
[2] ETECSA S.A. *Memoria de gestión / Resultados económicos y operativos* (edición más reciente disponible). La Habana: ETECSA. [VERIFICAR año, título exacto y enlace]
[3] Artículo indexado (≤4 años) sobre gestión de mantenimiento y fragmentación de datos en operadores de telecomunicaciones. [PENDIENTE: búsqueda en eLibrary.ru / revistas regionales]
[4] Estudio/benchmarking sobre impacto de sistemas CMMS/ITSM en MTTR y costos logísticos. [PENDIENTE de verificación]
[5] Publicación académica (≤4 años) sobre analítica predictiva aplicada a redes de telecomunicación en Latinoamérica/Caribe. [PENDIENTE]
[6] Ministerio de Comunicaciones de la República de Cuba (MINCOM). *Resoluciones sobre indicadores de calidad del servicio de telecomunicaciones.* [VERIFICAR resolución y año vigentes]
[7] Informe de mercado global de software OSS/BSS (edición 2024–2025). [PENDIENTE de verificación]
[8] Referencia reciente (≤4 años) sobre arquitecturas orientadas a eventos y despliegue con contenedores. [PENDIENTE]
[9] Reporte o artículo indexado sobre AIOps y reducción de incidentes mediante aprendizaje automático. [PENDIENTE]
[10] *Lineamientos de la Política Económica y Social del Partido y la Revolución* y *Política Nacional de Desarrollo Científico-Tecnológico e Innovación 2021–2030*. Gaceta Oficial de la República de Cuba. [VERIFICAR edición/gaceta y año]
