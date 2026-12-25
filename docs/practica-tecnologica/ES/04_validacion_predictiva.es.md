# 4. VALIDACIÓN EXPERIMENTAL DEL MODELO PREDICTIVO

Este capítulo presenta la validación experimental del componente predictivo de SISGAD5. En el Capítulo 2 se plantearon dos modelos (probabilidad de fallo de equipamiento y demanda de materiales); durante la implementación el alcance se amplió a cinco modelos operativos y las familias algorítmicas se ajustaron a la evidencia disponible: Prophet para la demanda de materiales, XGBoost para el tiempo de resolución y para los fallos de infraestructura, Random Forest para la prioridad de quejas e Isolation Forest para la detección de anomalías de consumo. El Prediction Service (puerto 5005) expone los cinco modelos mediante una API REST de solo lectura, sin escritura en `bd_mp` ni en `bd_materiales`, conforme a la regla de predicción del proyecto.

La validación se realizó en dos pasadas complementarias. La primera, ejecutada con `scripts/simulate_metrics.py` (Python estándar, sin dependencias de machine learning), permitió verificar rápidamente el diseño experimental. La segunda ejecutó los pipelines reales de entrenamiento (`app/core/training/train_*.py`) en un entorno Docker con scikit-learn, XGBoost y Prophet, generando los artefactos serializados `.joblib` y registrando las métricas en MLflow. Ambas pasadas utilizan datos sintéticos anonimizados con semilla fija 42, reproducibles entre ejecuciones. La comparación entre ambas es parte esencial del análisis: como se muestra en la sección 4.3, la simulación reproduce de forma simplificada las reglas generadoras de los datos y, por tanto, sobreestima el rendimiento; el entrenamiento real ofrece la estimación metodológicamente válida.

## 4.1 Datos experimentales, anonimización e ingeniería de features

La regla de predicción del proyecto prohíbe el uso de datos reales de producción sin anonimizar. En consecuencia, la validación experimental se ejecutó sobre datos sintéticos generados por los propios scripts de entrenamiento (`generate_synthetic_data()`, semilla 42), cuyas distribuciones reproducen los patrones observados en el dominio —estacionalidad anual y tendencia en la demanda, efecto de la prioridad y del fin de semana en los tiempos de resolución, reglas de escalado de prioridad y de fallo— sin contener información personal. El script `scripts/anonymize_data.py` implementa el mecanismo previsto para tratar el histórico operativo real de la DAG5 cuando esté disponible: sustituye los campos identificativos (`reportado_por`, `observaciones`, `codigo`, `nombre`, `cargo`, entre otros) por seudónimos mediante hash SHA-256 con sal, remuestrea las fechas dentro del rango original y preserva las claves foráneas con un hash determinista, de modo que los joins entre entidades se conservan sin revelar valores originales. La validación de esta pasada es, por tanto, una validación sobre datos anonimizados representativos, no sobre el histórico productivo; la revalidación con datos reales anonimizados queda como trabajo futuro (sección 4.5).

La ingeniería de features se formalizó en el paquete `app/core/features/` mediante un registro declarativo (`FeatureSpec`/`FeatureRegistry` en `base.py`) que documenta, para cada variable, su fuente en el esquema operacional, su tipo, su transformación y si admite nulos. Los módulos `quejas.py`, `trabajos.py` y `materiales.py` derivan las variables desde las tablas del dominio (`tb_queja`, `tb_tipoqueja`, `tb_trabajo`, `tb_consumo_detalle`, `tb_materiales`): codificación de enteros de estados y tipos, día de la semana y mes desde la fecha, duración histórica media del técnico en ventana móvil de 90 días, consumo histórico acumulado en 90 días y codificación estacional de Fourier (seno/coseno del mes). Los scripts de entrenamiento consumen equivalentes sintéticos con idénticos nombres de feature, lo que garantiza que el contrato de entrada de los modelos entrenados coincide con el que construyen los endpoints a partir de las respuestas REST de los microservicios. La literatura revisada sobre aprendizaje automático para la fiabilidad de redes respalda la selección de métricas y algoritmos de este diseño [3].

**Tabla 4.1 – Diseño experimental por modelo**

