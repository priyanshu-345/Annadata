"""
Transfer Learning model builders for Crop Disease Classification.
Supports ALL 3 requested CNN architectures:
  1. mobilenet_v3  (MobileNetV3-Small — cached ImageNet weights locally!)
  2. efficientnet_b0 (EfficientNetB0 — uses ImageNet weights if cached/online, else flags offline random init honestly)
  3. resnet50 (ResNet50 — uses ImageNet weights if cached/online, else flags offline random init honestly)

Each architecture applies:
  Backbone (optionally frozen for Stage 1 warmup)
    -> Global Average Pooling (built into torchvision backbone before classifier/fc)
    -> Dropout
    -> Dense classification head
    -> Softmax probabilities (at inference; CrossEntropyLoss expects logits during training)
"""

from __future__ import annotations

from pathlib import Path
from typing import Dict, Tuple

import torch
import torch.nn as nn
from torchvision import models

SUPPORTED_ARCHS = ("mobilenet_v3", "efficientnet_b0", "resnet50")

TORCH_CACHE_FILES = {
    "mobilenet_v3": "mobilenet_v3_small-047dcff4.pth",
    "efficientnet_b0": "efficientnet_b0_rwightman-7f5810bc.pth",
    "resnet50": "resnet50-11ad3fa6.pth",
}


def is_pretrained_cached(arch: str) -> bool:
    cache_dir = Path.home() / ".cache" / "torch" / "hub" / "checkpoints"
    fn = TORCH_CACHE_FILES.get(arch)
    if not fn:
        return False
    return (cache_dir / fn).is_file() or any(cache_dir.glob(f"{arch}*.pth")) if cache_dir.is_dir() else False


def build_cnn_model(
    arch: str,
    num_classes: int,
    dropout: float = 0.30,
    try_pretrained: bool = True,
) -> Tuple[nn.Module, Dict[str, object]]:
    """
    Build a transfer-learning CNN classifier.
    Gracefully detects offline environments so cached weights are loaded without hanging,
    and explicitly reports whether ImageNet pretrained weights were actually loaded.
    """
    if arch not in SUPPORTED_ARCHS:
        raise ValueError(f"Unsupported architecture '{arch}'. Choose from {SUPPORTED_ARCHS}")

    pretrained_loaded = False
    weight_status = "random_init_offline"

    cached = is_pretrained_cached(arch)

    def _try_load(builder, weights_enum):
        nonlocal pretrained_loaded, weight_status
        if try_pretrained and cached:
            m = builder(weights=weights_enum)
            pretrained_loaded = True
            weight_status = "imagenet_pretrained_cached"
            return m
        # Avoid blocking network calls when cache is absent in offline sandbox
        m = builder(weights=None)
        weight_status = "random_init_no_cached_weights"
        return m

    if arch == "mobilenet_v3":
        model = _try_load(models.mobilenet_v3_small, models.MobileNet_V3_Small_Weights.DEFAULT)
        in_features = model.classifier[0].in_features  # 576 after AdaptiveAvgPool2d(1)
        model.classifier = nn.Sequential(
            nn.Dropout(p=dropout),
            nn.Linear(in_features, 256),
            nn.Hardswish(),
            nn.Dropout(p=dropout),
            nn.Linear(256, num_classes),
        )
        head_modules = [model.classifier]
        backbone_modules = [model.features]

    elif arch == "efficientnet_b0":
        model = _try_load(models.efficientnet_b0, models.EfficientNet_B0_Weights.DEFAULT)
        in_features = model.classifier[1].in_features  # 1280 after AdaptiveAvgPool2d(1)
        model.classifier = nn.Sequential(
            nn.Dropout(p=dropout),
            nn.Linear(in_features, 256),
            nn.SiLU(),
            nn.Dropout(p=dropout),
            nn.Linear(256, num_classes),
        )
        head_modules = [model.classifier]
        backbone_modules = [model.features]

    else:  # resnet50
        model = _try_load(models.resnet50, models.ResNet50_Weights.DEFAULT)
        in_features = model.fc.in_features  # 2048 after AdaptiveAvgPool2d(1)
        model.fc = nn.Sequential(
            nn.Dropout(p=dropout),
            nn.Linear(in_features, 256),
            nn.ReLU(inplace=True),
            nn.Dropout(p=dropout),
            nn.Linear(256, num_classes),
        )
        head_modules = [model.fc]
        backbone_modules = [m for name, m in model.named_children() if name != "fc"]

    meta = {
        "arch": arch,
        "num_classes": num_classes,
        "dropout": dropout,
        "pretrained_loaded": pretrained_loaded,
        "weight_status": weight_status,
        "total_params": int(sum(p.numel() for p in model.parameters())),
        "head_modules_count": len(head_modules),
        "backbone_modules_count": len(backbone_modules),
    }
    return model, meta


def set_backbone_frozen(model: nn.Module, arch: str, frozen: bool = True) -> None:
    """Freeze or unfreeze backbone layers while keeping classification head trainable."""
    head_names = {"classifier"} if arch in ("mobilenet_v3", "efficientnet_b0") else {"fc"}
    for name, param in model.named_parameters():
        is_head = name.split(".")[0] in head_names
        param.requires_grad = True if is_head else (not frozen)


def count_trainable_params(model: nn.Module) -> int:
    return int(sum(p.numel() for p in model.parameters() if p.requires_grad))
