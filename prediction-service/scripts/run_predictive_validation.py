"""Validación predictiva completa — ejecuta los 7 scripts de entrenamiento.

Ejecuta en orden los cinco modelos existentes + los dos comparativos
(ARIMA para demanda y Random Forest para fallos), captura la salida de cada
script (métrica, umbral y veredicto PASS/FAIL impresos por el propio script)
y genera `results/predictive_validation_results.json` con una entrada por
modelo, incluidos train_size/test_size.

Los scripts que no cumplen su umbral terminan con código de salida 1; eso es
un resultado experimental válido (FAIL), no un error del runner. Solo si un
script no llega a imprimir métrica (p. ej., faltan dependencias en el entorno)
su entrada queda con valor/veredicto en null.

Uso (desde prediction-service, con dependencias ML instaladas):
    python scripts/run_predictive_validation.py
    python scripts/run_predictive_validation.py --output results/predictive_validation_results.json
"""

import argparse
import json
import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
TRAINING_DIR = BASE_DIR / "app" / "core" / "training"
DEFAULT_OUTPUT = BASE_DIR / "results" / "predictive_validation_results.json"
TIMEOUT_PER_MODEL = 1800  # segundos; Prophet compila su modelo Stan en la primera ejecución

# nombre, algoritmo, métrica, etiqueta en la salida del script, script,
# train_size/test_size por defecto (si no se pueden parsear de la salida),
# umbral por defecto, dirección del criterio ("<" MAE % | ">" resto)
MODELS = [
    ("demanda_prophet", "Prophet", "MAE %", "MAE %", "train_demanda_materiales.py", 292, 73, 15.0, "<"),
    ("demanda_arima", "ARIMA", "MAE %", "MAE %", "train_demanda_arima.py", 292, 73, 15.0, "<"),
    ("tiempo_resolucion", "XGBoost Regressor", "MAE %", "MAE %", "train_tiempo_resolucion.py", 1600, 400, 20.0, "<"),
    ("anomalias", "IsolationForest", "Precision", "Precision", "train_anomalias.py", 3000, 0, 85.0, ">"),
    ("prioridad_quejas", "RandomForest", "Accuracy", "Accuracy", "train_prioridad_quejas.py", 1600, 400, 80.0, ">"),
    ("fallos_infraestructura", "XGBoost Classifier", "Recall", "Recall", "train_fallos_infraestructura.py", 2000, 500, 75.0, ">"),
    ("fallos_rf", "RandomForest", "Recall", "Recall", "train_fallos_rf.py", 2000, 500, 75.0, ">"),
]

# Presentación para la tabla resumen (consola y predictive_validation_summary.md)
SUMMARY_DISPLAY = {
    "demanda_prophet": ("Demanda de materiales", "Prophet", "MAE % (< 15 %)"),
    "demanda_arima": ("Demanda de materiales", "ARIMA", "MAE % (< 15 %)"),
    "tiempo_resolucion": ("Tiempo de resolución", "XGBoost Regressor", "MAE % (< 20 %)"),
    "anomalias": ("Anomalías de consumo", "Isolation Forest", "Precision (> 85 %)"),
    "prioridad_quejas": ("Prioridad de quejas", "Random Forest", "Accuracy (> 80 %)"),
    "fallos_infraestructura": ("Fallos de infraestructura", "XGBoost Classifier", "Recall (> 75 %)"),
    "fallos_rf": ("Fallos de infraestructura", "Random Forest", "Recall (> 75 %)"),
}


def _parse_metric(output: str, label: str):
    """Extrae (valor, umbral) de líneas tipo 'Precision: 52.33% (threshold: 85.0%)'."""
    # MAE % se imprime como 'MAE %:' (ARIMA) o 'MAE %%:' (Prophet/XGBoost con % escapado)
    label_pattern = r"MAE\s*%+" if label == "MAE %" else re.escape(label)
    match = re.search(
        label_pattern + r":?\s*([0-9]+(?:\.[0-9]+)?)\s*%[^\\n]*\(threshold:\s*([0-9]+(?:\.[0-9]+)?)%\)",
        output,
    )
    if not match:
        match = re.search(
            label_pattern + r":?\s*([0-9]+(?:\.[0-9]+)?)\s*%",
            output,
        )
        if match:
            return float(match.group(1)), None
        return None, None
    return float(match.group(1)), float(match.group(2))


