# 1. REVISIÓN Y ANÁLISIS DE SOLUCIONES EXISTENTES

## 1.1 Soluciones existentes de gestión de servicio y mantenimiento (CMMS/ITSM)

La gestión del mantenimiento y del servicio técnico en empresas de telecomunicaciones se apoya tradicionalmente en dos familias de herramientas: los sistemas de gestión del mantenimiento computarizado (CMMS, *Computerized Maintenance Management System*) y los sistemas de gestión de servicios de TI (ITSM, *IT Service Management*). Ambas familias ofrecen funcionalidades de registro de incidencias, asignación de órdenes de trabajo, gestión de inventario y generación de informes, pero difieren en su origen y enfoque.

Los sistemas CMMS (p. ej., Maximo/IBM, SAP PM, Fiix, UpKeep) se centran en el activo físico y el mantenimiento preventivo/correctivo. Los ITSM (p. ej., ServiceNow, BMC Remedy, Jira Service Management) se centran en el servicio al usuario final y en la gestión de incidentes/problemas/cambios (ITIL). Las soluciones OSS/BSS (*Operations/Business Support Systems*) son el caso específico del sector telecomunicaciones y combinan ambos enfoques [4].

Entre las soluciones OSS/BSS de referencia del sector se encuentran:

| Solución | Tipo | Fortalezas | Limitaciones para el contexto cubano |
|---|---|---|---|
| ServiceNow (ITSM) | SaaS comercial | Flujo de trabajo maduro, RBAC robusto, reportes | Dependencia de nube externa; licenciamiento en divisas; sin adaptación a variables locales (energía, importación) |
| IBM Maximo (CMMS) | Comercial on-premise/SaaS | Gestión de activos y mantenimiento preventivo | Costo elevado; integración compleja; analítica predictiva como módulo adicional pago |
| SAP PM / S/4HANA | ERP integrado | Integración financiera y logística | Implantación pesada; curva de aprendizaje; dependencia de consultoría externa |
| Jira Service Management | SaaS | Ligero, ágil | Orientado a TI interno, no a mantenimiento de infraestructura física |
| Soluciones OSS abiertas (Netbox, Zabbix + ITSM open source) | Open source | Costo cero de licencia; personalizable | Integración manual; sin analítica predictiva; mantenimiento por la propia empresa |

## 1.2 Análisis comparativo

La comparación se realizó sobre cinco criterios relevantes para el objetivo del proyecto:

1. **Costo de licenciamiento y dependencia de divisas.** Las soluciones comerciales requieren pago recurrente en moneda extranjera, lo cual es inviable para una empresa cubana sometida a restricciones de importación y de acceso a servicios en la nube [3].
2. **Adaptabilidad al contexto operativo.** Las variables propias del entorno cubano (disponibilidad energética, estacionalidad del tráfico, restricciones de importación de repuestos, brigadas con asignación territorial) no están modeladas en soluciones genéricas [3].
3. **Trazabilidad del ciclo de vida de la queja.** Muchas soluciones registran incidentes pero no modelan la máquina de estados completa *queja → asignación → trabajo → resolución* con trazabilidad financiera (precio congelado en el momento de la operación).
4. **Analítica predictiva integrada.** La predicción de fallos y de demanda de inventario suele ofrecerse como módulo adicional o como integración externa, no como parte del flujo transaccional [5].
5. **Soberanía tecnológica.** El uso de tecnologías de código abierto permite auditoría, modificación y despliegue en infraestructura propia, alineado con la Política Nacional de Desarrollo Científico-Tecnológico e Innovación de Cuba [6].

La figura siguiente resume la matriz de decisión:

```mermaid
flowchart TD
    A[Necesidad: sistema de soporte a la decisión para ETECSA] --> B{¿Solución comercial viable?}
    B -- No: costo en divisas, nube externa, sin adaptación local --> C[Desarrollo propio]
    B -- Sí --> D[ServiceNow / Maximo / SAP]
    C --> E[Arquitectura de microservicios open source]
    E --> F[Gateway + Users + MP + Materials + Prediction]
    F --> G[Dashboards interactivos + analítica predictiva]
```

*Figura 1.1. Matriz de decisión: solución comercial vs. desarrollo propio.*

## 1.3 Limitaciones para el contexto cubano

A partir del análisis comparativo se identifican las limitaciones que justifican el desarrollo propio:

- **Dependencia de infraestructura externa:** los SaaS requieren conectividad estable a Internet y servidores en la nube, lo que choca con las restricciones de la infraestructura de red cubana y con los requisitos de soberanía de los datos de una empresa estratégica.
- **Modelos de datos genéricos:** no contemplan la jerarquía territorial de ETECSA (provincias, municipios, brigadas, almacenes) ni el catálogo de materiales propio del sector telecomunicaciones.
- **Ausencia de RBAC alineado a roles operativos reales:** los roles genéricos (admin/usuario) no cubren perfiles como *probador*, *jefe de brigada*, *almacenero* o *analista de materiales* que existen en la DAG5.
- **Analítica no adaptada:** los modelos predictivos comerciales se entrenan sobre datos de otras geografías y no incorporan variables locales (disponibilidad energética, estacionalidad del tráfico, restricciones de importación) [3, 5].
- **Costo total de propiedad:** licencias, soporte y actualizaciones representan una carga recurrente en divisas incompatible con el presupuesto de una empresa estatal cubana.

## 1.4 Justificación del desarrollo propio

Se justifica el desarrollo de un sistema propio basado en microservicios por las siguientes razones:

1. **Soberanía tecnológica y económica:** uso exclusivo de tecnologías de código abierto (Node.js, Go, Python, React, PostgreSQL, Redis, Docker) sin licencias en divisas.
2. **Adaptación al dominio:** el modelo de datos y la máquina de estados de la queja se diseñan a partir del proceso real de la DAG5 de ETECSA, incluyendo la generación automática de trabajos al asignar una queja y la trazabilidad financiera (precio congelado en el momento de la operación).
3. **Analítica predictiva integrada:** los modelos de probabilidad de fallo y de demanda de inventario se entrenan sobre el histórico operativo real de la empresa y se integran en el mismo flujo transaccional.
4. **Escalabilidad incremental:** la descomposición en microservicios (gateway, usuarios, quejas/materiales de mantenimiento, materiales, predicción) permite evolucionar cada componente de forma independiente.
5. **Alineación con la política nacional:** responde a los Lineamientos de la Política Económica y Social y a la Política Nacional de Desarrollo Científico-Tecnológico e Innovación [6].

## Fuentes citadas en esta sección (borrador — pendientes de verificación)

> Conforme a REGLAS_BASE.md, ninguna cita queda cerrada hasta verificar autor/título/año/URL reales. Estado: BORRADOR.

[3] Nurcahyanto et al. — IEEE Access 2025 (limitaciones de transferencia de soluciones ITSM a contextos con restricciones de infraestructura). [VERIFICAR].
[4] TBRC — OSS/BSS Market Report 2026 (segmento OSS/BSS y tasas de crecimiento). [VERIFICAR].
[5] Gui et al. — FITEE 2025 (AIOps como estándar emergente para predicción de fallos). [VERIFICAR].
[6] Lineamientos de la Política Económica y Social y Política Nacional de Desarrollo Científico-Tecnológico e Innovación de Cuba (2021–2030). [VERIFICAR: edición oficial].