| Modelo | Algoritmo | Registros (train/test) | Features de entrada | División | Umbral de aceptación |
|---|---|---|---|---|---|
| Demanda de materiales | Prophet (serie temporal) | 365 días (292/73) | fecha, categoría, demanda | Temporal 80/20 | MAE % < 15 % |
| Tiempo de resolución | XGBoost Regressor | 2000 (1600/400) | prioridad, tipo de falla, día de semana, duración histórica del técnico, observaciones presentes | Aleatoria 80/20 | MAE % < 20 % |
| Anomalías de consumo | Isolation Forest | 3000 (90 % normal / 10 % anómalo) | consumo histórico, costo, categoría codificada, consumo real | Sin conjunto de prueba (ajuste y evaluación sobre la totalidad) | Precision > 85 % |
| Prioridad de quejas | Random Forest Classifier | 2000 (1600/400) | tipo de falla, servicio, día de semana, duración histórica media, trabajos previos | Aleatoria estratificada 80/20 | Accuracy > 80 % |
| Fallos de infraestructura | XGBoost Classifier | 2500 (2000/500) | prioridad, día de semana, histórico de quejas por elemento, consumo real, edad de la infraestructura | Aleatoria estratificada 80/20 | Recall > 75 % |

La Tabla 4.1 resume los datasets sintéticos, las features y los umbrales definidos **antes** del entrenamiento en cada script, de modo que el veredicto PASS/FAIL de la sección 4.3 es contrastable y no ajustado a posteriori. Los hiperparámetros fueron: Prophet con estacionalidad anual y semanal aditiva e intervalo de predicción del 95 %; XGBoost con 200 estimadores, profundidad 6 y tasa de aprendizaje 0,1 (en clasificación, además, `scale_pos_weight = 2,0` frente al desbalanceo de clases); Random Forest con 200 árboles, profundidad 10 y mínimo de 20 muestras por hoja; Isolation Forest con `contamination = 0,10` y 200 estimadores. Cada script devuelve código de salida 0 si cumple el umbral y 1 en caso contrario, serializa un payload `joblib` con el modelo, su versión SemVer 1.0.0, la lista de features y la métrica principal, y registra el experimento en MLflow cuando el servicio está disponible (experimentos `sisgad5-datasets`, `sisgad5-anomalies`, `sisgad5-prioridad` y `sisgad5-fallos`), sin que la ausencia de MLflow bloquee el entrenamiento.

El flujo experimental completo —generación sintética reproducible, división, entrenamiento, evaluación frente al umbral, serialización y registro— se ilustra en la Figura 4.1.

**Figura 4.1. Pipeline experimental de entrenamiento y validación de modelos**

```mermaid
flowchart TD
    A["Datos sintéticos anonimizados<br/>seed=42 (TASK-D-20)"] --> B["División train/test<br/>80/20 (temporal o estratificada)"]
    B --> C["Entrenamiento<br/>Prophet / XGBoost / Random Forest / Isolation Forest"]
    C --> D["Evaluación frente al umbral<br/>MAE %, Precision, Accuracy, Recall"]
    D -->|"Cumple"| E["Serialización .joblib v1.0.0"]
    D -->|"No cumple"| F["Análisis de causa<br/>y ajuste de hiperparámetros"]
    F --> C
    E --> G["Registro MLflow (si disponible)"]
    E --> H["Inferencia vía API<br/>/api/predictions · 5005"]
```

## 4.2 Métricas de evaluación

Para los modelos de regresión (demanda y tiempo de resolución) se empleó el error absoluto medio (MAE) y su versión porcentual (MAE % = MAE / media del objetivo en prueba), criterio habitual en pronóstico de demanda de insumos críticos en telecomunicaciones [13]. Para la clasificación de prioridad se emplearon accuracy y precision, recall y F1 ponderados; el Random Forest se justifica en este contexto por su desempeño demostrado sobre modelos secuenciales en redes FTTH, con menor coste computacional de entrenamiento [12]. Para los fallos de infraestructura el criterio rector es el recall, porque el costo operativo de no detectar un fallo crítico supera al de una falsa alarma; para las anomalías de consumo, la precision, porque un volumen excesivo de falsas alarmas degrada la confianza del analista en el sistema. La revisión de detección de anomalías en AIOps documenta precisamente este compromiso entre exhaustividad y falsas alarmas en datos heterogéneos, y la necesidad de features discriminativas más allá de los umbrales fijos [5]. No se calcularon curvas ROC ni AUC: los scripts de entrenamiento no las implementan y declararlas sin ejecutarlas sería contrario al principio de honestidad experimental; quedan incorporadas a la agenda de trabajo futuro.

