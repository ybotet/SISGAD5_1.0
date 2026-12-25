# REGLAS BASE — Práctica Tecnológica (Documento final)

> Archivo de reglas vinculante. Toda sección redactada debe cumplir estas reglas.
> Tema (RU): РАЗРАБОТКА МИКРОСЕРВИСНОЙ СИСТЕМЫ ПОДДЕРЖКИ ПРИНЯТИЯ РЕШЕНИЙ С ИНТЕРАКТИВНЫМИ ДАШБОРДАМИ ДЛЯ ПРЕДУПРЕЖДЕНИЯ ОТКАЗОВ И ПЛАНИРОВАНИЯ ЗАПАСОВ ТЕЛЕКОММУНИКАЦИОННОГО ПРЕДПРИЯТИЯ НА ОСНОВЕ ПРОГНОЗНОЙ АНАЛИТИКИ
> Tema (ES): DESARROLLO DE UN SISTEMA DE MICROSERVICIOS DE APOYO A LA TOMA DE DECISIONES CON DASHBOARDS INTERACTIVOS PARA LA PREVENCIÓN DE FALLOS Y LA PLANIFICACIÓN DE RESERVAS DE UNA EMPRESA DE TELECOMUNICACIONES BASADO EN ANALÍTICA PREDICTIVA
> Empresa base: ETECSA (Cuba). Sistema: SISGAD5.

## 1. Proceso de trabajo (flujo obligatorio)
1. Se redacta **una sección por vez**, siempre **primero en español**.
2. Cada sección se guarda en `docs/practica-tecnologica/secciones/XX_nombre.es.md`.
3. Los gráficos/diagramas se generan en **Mermaid** (código incluido en el .md + descripción para renderizar en Word).
4. El usuario lleva la sección a Word, la revisa y propone cambios.
5. **Una sección NO se cierra hasta el visto bueno explícito del usuario.**
6. Solo cuando TODAS las secciones estén aprobadas en español → traducción al ruso usando `docs/Diccionario.md` (mantener terminología técnica definida allí).
7. La plantilla/portada oficial (`Шаблон Листы практик_Магистры.docx`) se gestiona aparte, al final. Datos del estudiante: Yaisel Botet Cesar (los del tutor ruso se confirman después).

## 2. Formato (ГОСТ 7.32-2017 + normas RRTU MIREA)
- A4 vertical; márgenes: izq. 30 mm, der. 15 mm, sup./inf. 20 mm.
- Times New Roman 14 pt, interlineado 1,5, justificado, sangría 1,25 cm, negro.
- Numeración de páginas: arábigos, continua, centrada al pie; portada cuenta pero no se numera.
- Capítulos: MAYÚSCULAS, negrita, centrados, cada uno en página nueva; sin punto al final del título.
- Figuras: referencia obligatoria en el texto («Рисунок X.Y» / «Figura X.Y»); leyenda debajo, centrada, cursiva, sin punto final; ninguna figura puede abrir o cerrar una sección.
- Tablas: título encima, cursiva; contenido 12 pt, interlineado 1,0; tablas largas con «Продолжение Таблицы…».
- Fórmulas: numeradas (X.Y) a la derecha; explicación de símbolos bajo la palabra «где»/«donde».
- Código: solo fragmentos clave en el cuerpo («Листинг X.Y»); el grueso va a Anexos (Courier New 10 pt).
- Anexos: letras rusas excluyendo Ё, З, Й, О, Ч, Ь, Ы, Ъ; cada anexo en página nueva; todos referenciados en el texto; volumen total ≤ 1/3 del informe.
- Volumen objetivo del texto principal: 35–50 páginas.

## 3. Referencias bibliográficas (regla continua)
- Cada afirmación que requiera fuente se cita con número consecutivo [N] según orden de aparición.
- El archivo `SECCION_FUENTES.md` (índice maestro de referencias) **se edita en cada sesión**: al citar una fuente nueva en cualquier sección, se añade inmediatamente a la lista con su número definitivo.
- Mínimo 7 fuentes; priorizar **últimos 4 años (2022–2026)**.
- Idiomas: ruso, inglés **y español** (obligatorio incluir fuentes en español).
- Fuentes afines a ETECSA/Cuba: artículos institucionales de ETECSA, publicaciones del MINCOM de Cuba, normativas cubanas (p. ej., resoluciones sobre calidad del servicio de telecomunicaciones), papers regionales. Verificar disponibilidad real; si una fuente no puede confirmarse, declararlo, NO inventarla.
- Estilo de cita: ГОСТ Р 7.0.5-2008 (adaptado al idioma del documento final).

## 4. Contenido / enfoque del documento
- Enfoque de maestría: no basta con describir el sistema; debe haber **componente investigativo**: métodos predictivos, justificación de elección, métricas (MAE/RMSE/AUC u otras), validación experimental.
- Capítulo 4 aprobado: **«Validación experimental del modelo predictivo»** (las pruebas de software/CI/CD van en el Cap. 3).
- Base funcional: máquina de estados de la queja (Asignada → Resuelta/Pendiente con trabajo autogenerado), RBAC, microservicios (Node.js, Go, Python), frontend React, prediction-service.
- Diagramas mínimos exigidos por la presentación modelo: BPMN/IDEF0 (procesos), Use Case, ER (BD), arquitectura de componentes, secuencia de los flujos clave.

## 5. Honestidad y verificación
- **No inventar nada.** Lo que no se sepa: preguntar al usuario o declarar explícitamente «no lo sé».
- Todo dato técnico del sistema (endpoints, estados, tablas, métricas) debe extraerse del código/documentación real del repositorio, no suponerse.
- Pensar paso a paso antes de redactar cada sección.
- Las decisiones importantes (estructura, nombres de secciones, selección de fuentes) se proponen al usuario, no se imponen.
- El informe debes generarlo humanizadamente, que se vea como realizado por una persona. Un ingeniero de software.

## 6. Estado del índice (aprobado)
- ВВЕДЕНИЕ (Planteamiento del problema / Actualidad / Objetivo y tareas)
- 1 REVISIÓN Y ANÁLISIS DE SOLUCIONES EXISTENTES
- 2 DESARROLLO DEL CONCEPTO DEL PROYECTO (2.1 análisis dominio; 2.2 aseguramiento/protección; 2.3 planificación arquitectónica-calendario)
- 3 DESARROLLO DEL PROYECTO CON METODOLOGÍAS ÁGILES (3.1 algoritmos; 3.2 desarrollo de software, incluye metodologías ágiles, tests y CI/CD)
- 4 VALIDACIÓN EXPERIMENTAL DEL MODELO PREDICTIVO
- CONCLUSIONES (significación práctica / perspectivas)
- СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ
- ПРИЛОЖЕНИЕ A CÓDIGO FUENTE + anexos por definir
