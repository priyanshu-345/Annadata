"""
Image augmentation module.
STRICT POLICY: Augmentations are applied ONLY to the training split.
Validation and testing splits use deterministic resize + normalization only.
"""

from __future__ import annotations

from torchvision import transforms

from .preprocessing import IMAGENET_MEAN, IMAGENET_STD, IMG_SIZE


def get_train_transforms(
    img_size: int = IMG_SIZE,
    allow_vertical_flip: bool = True,
    rotation_degrees: int = 20,
    brightness: float = 0.25,
    contrast: float = 0.25,
    saturation: float = 0.20,
    hue: float = 0.04,
) -> transforms.Compose:
    """Real-field training augmentations: zoom/crop, rotation, flips, brightness/contrast."""
    ops = [
        transforms.RandomResizedCrop(img_size, scale=(0.75, 1.0), ratio=(0.85, 1.15)),
        transforms.RandomHorizontalFlip(p=0.5),
    ]
    if allow_vertical_flip:
        ops.append(transforms.RandomVerticalFlip(p=0.2))
    ops.extend(
        [
            transforms.RandomRotation(degrees=rotation_degrees),
            transforms.ColorJitter(
                brightness=brightness,
                contrast=contrast,
                saturation=saturation,
                hue=hue,
            ),
            transforms.ToTensor(),
            transforms.Normalize(mean=list(IMAGENET_MEAN), std=list(IMAGENET_STD)),
        ]
    )
    return transforms.Compose(ops)


def get_eval_transforms(img_size: int = IMG_SIZE) -> transforms.Compose:
    """Deterministic validation & test preprocessing — ZERO augmentation."""
    return transforms.Compose(
        [
            transforms.Resize((img_size, img_size)),
            transforms.ToTensor(),
            transforms.Normalize(mean=list(IMAGENET_MEAN), std=list(IMAGENET_STD)),
        ]
    )


def get_tta_eval_transforms(img_size: int = IMG_SIZE) -> list[transforms.Compose]:
    """Optional light 2-view test-time evaluation transforms (original + horizontal flip)."""
    return [
        get_eval_transforms(img_size),
        transforms.Compose(
            [
                transforms.Resize((img_size, img_size)),
                transforms.RandomHorizontalFlip(p=1.0),
                transforms.ToTensor(),
                transforms.Normalize(mean=list(IMAGENET_MEAN), std=list(IMAGENET_STD)),
            ]
        ),
    ]