## 4.3 Resultados y análisis por modelo

**Tabla 4.2 – Resultados experimentales: simulación simplificada frente a entrenamiento real**

| Modelo | Métrica (umbral) | Simulación stdlib | Entrenamiento real | Veredicto (real) |
|---|---|---|---|---|
| Demanda de materiales (Prophet) | MAE % (< 15 %) | 14,12 % | 16,63 % | ❌ FAIL |
| Tiempo de resolución (XGBoost Regressor) | MAE % (< 20 %) | 12,14 % (0,93 h) | 16,46 % | ✅ PASS |
| Anomalías de consumo (Isolation Forest) | Precision (> 85 %) | 99,67 % | 52,33 % | ❌ FAIL |
| Prioridad de quejas (Random Forest) | Accuracy (> 80 %) | 100,00 % | 99,25 % | ✅ PASS |
| Fallos de infraestructura (XGBoost Classifier) | Recall (> 75 %) | 95,51 % | 67,26 % | ❌ FAIL |

La Tabla 4.2 constituye el resultado central de la validación. La segunda pasada (entrenamiento real) supera los umbrales en dos de los cinco modelos (40 %) y no los alcanza en tres. La simulación con la biblioteca estándar aprueba los cinco, pero sus valores deben interpretarse con cautela: el script de simulación predice con réplicas simplificadas de las propias reglas que generan las etiquetas sintéticas (por eso la prioridad alcanza el 100 % y las anomalías el 99,67 %) y, en el caso de la demanda, asume un MAE de 8,50 unidades en lugar de calcularlo desde predicciones. Es decir, la simulación valida la mecánica del diseño experimental, pero no la capacidad predictiva de los estimadores; esa estimación corresponde exclusivamente a la segunda pasada.

**Demanda de materiales (Prophet, MAE % = 16,63 %, FAIL).** El error supera el umbral por 1,63 puntos. La causa identificada es estructural: con solo 365 días de histórico, la estacionalidad anual queda subidentificada (un único ciclo anual completo) y Prophet no puede separar con fiabilidad tendencia y componente estacional. La acción correctiva ya está definida: entrenar con al menos 730 días o desactivar la estacionalidad anual cuando el histórico real disponible sea inferior a dos años. El modelo produce además intervalos de predicción del 95 %, de utilidad directa para dimensionar existencias mínimas por provincia.

**Tiempo de resolución (XGBoost Regressor, MAE % = 16,46 %, PASS).** El modelo cumple el umbral con margen y es, junto con la prioridad, el componente predictivo listo para asistencia operativa: estima en horas cuánto tardará una queja en resolverse a partir de su prioridad, tipo de falla, día de la semana y duración histórica del técnico, variables que el MP Service ya registra en el ciclo de vida descrito en el Capítulo 2.

**Anomalías de consumo (Isolation Forest, Precision = 52,33 %, FAIL).** Es el resultado más alejado de su umbral. Dos factores lo explican: el `contamination = 0,10` fuerza a declarar anómalo al 10 % de los registros, y las distribuciones solapadas de las features sintéticas (exponenciales de igual escala salvo en el consumo) hacen que buena parte de esas declaraciones sean falsas alarmas; además, el script ajusta y evalúa sobre la totalidad de los datos, sin conjunto de prueba independiente, lo que invalida parcialmente la estimación. Las correcciones previstas son: introducir una división de validación, ajustar la contamination por curva precision-recall, y derivar features con mayor poder discriminativo (razón consumo real / consumo esperado, desviación típica robusta por categoría), en la línea de las técnicas revisadas para AIOps [5].

