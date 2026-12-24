import io
import json
import logging
import re
from pathlib import Path

from PIL import Image, ImageOps
import torch
import torch.nn as nn
from torchvision import models, transforms

from app.config import BASE_DIR, LABELS_PATH, MODEL_PATH

logger = logging.getLogger(__name__)

LOCAL_MODEL_THRESHOLD = 0.90

CROP_PREFIXES = {
    "apple": "Apple___",
    "cherry": "Cherry_(including_sour)___",
    "corn": "Corn_(maize)___",
    "grape": "Grape___",
    "peach": "Peach___",
    "pepper": "Pepper,_bell___",
    "potato": "Potato___",
    "strawberry": "Strawberry___",
    "tomato": "Tomato___",
}

CROP_LABELS = {
    "apple": "Apple",
    "cherry": "Cherry",
    "corn": "Corn",
    "grape": "Grape",
    "peach": "Peach",
    "pepper": "Pepper",
    "potato": "Potato",
    "strawberry": "Strawberry",
    "tomato": "Tomato",
}

PREPROCESS = transforms.Compose(
    [
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(
            mean=[0.485, 0.456, 0.406],
            std=[0.229, 0.224, 0.225],
        ),
    ]
)

_model: nn.Module | None = None
_classes: list[str] = []


def _resolve_path(raw_path: str) -> Path:
    path = Path(raw_path)
    return path if path.is_absolute() else BASE_DIR / path


def load_local_model() -> bool:
    """Load the MobileNetV3-Large state_dict and class labels once at startup."""
    global _model, _classes
    model_path = _resolve_path(MODEL_PATH)
    labels_path = _resolve_path(LABELS_PATH)

    try:
        with labels_path.open("r", encoding="utf-8") as f:
            classes = json.load(f)
        if not isinstance(classes, list) or not classes:
            raise ValueError("classes.json must be a non-empty list of class names.")

        model = models.mobilenet_v3_large(weights=None)
        in_features = model.classifier[3].in_features
        model.classifier[3] = nn.Linear(in_features, len(classes))

        state_dict = torch.load(model_path, map_location="cpu", weights_only=True)
        model.load_state_dict(state_dict)
        model.eval()

        _model = model
        _classes = [str(c) for c in classes]
        logger.info(
            "Loaded local MobileNetV3-Large model (%d classes) from %s",
            len(_classes),
            model_path,
        )
        return True
    except Exception:
        logger.exception("Failed to load local model from %s", model_path)
        _model = None
        _classes = []
        return False


def is_model_loaded() -> bool:
    return _model is not None and len(_classes) > 0


def is_listed_crop(crop: str | None) -> bool:
    return (crop or "").strip().lower() in CROP_PREFIXES


def matches_crop(class_name: str, crop: str | None) -> bool:
    prefix = CROP_PREFIXES.get((crop or "").strip().lower())
    return bool(prefix) and class_name.startswith(prefix)


def predict_with_local_model(image_bytes: bytes) -> tuple[str, float]:
    """Run RGB + EXIF transpose + 224x224 + ImageNet-normalised inference."""
    if not is_model_loaded() or _model is None:
        raise RuntimeError("Local model is not loaded.")

    with Image.open(io.BytesIO(image_bytes)) as raw_img:
        img = ImageOps.exif_transpose(raw_img).convert("RGB")
        tensor = PREPROCESS(img).unsqueeze(0)

    with torch.inference_mode():
        logits = _model(tensor)
        probs = torch.softmax(logits, dim=1)[0]
        top_prob, top_idx = torch.max(probs, dim=0)

    return _classes[int(top_idx.item())], float(top_prob.item())


def format_class_name(class_name: str, crop: str | None = None) -> tuple[str, str]:
    """Convert a PlantVillage class string into (disease_key, display_name)."""
    if "___" in class_name:
        plant_part, disease_part = class_name.split("___", 1)
    else:
        plant_part, disease_part = "", class_name

    crop_key = (crop or "").strip().lower()
    crop_label = CROP_LABELS.get(crop_key)
    if not crop_label:
        crop_label = re.sub(r"\s*\([^)]*\)", "", plant_part)
        crop_label = crop_label.replace(",", "").replace("_", " ").strip()

    disease_clean = re.sub(r"\s+", " ", disease_part.replace("_", " ")).strip()
    if disease_clean.lower() == "healthy":
        disease_label = "Healthy"
    else:
        disease_label = disease_clean

    if crop_label:
        if re.match(rf"^{re.escape(crop_label)}\b", disease_label, re.IGNORECASE):
            display_name = disease_label
        else:
            display_name = f"{crop_label} - {disease_label}"
    else:
        display_name = disease_label or "Unknown"

    disease_key = re.sub(r"\s+", "_", class_name.replace("___", "_")).strip("_")
    return disease_key, display_name
