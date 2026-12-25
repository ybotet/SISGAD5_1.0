# ВВЕДЕНИЕ (Introducción)

## Planteamiento del problema

Las empresas de telecomunicaciones operan infraestructuras de gran escala cuya disponibilidad continua es un requisito crítico, tanto contractual como social. En el caso de ETECSA S.A., única operadora integral de servicios de telecomunicaciones de Cuba [1], la red abarca decenas de miles de radiobases de telefonía móvil, una red troncal que interconecta las regiones del país y numerosos nodos de acceso a Internet fijo y móvil. El mantenimiento correctivo y preventivo de esta infraestructura se gestiona mediante flujos de trabajo donde convergen solicitudes ciudadanas (quejas), brigadas técnicas especializadas y almacenes provinciales de materiales y repuestos.

En la estructura de la empresa, dentro de la división La Habana, se encuentra la Dirección de Atención al Gobierno 5 (DAG5), la cual tiene como misión fundamental, la implementación y mantenimiento de forma oportuna y segura de los Servicios Especiales de Gobierno, en función de la Defensa tanto en tiempo de paz, como en Situaciones Excepcionales; de ahí el importante papel que desempeña esta Dirección desde el punto de vista estratégico para la Empresa y el país.

Entre los servicios que gestiona se encuentran:

- Servicios de Telefonía Básica
- Servicios de Telefonía Móvil
- Servicios de Transmisión de Datos
- Venta de mercancías de Telefonía Básica
- Venta de mercancías de Telefonía Móvil
- Venta de mercancías de Transmisión de Datos

Además se debe llevar el control de los materiales a utilizar en cada actividad, así como una correcta demanda de los mismos; y se debe llevar el control de la asignación de labores a los trabajadores que se desempeñan en la entidad.

El análisis del proceso actual permite identificar tres problemas entrelazados:

1. **Fragmentación de la información operativa.** Los datos de quejas, asignaciones de personal y consumo de materiales residen en sistemas o soportes heterogéneos (planillas, registros locales, correo electrónico), lo que impide una visión unificada del estado operativo y retrasa la toma de decisiones del personal directivo.

2. **Reactividad frente a proactividad.** Las decisiones sobre reposición de inventario y priorización de fallas se toman cuando el fallo ya ocurrió o el material ya se agotó. La experiencia internacional demuestra que este patrón incrementa el tiempo medio de reparación (MTTR) y los costos logísticos de forma significativa [2].

3. **Ausencia de analítica predictiva aplicada al contexto local.** Existen soluciones comerciales de gestión de servicio (ITSM) con módulos de predicción, pero no consideran variables propias del contexto cubano —disponibilidad energética, restricciones de importación de repuestos, estacionalidad del tráfico—, por lo que su transferencia directa resulta inviable [3].

La conjunción de estos factores genera cuellos de botella en el ciclo *queja → diagnóstico → asignación → ejecución del trabajo → resolución*, donde cada transición de estado mal controlada multiplica los tiempos muertos de las brigadas y degrada los indicadores de calidad de servicio exigidos por el regulador nacional.

## Relevancia (actualidad)

La pertinencia del proyecto se sustenta en tres planos:

**Plano tecnológico.** La adopción de arquitecturas de microservicios para sistemas empresariales de telecomunicaciones muestra crecimiento sostenido; los estudios de mercado sitúan el segmento de software OSS/BSS en tasas de crecimiento anual compuestas de dos dígitos hasta 2028 [4]. Paradigmas como *event-driven architecture* y el despliegue contenedorizado (Docker/Kubernetes) han reducido la complejidad operativa de estos enfoques, haciéndolos accesibles incluso para equipos de desarrollo reducidos. Simultáneamente, la convergencia AIOps —aplicación de aprendizaje automático a operaciones de TI— se posiciona como estándar emergente para la predicción de fallos en redes [5].