**Prioridad de quejas (Random Forest, Accuracy = 99,25 %, PASS).** El umbral se supera ampliamente, en coherencia con la ventaja de Random Forest frente a LSTM reportada en redes FTTH [12]. Debe subrayarse, no obstante, una advertencia metodológica: en los datos sintéticos la etiqueta de prioridad se genera mediante una regla determinista a partir de las mismas features de entrada, de modo que el modelo aprende esencialmente dicha regla. El 99,25 % valida el pipeline completo (features, división estratificada, serialización, inferencia), pero el rendimiento sobre quejas reales —cuya prioridad asignada por el probador obedece a criterios operativos no codificados— será necesariamente menor y deberá medirse en la revalidación prevista.

**Fallos de infraestructura (XGBoost Classifier, Recall = 67,26 %, FAIL).** El recall queda 7,74 puntos por debajo del umbral. Contribuyen el desbalanceo de clases (minoría de fallos), el ruido de etiqueta del 5 % introducido en la generación sintética y un `scale_pos_weight = 2,0` insuficiente. Las acciones correctivas son aumentar el peso de la clase positiva o aplicar sobremuestreo (SMOTE), y escoger el punto de corte de probabilidad por curva precision-recall en lugar del 0,5 por defecto, priorizando el recall por tratarse de fallos críticos.

## 4.4 Validación del servicio de inferencia

Los cinco artefactos `.joblib` (v1.0.0) se sirven desde el Prediction Service según la Tabla 4.3. El cargador (`app/models/model_loader.py`) realiza carga perezosa con caché en memoria, valida que el payload contenga la clave `model` y devuelve HTTP 503 si el artefacto no existe, con indicación del entrenamiento que debe ejecutarse. Cada respuesta incorpora la versión del modelo, de modo que el consumidor (API Gateway) siempre conoce qué artefacto produjo la predicción.

**Tabla 4.3 – Endpoints de inferencia del Prediction Service (prefijo `/api/predictions`, puerto 5005)**

| Ruta | Modelo | Entrada principal | Salida principal |
|---|---|---|---|
| `GET /health` | — | — | Estado del servicio y modelos disponibles |
| `GET /demanda-materiales` | Prophet v1.0.0 | `dias_futuros` (1–365), `categoria` opcional | Pronóstico diario con límite inferior y superior |
| `GET /tiempo-resolucion/{queja_id}` | XGBoost Regressor v1.0.0 | Identificador de queja (MP Service, solo lectura) | Horas predichas y nivel de confianza |
| `GET /anomalias-consumo` | Isolation Forest v1.0.0 | `limite_registros` (1–1000) | Puntuación y marca de anomalía por consumo |
| `GET /prioridad-queja/{queja_id}` | Random Forest v1.0.0 | Identificador de queja (MP Service, solo lectura) | Prioridad predicha (1–3) y probabilidades por clase |
| `GET /fallos-infraestructura` | XGBoost Classifier v1.0.0 | `limite_registros` (1–1000) | Probabilidad de fallo, marca de crítico y factores de riesgo |
| `GET /modelos` | — | — | Inventario de artefactos `.joblib` disponibles |

La Tabla 4.3 muestra que la inferencia respeta la restricción de solo lectura: los endpoints obtienen la queja desde el MP Service (`/api/mp/queja/{id}`) y los consumos desde el Materials Service vía REST, sin acceso directo a bases de datos ajenas. Cuando el servicio origen no responde, se emplean features sintéticas deterministas (semilla 42 + identificador), un mecanismo de degradación declarado en el código que permite demostrar el endpoint pero que no constituye evidencia de precisión sobre datos reales. La validación de la inferencia puso además de manifiesto un hallazgo pendiente de corrección: las llamadas internas al MP Service no propagan un JWT válido (envían la cabecera de autorización vacía), por lo que, en un despliegue con RBAC activo, el MP Service responderá 401 y los endpoints recaerán silenciosamente en el fallback sintético. La corrección consiste en firmar y propagar un token de servicio, tarea que se registra junto con la ausencia de pruebas automatizadas de inferencia —los directorios `tests/unit` e `integration` del Prediction Service contienen únicamente esqueletos y el módulo `core/evaluation` no implementa todavía funciones—, por lo que la validación efectuada descansa en los scripts de entrenamiento y en la comprobación manual de los endpoints.

## 4.5 Limitaciones, amenazas a la validez y trabajo futuro

