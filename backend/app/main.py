import asyncio
from collections import deque
from contextlib import asynccontextmanager
import io
import json
import logging
import os
import re
import time
from PIL import Image
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from google import genai
from google.genai import types
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import (
    ALLOWED_ORIGINS,
    CONFIDENCE_THRESHOLD,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    MAX_UPLOAD_MB,
    RATE_LIMIT_REQUESTS,
    RATE_LIMIT_WINDOW_SECONDS,
    USE_MOCK,
)
from app.local_model import (
    LOCAL_MODEL_THRESHOLD,
    format_class_name,
    is_listed_crop,
    is_model_loaded,
    load_local_model,
    matches_crop,
    predict_with_local_model,
)
from app.schemas import Guidance, HealthResponse, PredictResponse

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    load_local_model()
    yield


app = FastAPI(title="Leaf Doctor API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    error_message = (
        exc.detail.get("error", str(exc.detail))
        if isinstance(exc.detail, dict)
        else exc.detail
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": error_message},
        headers=exc.headers,
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled server exception: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"error": "An internal server error occurred."},
    )


GEMINI_INSTRUCTION = (
    "You are a plant pathologist. Look at this photo. Identify the plant and "
    'its disease (or "healthy" if the leaf looks healthy). If the photo is not '
    'a plant leaf or is unclear, use "unknown" for both plant and disease. '
    'Return only JSON in this form: {"plant": "...", "disease": "...", '
    '"confidence": 0-100, "symptoms": [...], "treatment": [...], '
    '"prevention": [...]}. Keep each list to 2 to 3 short, simple sentences '
    "for a farmer."
)

GEMINI_TIMEOUT_SECONDS = 30
GUIDANCE_UNAVAILABLE_MESSAGE = "Guidance is unavailable right now."

MOCK_RESPONSE = {
    "disease": "Tomato_Early_blight",
    "display_name": "Tomato Early Blight",
    "confidence": 87.3,
    "status": "confident",
    "top_predictions": [],
    "guidance": {
        "symptoms": ["Dark concentric rings on older leaves"],
        "treatment": ["Remove infected leaves", "Apply copper-based fungicide"],
        "prevention": ["Water at the base of the plant", "Rotate crops yearly"],
    },
    "demo": True,
    "source": "demo",
    "guidance_available": True,
    "guidance_message": None,
}


def _create_genai_client(api_key: str) -> genai.Client:
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=GEMINI_TIMEOUT_SECONDS * 1000,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )


def call_gemini(api_key: str, image_bytes: bytes, content_type: str):
    client = _create_genai_client(api_key)
    return client.models.generate_content(
        model=GEMINI_MODEL,
        contents=[
            GEMINI_INSTRUCTION,
            types.Part.from_bytes(data=image_bytes, mime_type=content_type),
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
        ),
    )


def call_gemini_guidance(api_key: str, display_name: str):
    instruction = (
        f"You are a plant pathologist. A leaf has been diagnosed as "
        f'"{display_name}". Provide practical guidance for a farmer. '
        'Return only JSON in this form: {"symptoms": [...], '
        '"treatment": [...], "prevention": [...]}. Keep each list to '
        "2 to 3 short, simple sentences for a farmer."
    )
    client = _create_genai_client(api_key)
    return client.models.generate_content(
        model=GEMINI_MODEL,
        contents=[instruction],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
        ),
    )


def _get_configured_api_key() -> str:
    api_key = (GEMINI_API_KEY or "").strip()
    if not api_key or api_key.startswith("your_"):
        return ""
    return api_key


def parse_gemini_json(text: str) -> dict | None:
    if not text:
        return None
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned).strip()
    try:
        data = json.loads(cleaned)
        if isinstance(data, dict):
            return data
    except Exception:
        pass
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        try:
            data = json.loads(cleaned[start : end + 1])
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return None


def to_string_list(val) -> list[str]:
    if isinstance(val, list):
        return [str(item) for item in val if item is not None]
    if isinstance(val, str) and val.strip():
        return [val.strip()]
    return []


