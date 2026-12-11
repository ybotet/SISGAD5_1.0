"""Training pipeline — Modelo comparativo: demanda de materiales (ARIMA).

Modelo: ARIMA (statsmodels.tsa.arima.model.ARIMA)
Criterio: MAE < 15% sobre consumo histórico de materiales (el mismo que Prophet, TASK-D-06)
Datos: sintéticos anonimizados (TASK-D-20) — exactamente los mismos que Prophet:
       365 días de serie, división temporal 80/20 (292 train / 73 test).

AGENTS.md §3.4: read-only sobre bd_materiales. Usa datos anonimizados.

Comparación justa frente a Prophet (train_demanda_materiales.py):
misma semilla, misma generación de datos, mismo split temporal y mismo umbral.
Selección de orden (p,d,q): si pmdarima está disponible se usa `auto_arima`
(solo selección del orden; el ajuste final es con statsmodels). Si no, se
selecciona por AIC sobre el entrenamiento entre un conjunto fijo de
candidatos ARIMA(.,1,.) que incluye el punto de partida (1,1,1)(1,1,1,12).
El conjunto de prueba no interviene en la selección.
No se añade ninguna dependencia nueva: pmdarima/statsmodels solo se usan si
el entorno ya los proporciona.
"""

import importlib.util
import sys
import warnings
from datetime import datetime
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

MODEL_VERSION = "1.0.0"
MODEL_PATH = Path(__file__).parent.parent.parent.parent / "models" / "demanda_arima.joblib"
MAE_THRESHOLD = 0.15
# (order, seasonal_order): incluye el punto de partida (1,1,1)(1,1,1,12)
ARIMA_CANDIDATES = [
    ((0, 1, 1), (0, 0, 0, 0)),
    ((1, 1, 0), (0, 0, 0, 0)),
    ((1, 1, 1), (0, 0, 0, 0)),
    ((2, 1, 0), (0, 0, 0, 0)),
    ((2, 1, 1), (0, 0, 0, 0)),
    ((5, 1, 0), (0, 0, 0, 0)),
    ((1, 1, 1), (1, 1, 1, 12)),
]


def generate_synthetic_data(n_dias: int = 365, seed: int = 42) -> pd.DataFrame:
    # Réplica exacta de generate_synthetic_data() en train_demanda_materiales.py
    # (misma semilla y misma secuencia de llamadas RNG) para una comparación justa.
    np.random.seed(seed)
    fechas = pd.date_range(end=datetime.now(), periods=n_dias, freq="D")

    base_demanda = 50
    estacionalidad = 15 * np.sin(2 * np.pi * fechas.dayofyear / 365)
    tendencia = np.linspace(0, 20, n_dias)
    ruido = np.random.normal(0, 8, n_dias)

    demanda = base_demanda + estacionalidad + tendencia + ruido
    demanda = np.maximum(demanda, 0).round().astype(int)

    categorias = ["Cable", "Conector", "Herramienta", "Terminal"]
    return pd.DataFrame({
        "fecha": fechas,
        "categoria": np.random.choice(categorias, n_dias, p=[0.4, 0.3, 0.2, 0.1]),
        "demanda": demanda,
    })


def _candidate_orders(train_series: pd.Series):
    """Devuelve la lista de (order, seasonal_order) a evaluar.

    Con pmdarima disponible: auto_arima selecciona el orden (sin estacionalidad,
    d=1) y se ajusta únicamente ese candidato con statsmodels.
    Sin pmdarima: conjunto fijo de candidatos seleccionado por AIC.
    """
    if importlib.util.find_spec("pmdarima") is not None:
        try:
            from pmdarima import auto_arima

            with warnings.catch_warnings():
                warnings.simplefilter("ignore")
                selected = auto_arima(
                    train_series,
                    start_p=0, start_q=0, max_p=3, max_q=3,
                    d=1, seasonal=False, stepwise=True,
                    suppress_warnings=True, error_action="ignore", trace=False,
                )
            order = tuple(int(x) for x in selected.order[:3])
            print(f"  pmdarima auto_arima seleccionó order={order}")
            return [(order, (0, 0, 0, 0))]
        except Exception as e:
            print(f"  pmdarima no disponible para selección ({type(e).__name__}); se usa selección por AIC")
    return ARIMA_CANDIDATES


