"""Влезна точка: CORS, табели и регистрација на рутерите."""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import config
from .database import Base, engine
from .routers import contours, insights, scans, segmentation
from .services import segmentation_service

import base64, os, secrets
from fastapi import Request, Response
from fastapi.staticfiles import StaticFiles


@asynccontextmanager
async def lifespan(_app: FastAPI):
    config.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(engine)
    segmentation_service.fail_interrupted_jobs()
    yield


app = FastAPI(title="MedContour AI (хакатон прототип, не за клиничка употреба)", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)
for module in (scans, segmentation, contours, insights):
    app.include_router(module.router)

@app.middleware("http")
async def password(request: Request, call_next):
    ok = "Basic " + base64.b64encode(f"demo:{os.environ['DEMO_PASSWORD']}".encode()).decode()
    if not secrets.compare_digest(request.headers.get("authorization", "").encode(), ok.encode()):
        return Response(status_code=401, headers={"WWW-Authenticate": "Basic"})
    return await call_next(request)

app.mount("/", StaticFiles(directory=config.REPO_ROOT / "frontend" / "dist", html=True), name="web")