async def fetch_guidance_for_local_diagnosis(
    display_name: str,
) -> tuple[Guidance, bool, str | None]:
    """Fetch symptoms, treatment, and prevention from Gemini; degrade gracefully."""
    api_key = _get_configured_api_key()
    if not api_key:
        logger.warning(
            "Guidance unavailable for %s: GEMINI_API_KEY is not configured.",
            display_name,
        )
        return (
            Guidance(symptoms=[], treatment=[], prevention=[]),
            False,
            GUIDANCE_UNAVAILABLE_MESSAGE,
        )

    try:
        response = await asyncio.wait_for(
            asyncio.to_thread(call_gemini_guidance, api_key, display_name),
            timeout=GEMINI_TIMEOUT_SECONDS,
        )
        raw_text = response.text if response else ""
        parsed = parse_gemini_json(raw_text)
        if parsed is None:
            logger.warning(
                "Guidance unavailable for %s: could not parse Gemini JSON.",
                display_name,
            )
            return (
                Guidance(symptoms=[], treatment=[], prevention=[]),
                False,
                GUIDANCE_UNAVAILABLE_MESSAGE,
            )

        return (
            Guidance(
                symptoms=to_string_list(parsed.get("symptoms")),
                treatment=to_string_list(parsed.get("treatment")),
                prevention=to_string_list(parsed.get("prevention")),
            ),
            True,
            None,
        )
    except Exception:
        logger.exception("Failed to fetch Gemini guidance for %s", display_name)
        return (
            Guidance(symptoms=[], treatment=[], prevention=[]),
            False,
            GUIDANCE_UNAVAILABLE_MESSAGE,
        )


_rate_limit_hits: dict[str, deque[float]] = {}


def _get_client_ip(request: Request) -> str:
    forwarded_for = request.headers.get("x-forwarded-for", "")
    if forwarded_for:
        first_ip = forwarded_for.split(",")[0].strip()
        if first_ip:
            return first_ip
    return request.client.host if request.client else "unknown"


def _check_rate_limit(request: Request) -> None:
    if RATE_LIMIT_REQUESTS <= 0 or RATE_LIMIT_WINDOW_SECONDS <= 0:
        return
    now = time.monotonic()
    cutoff = now - RATE_LIMIT_WINDOW_SECONDS
    client_ip = _get_client_ip(request)

    bucket = _rate_limit_hits.get(client_ip)
    if bucket is None:
        bucket = deque()
        _rate_limit_hits[client_ip] = bucket

    while bucket and bucket[0] <= cutoff:
        bucket.popleft()

    if len(bucket) >= RATE_LIMIT_REQUESTS:
        retry_after = max(1, int(bucket[0] + RATE_LIMIT_WINDOW_SECONDS - now) + 1)
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a minute and try again.",
            headers={"Retry-After": str(retry_after)},
        )

    bucket.append(now)

    # Opportunistically prune empty buckets to keep memory bounded
    if len(_rate_limit_hits) > 1000:
        stale_ips = [
            ip for ip, hits in _rate_limit_hits.items() if not hits or hits[-1] <= cutoff
        ]
        for ip in stale_ips:
            _rate_limit_hits.pop(ip, None)


@app.get("/health", response_model=HealthResponse)
def health():
    return {"status": "ok", "model_loaded": is_model_loaded()}


