import io
import json
import logging
import re
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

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

_IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32).reshape(3, 1, 1)
_IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32).reshape(3, 1, 1)

_session: ort.InferenceSession | None = None
_input_name: str = "input"
_classes: list[str] = []


def _resolve_path(raw_path: str) -> Path:
    path = Path(raw_path)
    return path if path.is_absolute() else BASE_DIR / path


def load_local_model() -> bool:
    """Load the ONNX MobileNetV3-Large model and class labels once at startup."""
    global _session, _input_name, _classes
    model_path = _resolve_path(MODEL_PATH)
    labels_path = _resolve_path(LABELS_PATH)

    try:
        with labels_path.open("r", encoding="utf-8") as f:
            classes = json.load(f)
        if not isinstance(classes, list) or not classes:
            raise ValueError("classes.json must be a non-empty list of class names.")

        sess_options = ort.SessionOptions()
        sess_options.intra_op_num_threads = 1
        sess_options.inter_op_num_threads = 1
        sess_options.graph_optimization_level = (
            ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
        )

        session = ort.InferenceSession(
            str(model_path),
            sess_options=sess_options,
            providers=["CPUExecutionProvider"],
        )

        _session = session
        _input_name = session.get_inputs()[0].name
        _classes = [str(c) for c in classes]
        logger.info(
            "Loaded local ONNX model (%d classes) from %s",
            len(_classes),
            model_path,
        )
        return True
    except Exception:
        logger.exception("Failed to load local ONNX model from %s", model_path)
        _session = None
        _classes = []
        return False


def is_model_loaded() -> bool:
    return _session is not None and len(_classes) > 0


def is_listed_crop(crop: str | None) -> bool:
    return (crop or "").strip().lower() in CROP_PREFIXES


def matches_crop(class_name: str, crop: str | None) -> bool:
    prefix = CROP_PREFIXES.get((crop or "").strip().lower())
    return bool(prefix) and class_name.startswith(prefix)


def _preprocess(img: Image.Image) -> np.ndarray:
    """RGB, fix EXIF rotation, resize to 224x224, ImageNet normalisation."""
    rgb = ImageOps.exif_transpose(img).convert("RGB")
    resized = rgb.resize((224, 224), Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0
    arr = np.transpose(arr, (2, 0, 1))
    arr = (arr - _IMAGENET_MEAN) / _IMAGENET_STD
    return arr[np.newaxis, ...]


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exp = np.exp(shifted)
    return exp / np.sum(exp)


def predict_with_local_model(image_bytes: bytes) -> tuple[str, float]:
    """Run ONNX Runtime CPU inference and return (top_class, top_prob)."""
    if not is_model_loaded() or _session is None:
        raise RuntimeError("Local model is not loaded.")

    with Image.open(io.BytesIO(image_bytes)) as raw_img:
        batch = _preprocess(raw_img)

    logits = _session.run(None, {_input_name: batch})[0][0]
    probs = _softmax(logits)
    top_idx = int(np.argmax(probs))
    return _classes[top_idx], float(probs[top_idx])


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
