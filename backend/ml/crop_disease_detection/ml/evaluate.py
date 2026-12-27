"""
Model evaluation & reporting module:
  - Accuracy, Macro/Weighted Precision, Recall, F1-score
  - Per-class classification report
  - Confusion Matrix (JSON + PNG heatmap)
  - Training vs Validation Accuracy & Loss curves (PNG)
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, List, Optional, Sequence

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    precision_recall_fscore_support,
)


def compute_classification_metrics(
    y_true: Sequence[int],
    y_pred: Sequence[int],
    class_names: Sequence[str],
) -> Dict[str, object]:
    """Compute complete classification evaluation metrics."""
    labels = list(range(len(class_names)))
    acc = float(accuracy_score(y_true, y_pred))
    p_mac, r_mac, f1_mac, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=labels, average="macro", zero_division=0
    )
    p_wt, r_wt, f1_wt, _ = precision_recall_fscore_support(
        y_true, y_pred, labels=labels, average="weighted", zero_division=0
    )
    cm = confusion_matrix(y_true, y_pred, labels=labels)
    report_dict = classification_report(
        y_true,
        y_pred,
        labels=labels,
        target_names=list(class_names),
        output_dict=True,
        zero_division=0,
    )
    per_class = {}
    for cls in class_names:
        row = report_dict.get(cls, {})
        per_class[cls] = {
            "precision": round(float(row.get("precision", 0.0)), 4),
            "recall": round(float(row.get("recall", 0.0)), 4),
            "f1_score": round(float(row.get("f1-score", 0.0)), 4),
            "support": int(row.get("support", 0)),
        }
    return {
        "accuracy": round(acc, 4),
        "macro_precision": round(float(p_mac), 4),
        "macro_recall": round(float(r_mac), 4),
        "macro_f1": round(float(f1_mac), 4),
        "weighted_precision": round(float(p_wt), 4),
        "weighted_recall": round(float(r_wt), 4),
        "weighted_f1": round(float(f1_wt), 4),
        "confusion_matrix": cm.tolist(),
        "class_names": list(class_names),
        "per_class": per_class,
    }


def save_confusion_matrix_plot(
    cm: Sequence[Sequence[int]],
    class_names: Sequence[str],
    title: str,
    output_path: Path | str,
) -> Path:
    arr = np.asarray(cm, dtype=np.int32)
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(6.2, 5.2))
    im = ax.imshow(arr, interpolation="nearest", cmap=plt.cm.Greens)
    fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    ax.set(
        xticks=np.arange(len(class_names)),
        yticks=np.arange(len(class_names)),
        xticklabels=class_names,
        yticklabels=class_names,
        title=title,
        ylabel="True Label",
        xlabel="Predicted Label",
    )
    plt.setp(ax.get_xticklabels(), rotation=25, ha="right", rotation_mode="anchor", fontsize=9)
    plt.setp(ax.get_yticklabels(), fontsize=9)
    thresh = arr.max() / 2.0 if arr.size else 0.5
    for i in range(arr.shape[0]):
        for j in range(arr.shape[1]):
            ax.text(
                j,
                i,
                format(arr[i, j], "d"),
                ha="center",
                va="center",
                color="white" if arr[i, j] > thresh else "black",
                fontsize=11,
                fontweight="bold",
            )
    fig.tight_layout()
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out


def save_training_curves_plot(
    history: Dict[str, List[float]],
    title: str,
    output_path: Path | str,
) -> Path:
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    epochs = list(range(1, len(history.get("train_loss", [])) + 1))
    if not epochs:
        return out
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.2))
    ax1.plot(epochs, history.get("train_acc", []), marker="o", label="Train Acc")
    ax1.plot(epochs, history.get("val_acc", []), marker="s", label="Val Acc")
    ax1.set_title(f"{title} — Accuracy")
    ax1.set_xlabel("Epoch")
    ax1.set_ylabel("Accuracy")
    ax1.set_ylim(0.0, 1.05)
    ax1.grid(True, alpha=0.3)
    ax1.legend()

    ax2.plot(epochs, history.get("train_loss", []), marker="o", label="Train Loss")
    ax2.plot(epochs, history.get("val_loss", []), marker="s", label="Val Loss")
    ax2.set_title(f"{title} — Loss")
    ax2.set_xlabel("Epoch")
    ax2.set_ylabel("Cross-Entropy Loss")
    ax2.grid(True, alpha=0.3)
    ax2.legend()

    fig.tight_layout()
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out


def save_evaluation_json(payload: Dict[str, object], output_path: Path | str) -> Path:
    out = Path(output_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return out