@app.post("/predict", response_model=PredictResponse)
async def predict(
    request: Request,
    image: UploadFile | None = File(None),
    crop: str | None = Form(None),
):
    _check_rate_limit(request)

    # 1. Missing image field validation
    if image is None or not image.filename:
        raise HTTPException(
            status_code=400,
            detail="Please choose a photo of a leaf.",
        )

    # 2. Content type validation
    content_type = (
        image.content_type.split(";")[0].strip().lower()
        if image.content_type
        else ""
    )
    if content_type not in ["image/jpeg", "image/png"]:
        raise HTTPException(
            status_code=400,
            detail="Only JPG and PNG photos are supported.",
        )

    # 3. Read image bytes once and validate file size
    await image.seek(0)
    image_bytes = await image.read()
    if len(image_bytes) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail=f"The photo is too large. Please use one under {MAX_UPLOAD_MB} MB.",
        )

    # 4. Image integrity check using Pillow (operates on a separate BytesIO copy)
    try:
        img = Image.open(io.BytesIO(image_bytes))
        img.verify()
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="We could not read this image. Please try another photo.",
        )

    # 5. Return sample demo result only when USE_MOCK is explicitly "true"
    if USE_MOCK == "true":
        return MOCK_RESPONSE

    # 6. Try local MobileNetV3-Large model for listed crops
    if is_listed_crop(crop) and is_model_loaded():
        try:
            top_class, top_prob = await asyncio.to_thread(
                predict_with_local_model, image_bytes
            )
            logger.info(
                "Local model prediction for crop=%s: top_class=%s prob=%.4f",
                crop,
                top_class,
                top_prob,
            )
            if matches_crop(top_class, crop) and top_prob >= LOCAL_MODEL_THRESHOLD:
                disease, display_name = format_class_name(top_class, crop)
                confidence = round(top_prob * 100.0, 1)
                guidance, guidance_available, guidance_message = (
                    await fetch_guidance_for_local_diagnosis(display_name)
                )
                return PredictResponse(
                    disease=disease,
                    display_name=display_name,
                    confidence=confidence,
                    status="confident",
                    top_predictions=[],
                    guidance=guidance,
                    demo=False,
                    source="model",
                    guidance_available=guidance_available,
                    guidance_message=guidance_message,
                )
        except Exception:
            logger.exception(
                "Local model inference failed for crop=%s; falling back to Gemini",
                crop,
            )

    # 7. Ensure GEMINI_API_KEY is configured; otherwise return 503
    api_key = _get_configured_api_key()
    if not api_key:
        logger.error("Diagnosis service unavailable: GEMINI_API_KEY is not configured.")
        raise HTTPException(
            status_code=503,
            detail="Diagnosis service is unavailable. Please try again later.",
        )

    # 8. Send to Gemini flash vision model without blocking the event loop
    try:
        response = await asyncio.wait_for(
            asyncio.to_thread(call_gemini, api_key, image_bytes, content_type),
            timeout=GEMINI_TIMEOUT_SECONDS,
        )
    except (TimeoutError, asyncio.TimeoutError):
        logger.error(
            "Gemini API call timed out after %s seconds", GEMINI_TIMEOUT_SECONDS
        )
        raise HTTPException(
            status_code=504,
            detail="The diagnosis request took too long. Please try again.",
        )
    except Exception as exc:
        if getattr(exc, "code", None) == 504 or "DEADLINE_EXCEEDED" in str(exc):
            logger.error(
                "Gemini API call timed out (504 DEADLINE_EXCEEDED): %s", exc
            )
            raise HTTPException(
                status_code=504,
                detail="The diagnosis request took too long. Please try again.",
            )
        logger.exception("Gemini API error during diagnosis")
        raise HTTPException(
            status_code=503,
            detail="Diagnosis service is unavailable. Please try again later.",
        )

    # 9. Parse the JSON response
    try:
        raw_text = response.text if response else ""
    except Exception:
        raw_text = ""
    parsed = parse_gemini_json(raw_text)
    if parsed is None:
        disease = "unknown"
        display_name = "Unknown"
        confidence = 0.0
        status = "uncertain"
        symptoms = []
        treatment = []
        prevention = []
    else:
        plant = str(parsed.get("plant") or "").strip()
        disease_raw = str(parsed.get("disease") or "").strip()
        plant_known = bool(plant) and plant.lower() != "unknown"
        disease_known = bool(disease_raw) and disease_raw.lower() != "unknown"
        disease_label = (
            "Healthy" if disease_raw.lower() == "healthy" else disease_raw
        )

        if plant_known and disease_known:
            if re.match(rf"^{re.escape(plant)}\b", disease_raw, re.IGNORECASE):
                display_name = disease_label
            else:
                display_name = f"{plant} - {disease_label}"
            disease = re.sub(r"\s+", "_", display_name.replace(" - ", "_")).strip("_")
            is_unknown = False
        elif plant_known:
            disease = "unknown"
            display_name = f"{plant} - Unknown"
            is_unknown = True
        elif disease_known:
            disease = re.sub(r"\s+", "_", disease_label).strip("_")
            display_name = disease_label
            is_unknown = True
        else:
            disease = "unknown"
            display_name = "Unknown"
            is_unknown = True

        try:
            confidence = round(float(parsed.get("confidence", 0.0)), 1)
        except (TypeError, ValueError):
            confidence = 0.0
        confidence = max(0.0, min(100.0, confidence))

        threshold = float(os.getenv("CONFIDENCE_THRESHOLD", CONFIDENCE_THRESHOLD))
        if is_unknown or confidence < threshold:
            status = "uncertain"
        else:
            status = "confident"

        symptoms = to_string_list(parsed.get("symptoms"))
        treatment = to_string_list(parsed.get("treatment"))
        prevention = to_string_list(parsed.get("prevention"))

    return PredictResponse(
        disease=disease,
        display_name=display_name,
        confidence=confidence,
        status=status,
        top_predictions=[],
        guidance=Guidance(
            symptoms=symptoms,
            treatment=treatment,
            prevention=prevention,
        ),
        demo=False,
        source="gemini",
        guidance_available=True,
        guidance_message=None,
    )
