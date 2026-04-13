import base64
import io
import os
from typing import Optional

import modal

app = modal.App("goseekgo-clip")

clip_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "torch",
        "transformers",
        "Pillow",
        "fastapi[standard]",
        "httpx",
    )
    .run_commands(
        "python -c \""
        "from transformers import CLIPModel, CLIPProcessor; "
        "CLIPModel.from_pretrained('openai/clip-vit-base-patch32'); "
        "CLIPProcessor.from_pretrained('openai/clip-vit-base-patch32'); "
        "print('Model cached')"
        "\""
    )
)


@app.function(
    image=clip_image,
    gpu="T4",
    container_idle_timeout=300,
    keep_warm=1,
    secrets=[modal.Secret.from_name("goseekgo-clip-secret")],
)
@modal.asgi_app()
def serve():
    import torch
    import torch.nn.functional as F
    from fastapi import FastAPI, HTTPException, Request, Security
    from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
    from PIL import Image
    from pydantic import BaseModel
    from transformers import CLIPModel, CLIPProcessor

    # Load model once per container start (weights pre-baked into image).
    processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
    model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
    model.eval()

    api_key = os.environ.get("API_KEY", "")
    security = HTTPBearer(auto_error=False)
    web_app = FastAPI()

    def verify_token(credentials: Optional[HTTPAuthorizationCredentials] = Security(security)):
        if api_key and (credentials is None or credentials.credentials != api_key):
            raise HTTPException(status_code=401, detail="Unauthorized")

    def embed(image: Image.Image) -> torch.Tensor:
        inputs = processor(images=image, return_tensors="pt")
        if torch.cuda.is_available():
            inputs = {k: v.cuda() for k, v in inputs.items()}
            model.cuda()
        with torch.no_grad():
            outputs = model.vision_model(pixel_values=inputs["pixel_values"])
            features = model.visual_projection(outputs.pooler_output)
        return F.normalize(features.cpu(), dim=-1)

    class CompareB64Request(BaseModel):
        reference_embedding: list[float]
        submission_b64: str

    class CompareRequest(BaseModel):
        reference_url: str
        submission_url: str

    class SimilarityResponse(BaseModel):
        similarity: float
        reference_embedding: Optional[list[float]] = None

    @web_app.get("/health")
    def health():
        return {"status": "ok", "model": "openai/clip-vit-base-patch32", "ready": True}

    @web_app.post("/compare-with-embedding-b64", response_model=SimilarityResponse)
    def compare_b64(request: CompareB64Request, _=Security(verify_token)):
        try:
            image_bytes = base64.b64decode(request.submission_b64)
            image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to decode image: {e}")
        sub_emb = embed(image)
        ref_tensor = torch.tensor(request.reference_embedding).unsqueeze(0)
        similarity = (ref_tensor @ sub_emb.T).item()
        return SimilarityResponse(similarity=float(similarity))

    @web_app.post("/compare", response_model=SimilarityResponse)
    async def compare(request: CompareRequest, _=Security(verify_token)):
        import asyncio
        import httpx

        async def fetch(url: str) -> bytes:
            async with httpx.AsyncClient(timeout=30) as client:
                r = await client.get(url)
                r.raise_for_status()
                return r.content

        try:
            ref_bytes, sub_bytes = await asyncio.gather(
                fetch(request.reference_url),
                fetch(request.submission_url),
            )
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to fetch images: {e}")

        ref_image = Image.open(io.BytesIO(ref_bytes)).convert("RGB")
        sub_image = Image.open(io.BytesIO(sub_bytes)).convert("RGB")
        ref_emb = embed(ref_image)
        sub_emb = embed(sub_image)
        similarity = (ref_emb @ sub_emb.T).item()
        return SimilarityResponse(
            similarity=float(similarity),
            reference_embedding=ref_emb.squeeze().tolist(),
        )

    return web_app