def _parse_sizes(output: str, default_train: int, default_test: int):
    train_match = re.search(r"Train samples:\s*([0-9]+)", output)
    test_match = re.search(r"Test samples:\s*([0-9]+)", output)
    if train_match and test_match:
        return int(train_match.group(1)), int(test_match.group(1))
    # Anomalías no divide train/test: ajusta y evalúa sobre la totalidad.
    total_match = re.search(r"Total samples:\s*([0-9]+)", output)
    if total_match:
        return int(total_match.group(1)), 0
    return default_train, default_test


def _verdict(output: str, value, threshold, direction: str):
    match = re.search(r"Criterio:\s*(PASS|FAIL)", output)
    if match:
        return match.group(1)
    if value is None or threshold is None:
        return None
    passed = value < threshold if direction == "<" else value > threshold
    return "PASS" if passed else "FAIL"


def run_model(model) -> dict:
    nombre, algoritmo, metrica, label, script_name, def_train, def_test, def_umbral, direction = model
    script_path = TRAINING_DIR / script_name

    print(f"\n=== Ejecutando {nombre} ({algoritmo}) — {script_name} ===", flush=True)
    output = ""
    if not script_path.exists():
        print(f"  ERROR: no existe {script_path}")
    else:
        try:
            proc = subprocess.run(
                [sys.executable, str(script_path)],
                cwd=str(BASE_DIR),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=TIMEOUT_PER_MODEL,
            )
            output = (proc.stdout or "") + (proc.stderr or "")
            print(output.strip())
            print(f"  [exit code: {proc.returncode}]")
        except subprocess.TimeoutExpired as exc:
            output = ((exc.stdout or b"").decode("utf-8", "replace") if isinstance(exc.stdout, bytes) else (exc.stdout or "")) + \
                     ((exc.stderr or b"").decode("utf-8", "replace") if isinstance(exc.stderr, bytes) else (exc.stderr or ""))
            print(f"  ERROR: timeout tras {TIMEOUT_PER_MODEL}s")

    value, threshold = _parse_metric(output, label)
    train_size, test_size = _parse_sizes(output, def_train, def_test)

    return {
        "nombre": nombre,
        "algoritmo": algoritmo,
        "metrica": metrica,
        "valor": round(value, 2) if value is not None else None,
        "umbral": threshold if threshold is not None else def_umbral,
        "veredicto": _verdict(output, value, threshold if threshold is not None else def_umbral, direction),
        "train_size": train_size,
        "test_size": test_size,
    }


def _format_value(value) -> str:
    if value is None:
        return "—"
    return f"{value:.2f}".replace(".", ",") + " %"


def _format_verdict(verdict) -> str:
    if verdict == "PASS":
        return "✅ PASS"
    if verdict == "FAIL":
        return "❌ FAIL"
    return "—"


def build_summary_markdown(resultados: list) -> str:
    """Tabla Markdown lista para copiar al Capítulo 4 (una fila por modelo)."""
    by_name = {r["nombre"]: r for r in resultados}
    lines = [
        "| Modelo | Algoritmo | Métrica (umbral) | Valor | Veredicto |",
        "|---|---|---|---|---|",
    ]
    for nombre, *_rest in MODELS:
        modelo, algoritmo, metrica_umbral = SUMMARY_DISPLAY[nombre]
        r = by_name.get(nombre, {})
        lines.append(
            f"| {modelo} | {algoritmo} | {metrica_umbral} | {_format_value(r.get('valor'))} | {_format_verdict(r.get('veredicto'))} |"
        )
    return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Ejecuta los 7 entrenamientos y genera el JSON de validación predictiva.")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help=f"Ruta del JSON de resultados (defecto: {DEFAULT_OUTPUT})")
    args = parser.parse_args()

    resultados = [run_model(model) for model in MODELS]

    payload = {
        "fecha_ejecucion": datetime.now().isoformat(timespec="seconds"),
        "modelos": resultados,
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    summary_markdown = build_summary_markdown(resultados)
    summary_path = args.output.with_name("predictive_validation_summary.md")
    summary_path.write_text(summary_markdown, encoding="utf-8")

    print(f"\n=== Resumen ===")
    print(summary_markdown.strip())
    for r in resultados:
        if r["valor"] is None:
            print(f"  AVISO: {r['nombre']} no produjo métrica (revisar salida anterior)")
    print(f"\nJSON generado: {args.output}")
    print(f"Resumen Markdown generado: {summary_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