**Plano nacional.** Los Lineamientos de la Política Económica y Social del Partido y la Revolución reconocen la informatización de la sociedad como eje estratégico, y la Política Nacional de Desarrollo Científico-Tecnológico e Innovación (2021–2030) prioriza la sustitución de soluciones importadas por desarrollos nacionales con base en analítica de datos [6]. ETECSA, como empresa rectora del sector, ha declarado entre sus objetivos estratégicos la transformación digital de sus procesos internos de mantenimiento y logística. Un sistema desarrollado íntegramente con tecnologías de código abierto y adaptado a las condiciones operativas cubanas responde directamente a esa línea estratégica.

**Plano académico.** El trabajo sintetiza dos campos maduros por separado —ingeniería de software distribuida y minería de datos aplicada a series temporales de fallas— en una solución integrada validada sobre datos reales de una empresa en operación, lo cual aporta evidencia empírica poco frecuente en la literatura regional.

## Objetivo y tareas

**Objetivo general:** desarrollar un sistema de soporte a la toma de decisiones basado en arquitectura de microservicios, con dashboards interactivos y analítica predictiva, para la prevención de fallos y el control de los materiales en una empresa de telecomunicaciones, aplicándolo al caso de ETECSA S.A.

Para el cumplimiento del objetivo general se plantearon las siguientes tareas:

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

Los resultados del trabajo se materializan en un sistema de información funcional desplegable en la infraestructura de ETECSA, cuyo valor práctico radica en: (a) la trazabilidad completa del ciclo de vida de la queja; (b) la asignación automática de trabajos al vincular brigadas, eliminando pasos manuales del flujo actual; (c) alertas anticipadas de posible fallo de equipamiento; y (d) recomendaciones de reposición de inventario basadas en pronósticos de demanda. El documento constituye además la base documental de la tesis de maestría.

## Estructura del trabajo

El informe de prácticas está compuesto de: introducción, cuatro capítulos, conclusiones, lista de fuentes utilizadas y apéndices. En el capítulo 1 se analiza el estado del arte de las soluciones existentes; el capítulo 2 desarrolla la concepción del proyecto (análisis de la esfera temática, aseguramiento y protección, planificación arquitectónica y de calendario); el capítulo 3 describe el desarrollo con metodologías ágiles (algoritmos y artefactos de software); el capítulo 4 recoge la validación experimental del modelo predictivo. En las conclusiones se resumen los resultados y perspectivas. Los apéndices contienen fragmentos de la base de código y documentos complementarios.

---

## Fuentes citadas en esta sección (borrador — pendientes de verificación)

> ⚠️ Conforme a REGLAS_BASE.md, ninguna cita queda cerrada hasta verificar autor/título/año/URL reales. Estado: BORRADOR APROBADO EN CONTENIDO; referencias en curso de verificación.

[1] ETECSA S.A. — información institucional sobre la operadora integral de telecomunicaciones de Cuba. Sitio web oficial: https://www.etecsa.cu [VERIFICAR: página exacta y fecha de acceso].

[2] Fuente sobre impacto de la gestión reactiva en MTTR y costos logísticos en telecomunicaciones (candidato: artículo indexado 2022–2025 sobre predictive maintenance / AIOps en redes de telecomunicaciones). [VERIFICAR en IEEE/Scopus/eLibrary].

[3] Fuente sobre limitaciones de transferencia de soluciones ITSM comerciales a contextos con restricciones de infraestructura (candidato: literatura sobre ITSM/OSS-BSS en países en desarrollo, 2021–2025). [VERIFICAR].

[4] Estudio de mercado del segmento OSS/BSS con CAGR hasta 2028 (candidatos: informes de analistas 2023–2025). [VERIFICAR fuente exacta].

[5] Fuente sobre AIOps como estándar emergente para predicción de fallos (candidato: Gartner/IEEE 2022–2025). [VERIFICAR].

[6] Lineamientos de la Política Económica y Social del Partido y la Revolución (VIII Congreso, 2021) y Política Nacional de Desarrollo Científico-Tecnológico e Innovación 2021–2030 (Cuba). [VERIFICAR: edición oficial publicada (Editora Política / Gaceta Oficial) y números de lineamientos].
