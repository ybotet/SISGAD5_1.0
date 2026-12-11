| Modelo | Algoritmo | Métrica (umbral) | Valor | Veredicto |
|---|---|---|---|---|
| Demanda de materiales | Prophet | MAE % (< 15 %) | 11,47 % | ✅ PASS |
| Demanda de materiales | ARIMA | MAE % (< 15 %) | 17,92 % | ❌ FAIL |
| Tiempo de resolución | XGBoost Regressor | MAE % (< 20 %) | 16,46 % | ✅ PASS |
| Anomalías de consumo | Isolation Forest | Precision (> 85 %) | 52,33 % | ❌ FAIL |
| Prioridad de quejas | Random Forest | Accuracy (> 80 %) | 99,25 % | ✅ PASS |
| Fallos de infraestructura | XGBoost Classifier | Recall (> 75 %) | 67,26 % | ❌ FAIL |
| Fallos de infraestructura | Random Forest | Recall (> 75 %) | 61,50 % | ❌ FAIL |
