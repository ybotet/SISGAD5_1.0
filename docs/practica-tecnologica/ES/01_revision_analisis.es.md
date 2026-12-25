# 1. REVISIÓN Y ANÁLISIS DE SOLUCIONES EXISTENTES

## 1.1 Soluciones existentes de gestión de servicio y mantenimiento (CMMS/ITSM)

La gestión del mantenimiento y del servicio técnico en empresas de telecomunicaciones se apoya tradicionalmente en dos familias de herramientas: los sistemas de gestión del mantenimiento computarizado (CMMS, *Computerized Maintenance Management System*) y los sistemas de gestión de servicios de TI (ITSM, *IT Service Management*). Ambas familias ofrecen funcionalidades de registro de incidencias, asignación de órdenes de trabajo, gestión de inventario y generación de informes, pero difieren en su origen y enfoque.

Los sistemas CMMS (p. ej., Maximo/IBM, SAP PM, Fiix, UpKeep) se centran en el activo físico y el mantenimiento preventivo/correctivo. Los ITSM (p. ej., ServiceNow, BMC Remedy, Jira Service Management) se centran en el servicio al usuario final y en la gestión de incidentes/problemas/cambios (ITIL). Las soluciones OSS/BSS (*Operations/Business Support Systems*) son el caso específico del sector telecomunicaciones y combinan ambos enfoques.

La empresa emplea SAP desde el año 2000 para la gestión logística, utilizando los módulos MM (Gestión de Materiales) y PP (Planificación de la Producción) [7]. SAP constituye la base instalada para la planificación de recursos y la cadena de suministro a nivel empresarial, pero no cubre el ciclo operativo de la queja técnica en la Dirección de Atención al Gobierno 5 (DAG5), además, no modela la máquina de estados de la queja, no integra la asignación de brigadas con trazabilidad de materiales por orden de trabajo y su módulo de analítica predictiva requiere licencias adicionales. Por tanto, el sistema propuesto no sustituye a SAP, sino que cubre el vacío operativo entre la gestión logística empresarial y la ejecución del mantenimiento en terreno.

Otro antecedente relevante en el ámbito nacional es el panel de control para indicadores logísticos desarrollado para la División Territorial de ETECSA en Guantánamo, presentado en la Convención Científica de Ingeniería y Arquitectura (CCIA 2024) [8]. Ese panel visualiza indicadores de inventario (valor, rotación, movimiento y cuentas) y se encuentra desplegado en un servidor de la División Territorial. Sin embargo, no integra el ciclo operativo de la queja ni incorpora modelos predictivos.

Entre las soluciones OSS/BSS de referencia del sector se encuentran, las mostradas en la tabla 1.1:

| Solución | Tipo | Fortalezas | Limitaciones para el contexto cubano |
|---|---|---|---|
| ServiceNow (ITSM) | SaaS comercial | Flujo de trabajo maduro, RBAC robusto, informes | Dependencia de nube externa; licenciamiento en divisas; variables locales (energía, importación) no modeladas |
| IBM Maximo (CMMS) | Comercial on-premise/SaaS | Gestión de activos y mantenimiento preventivo | Costo elevado; integración compleja; analítica predictiva como módulo adicional pago [9] |
| SAP PM / S/4HANA | ERP integrado | Integración financiera y logística; base instalada en ETECSA [8] | Implantación pesada; curva de aprendizaje; dependencia de consultoría externa; no modela el ciclo operativo de la queja en la DAG5 |
| Jira Service Management | SaaS | Ligero, ágil | Orientado a TI interno; requiere personalización para mantenimiento de infraestructura física |
| Soluciones OSS abiertas (Netbox, Zabbix + ITSM open source) | Open source | Costo cero de licencia; personalizable | Integración manual; sin analítica predictiva; mantenimiento por la propia empresa |

## 1.2 Análisis comparativo

Para el objetivo del proyecto se evaluaron las soluciones estudiadas a partir de los siguientes criterios.

1. **Costo de licenciamiento y dependencia de divisas.** Las soluciones comerciales requieren pago recurrente en moneda extranjera, lo cual es inviable para una empresa cubana sometida a restricciones de importación y de acceso a servicios en la nube.

