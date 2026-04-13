import asyncio
import base64
import io
import logging
import os
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from typing import Optional

import httpx
import torch
import torch.nn.functional as F
from fastapi import FastAPI, HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from PIL import Image
from pydantic import BaseModel
from transformers import CLIPModel, CLIPProcessor

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

MODEL_NAME = "openai/clip-vit-base-patch32"
model: Optional[CLIPModel] = None
processor: Optional[CLIPProcessor] = None
executor = ThreadPoolExecutor(max_workers=2)

security = HTTPBearer(auto_error=False)


def verify_token(credentials: Optional[HTTPAuthorizationCredentials] = Security(security)):
    api_key = os.environ.get("API_KEY", "")
    if not api_key:
        return  # No key configured — allow all (dev mode)
    if credentials is None or credentials.credentials != api_key:
        raise HTTPException(status_code=401, detail="Unauthorized")


@asynccontextmanager
async def lifespan(app: FastAPI):
    global model, processor
    logger.info(f"Loading CLIP model: {MODEL_NAME}")
    processor = CLIPProcessor.from_pretrained(MODEL_NAME)
    model = CLIPModel.from_pretrained(MODEL_NAME)
    model.eval()
    logger.info("CLIP model ready")
    yield
    model = None
    processor = None


app = FastAPI(lifespan=lifespan)


class CompareRequest(BaseModel):
    reference_url: str
    submission_url: str


class CompareResponse(BaseModel):
    similarity: float
    reference_embedding: list[float] | None = None


class EmbedRequest(BaseModel):
    image_url: str


class EmbedResponse(BaseModel):
    embedding: list[float]


class CompareWithEmbeddingRequest(BaseModel):
    reference_embedding: list[float]
    submission_url: str


class CompareWithEmbeddingB64Request(BaseModel):
    reference_embedding: list[float]
    submission_b64: str  # base64-encoded image bytes


async def fetch_image(url: str) -> Image.Image:
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(url)
        response.raise_for_status()
    return Image.open(io.BytesIO(response.content)).convert("RGB")


def embed(image: Image.Image) -> torch.Tensor:
    inputs = processor(images=image, return_tensors="pt")
    with torch.no_grad():
        outputs = model.vision_model(pixel_values=inputs["pixel_values"])
        features = model.visual_projection(outputs.pooler_output)
    return F.normalize(features, dim=-1)


@app.get("/health")
async def health():
    return {"status": "ok", "model": MODEL_NAME, "ready": model is not None}


@app.post("/embed", response_model=EmbedResponse)
async def embed_image(
    request: EmbedRequest,
    _: None = Security(verify_token),
):
    if model is None or processor is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    try:
        image = await fetch_image(request.image_url)
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to fetch image: {e}")
    loop = asyncio.get_event_loop()
    emb = await loop.run_in_executor(executor, embed, image)
    return EmbedResponse(embedding=emb.squeeze().tolist())


@app.post("/compare-with-embedding", response_model=CompareResponse)
async def compare_with_embedding(
    request: CompareWithEmbeddingRequest,
    _: None = Security(verify_token),
):
    if model is None or processor is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    try:
        sub_image = await fetch_image(request.submission_url)
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to fetch image: {e}")
    loop = asyncio.get_event_loop()
    sub_emb = await loop.run_in_executor(executor, embed, sub_image)
    ref_tensor = torch.tensor(request.reference_embedding).unsqueeze(0)
    similarity = (ref_tensor @ sub_emb.T).item()
    logger.info(f"Similarity (cached ref): {similarity:.4f}")
    return CompareResponse(similarity=float(similarity))


@app.post("/compare-with-embedding-b64", response_model=CompareResponse)
async def compare_with_embedding_b64(
    request: CompareWithEmbeddingB64Request,
    _: None = Security(verify_token),
):
    if model is None or processor is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    try:
        image_bytes = base64.b64decode(request.submission_b64)
        sub_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to decode image: {e}")
    loop = asyncio.get_event_loop()
    sub_emb = await loop.run_in_executor(executor, embed, sub_image)
    ref_tensor = torch.tensor(request.reference_embedding).unsqueeze(0)
    similarity = (ref_tensor @ sub_emb.T).item()
    logger.info(f"Similarity (b64, cached ref): {similarity:.4f}")
    return CompareResponse(similarity=float(similarity))


@app.post("/compare", response_model=CompareResponse)
async def compare(
    request: CompareRequest,
    _: None = Security(verify_token),
):
    if model is None or processor is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    try:
        ref_image, sub_image = await asyncio.gather(
            fetch_image(request.reference_url),
            fetch_image(request.submission_url),
        )
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Failed to fetch images: {e}")

    loop = asyncio.get_event_loop()
    ref_emb, sub_emb = await asyncio.gather(
        loop.run_in_executor(executor, embed, ref_image),
        loop.run_in_executor(executor, embed, sub_image),
    )
    similarity = (ref_emb @ sub_emb.T).item()
    logger.info(f"Similarity: {similarity:.4f}")
    return CompareResponse(similarity=float(similarity), reference_embedding=ref_emb.squeeze().tolist())