La principal amenaza a la validez externa es el origen sintético de los datos: los resultados miden la capacidad de los algoritmos sobre distribuciones controladas que imitan el dominio, no sobre el histórico operativo de la DAG5. A ello se suman el tamaño de la serie de demanda (un único ciclo anual), la evaluación sin conjunto independiente en el modelo de anomalías, la circularidad regla–etiqueta en la prioridad sintética y la ausencia de AUC y de pruebas de inferencia automatizadas. Estas limitaciones no invalidan el experimento —que cumple su función de selección de algoritmos, detección temprana de modelos inviables y verificación de extremo a extremo—, pero delimitan el nivel de madurez del componente: prototipo funcional validado, pendiente de revalidación productiva.

**Tabla 4.4 – Limitaciones detectadas y acciones correctivas**

| Limitación | Modelos afectados | Acción correctiva |
|---|---|---|
| Datos sintéticos; sin histórico real anonimizado | Los cinco | Ejecutar `anonymize_data.py` sobre el histórico DAG5 y reentrenar; comparar métricas |
| Un solo ciclo anual para la estacionalidad | Demanda | ≥ 730 días de serie o desactivar estacionalidad anual |
| Evaluación sin hold-out | Anomalías | División train/test y ajuste de contamination por precision-recall |
| Etiqueta generada por regla determinista desde las features | Prioridad, fallos | Revalidar con etiquetas operativas reales |
| Desbalanceo de clases y corte fijo 0,5 | Fallos | Aumentar `scale_pos_weight`/SMOTE y elegir umbral por curva PR |
| Sin AUC, sin tests de inferencia, JWT interno no propagado | Servicio | Incorporar AUC, batería pytest de endpoints y token de servicio |

En síntesis, la validación experimental demuestra que el pipeline predictivo completo —datos anonimizados, entrenamiento reproducible, artefactos versionados, registro en MLflow e inferencia REST de solo lectura— funciona de extremo a extremo, y que dos de los cinco modelos alcanzan los umbrales de aceptación predefinidos sobre datos sintéticos (tiempo de resolución y prioridad de quejas). Los tres modelos que no alcanzan el umbral (demanda, anomalías y fallos) lo hacen por causas diagnosticadas y con correcciones identificadas, resultado propio de un proceso experimental honesto: el capítulo no declara éxitos sin evidencia, sino un estado medido del componente predictivo y la ruta técnica para llevarlo a producción en la DAG5.

---

## Fuentes citadas en esta sección

> Conforme a REGLAS_BASE.md, ninguna cita queda cerrada hasta verificar autor/título/año/URL reales. Estado: BORRADOR.

Las fuentes citadas en este capítulo son las ya verificadas del documento final:

[3] H. Nurcahyanto, I. D. Irawati, G. Dwi Hantoro, Y. Purwanto and M. Awaluddin, "A Systematic Literature Review on Machine Learning for Network Reliability in Telecommunications Industry," in IEEE Access, vol. 13, pp. 201098-201124, 2025, doi: 10.1109/ACCESS.2025.3634554.

[5] J. Gui et al., "Deep Anomaly Detection of Temporal Heterogeneous Data in AIOps: A Survey," in Frontiers of Information Technology & Electronic Engineering, vol. 26, no. 9, pp. 1551-1576, September 2025, doi: 10.1631/FITEE.2400467.

[12] Hermansyah, H. Comparative Analysis of Random Forest and Long Short-Term Memory for Predicting Optical Power Degradation in FTTH Networks [Текст] / H. Hermansyah, T. Taufiq, D. Hamdhana, M. Ula, M. Ikhwanus // Jurnal Applied Information Communication (JAIC). – 2026. – Vol. 10, no. 4. – DOI 10.30871/jaic.v10i4.13717.

[13] Ferreira, M. V. dos S. Previsão de demanda de insumos críticos na área de telecomunicações [Текст] / M. V. dos S. Ferreira, T. Magalhães Amaral, A. C. Gonçalves Castro Silva, P. Vieira Souza Santos // Iberoamerican Journal of Industrial Engineering. – 2026. – Vol. 18. – DOI 10.5007/2175-8018.2026.e109487.