2. **Adaptabilidad al contexto operativo.** Las variables propias del entorno cubano (disponibilidad energética, estacionalidad del tráfico, restricciones de importación de repuestos, brigadas con asignación territorial) no están modeladas en soluciones genéricas.

3. **Trazabilidad del ciclo de vida de la queja.** Muchas soluciones registran incidentes pero no modelan la máquina de estados completa de la queja: prueba → asignación → trabajo → resolución con trazabilidad financiera (precio congelado en el momento de la operación).

4. **Analítica predictiva integrada.** La predicción de fallos y de demanda de inventario suele ofrecerse como módulo adicional o como integración externa, no como parte del flujo transaccional.

5. **Soberanía tecnológica.** El uso de tecnologías de código abierto permite auditoría, modificación y despliegue en infraestructura propia.

A partir de estos criterios se identifican las limitaciones específicas que ninguna solución comercial resuelve para la DAG5:

- **Modelos de datos genéricos:** no contemplan la jerarquía territorial de ETECSA (provincias, municipios, brigadas, almacenes) ni el catálogo de materiales propio del sector telecomunicaciones.

- **Ausencia de RBAC alineado a roles operativos reales:** los roles genéricos (admin/usuario) no cubren perfiles como probador, supervisor, directivo o analista de materiales que existen en la DAG5.

- **Analítica no adaptada:** los modelos predictivos comerciales se entrenan sobre datos de otras geografías y no incorporan variables locales (disponibilidad energética, estacionalidad del tráfico, restricciones de importación).

- **Articulación con el ERP existente.** Ninguna solución comercial ofrece un mecanismo nativo de integración con SAP MM/PP que preserve la trazabilidad de materiales por orden de trabajo sin duplicar la gestión logística.

## 1.3 Justificación del desarrollo propio

Se justifica el desarrollo de un sistema propio basado en microservicios por las siguientes razones:

1. **Soberanía tecnológica y económica:** uso exclusivo de tecnologías de código abierto (Node.js, Go, Python, React, PostgreSQL, Redis, Docker) sin licencias en divisas.

2. **Adaptación al dominio:** el modelo de datos y la máquina de estados de la queja se diseñan a partir del proceso real de la DAG5 de ETECSA, incluyendo la generación automática de trabajos al asignar una queja.

3. **Analítica predictiva integrada:** los modelos de probabilidad de fallo y de demanda de inventario se entrenan sobre el histórico operativo real de la empresa y se integran en el mismo flujo transaccional.

4. **Escalabilidad incremental:** la descomposición en microservicios (gateway, usuarios, quejas/materiales de mantenimiento, materiales, predicción) permite evolucionar cada componente de forma independiente.

5. **Alineación con la política nacional:** Responde a los Lineamientos de la Política Económica y Social y a la Política Nacional de Desarrollo Científico-Tecnológico e Innovación [6].

---

## Fuentes citadas en esta sección (borrador — pendientes de verificación)

> Conforme a REGLAS_BASE.md, ninguna cita queda cerrada hasta verificar autor/título/año/URL reales. Estado: BORRADOR.

[6] Lineamientos de la Política Económica y Social y Política Nacional de Desarrollo Científico-Tecnológico e Innovación de Cuba (2021–2030). [VERIFICAR: edición oficial].

[7] Empresa de Telecomunicaciones de Cuba S.A. (ETECSA). Uso de SAP para la gestión logística (módulos MM y PP) desde el año 2000 [Текст]. – La Habana : ETECSA, [s.a.]. – [VERIFICAR: documento interno / memoria corporativa que confirme el año de implementación y los módulos utilizados].

[8] Panel de control para indicadores logísticos de la División Territorial de ETECSA en Guantánamo [Текст] // Convención Científica de Ingeniería y Arquitectura (CCIA 2024). – [VERIFICAR: autor, título exacto del artículo, sede, editorial/URL].

[9] IBM. Maximo Application Suite — analítica predictiva como módulo adicional [Текст]. – Armonk, NY : IBM, [s.a.]. – URL: https://www.ibm.com (дата обращения: 08.12.2026). [VERIFICAR: página específica del módulo predictivo].