def _format_order(order, seasonal_order) -> str:
    if any(seasonal_order):
        return f"ARIMA{order}x{seasonal_order}"
    return f"ARIMA{order}"


def train():
    from statsmodels.tsa.arima.model import ARIMA

    print("=== TASK-D-06 (comparativo): Entrenamiento demanda_arima (ARIMA v%s) ===" % MODEL_VERSION)

    df = generate_synthetic_data()
    feature_cols = ["fecha", "categoria", "demanda"]

    # ARIMA es univariante: serie temporal de demanda ordenada por fecha.
    # La categoría se conserva en el DataFrame/features del artefacto igual que
    # en Prophet (que la recibe en los datos aunque su entrenamiento usa ds/y).
    serie = df.sort_values("fecha").set_index("fecha")["demanda"].astype(float)

    split_idx = int(len(serie) * 0.8)
    train_series = serie.iloc[:split_idx]
    test_series = serie.iloc[split_idx:]

    best_result = None
    best_order = None
    best_seasonal_order = (0, 0, 0, 0)
    best_aic = np.inf
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for order, seasonal_order in _candidate_orders(train_series):
            try:
                result = ARIMA(train_series, order=order, seasonal_order=seasonal_order).fit()
            except Exception as e:
                print(f"  {_format_order(order, seasonal_order)}: no convergió ({type(e).__name__})")
                continue
            print(f"  {_format_order(order, seasonal_order)}: AIC={result.aic:.2f}")
            if result.aic < best_aic:
                best_aic = result.aic
                best_order = order
                best_seasonal_order = seasonal_order
                best_result = result

    if best_result is None:
        raise RuntimeError("Ningún candidato ARIMA convergió sobre la serie de entrenamiento")

    y_true = test_series.values.astype(float)
    y_pred = np.asarray(best_result.get_forecast(steps=len(test_series)).predicted_mean, dtype=float)

    mae = np.mean(np.abs(y_true - y_pred))
    mae_pct = mae / np.mean(y_true)

    print(f"  Order:         {_format_order(best_order, best_seasonal_order)} (AIC={best_aic:.2f})")
    print(f"  Train samples: {len(train_series)}")
    print(f"  Test samples:  {len(test_series)}")
    print(f"  MAE:           {mae:.2f}")
    print(f"  MAE %:         {mae_pct*100:.2f}%  (threshold: {MAE_THRESHOLD*100}%)")

    passed = mae_pct < MAE_THRESHOLD
    print(f"  Criterio:      {'PASS' if passed else 'FAIL'}")

    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({
        "model": best_result,
        "version": MODEL_VERSION,
        "features": feature_cols,
        "order": best_order,
        "seasonal_order": best_seasonal_order,
        "mae": float(mae),
        "mae_pct": float(mae_pct),
    }, MODEL_PATH)
    print(f"  Modelo guardado: {MODEL_PATH}")

    _register_mlflow(best_result, best_order, best_seasonal_order, MODEL_VERSION, {"mae": float(mae), "mae_pct": float(mae_pct)})

    return {"mae": float(mae), "mae_pct": float(mae_pct), "passed": passed, "version": MODEL_VERSION, "order": best_order, "seasonal_order": best_seasonal_order}


def _register_mlflow(model, order: tuple, seasonal_order: tuple, version: str, metrics: dict):
    try:
        import mlflow

        mlflow.set_experiment("sisgad5-datasets")
        with mlflow.start_run(run_name=f"demanda_arima-v{version}"):
            mlflow.log_params({"model_type": "arima", "order": str(order), "seasonal_order": str(seasonal_order), "version": version})
            mlflow.log_metrics(metrics)
            mlflow.sklearn.log_model(model, artifact_path="model")
        print("  MLflow: registrado")
    except Exception as e:
        print(f"  MLflow: no disponible ({type(e).__name__})")


if __name__ == "__main__":
    result = train()
    sys.exit(0 if result["passed"] else 1)
