from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.routes import create_v1_router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.services.ai_service import BackendAIService
from app.services.event_service import SafeLinkService
from app.services.firebase_service import StorageBackend

settings = get_settings()
settings.validate_production_secrets()
logger = configure_logging(settings.safelink_log_level)

_start_time = datetime.now(timezone.utc)
_storage = StorageBackend(settings)
_ai_service = BackendAIService()
_service = SafeLinkService(_storage, _ai_service, settings)


def get_service() -> SafeLinkService:
    return _service


def get_start_time() -> datetime:
    return _start_time


app = FastAPI(
    title="SafeLink AI API",
    description="Intelligent Accident Detection & Emergency Response Network Backend",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(
    create_v1_router(get_service, get_start_time),
    prefix=settings.safelink_api_prefix,
)


@app.get("/", tags=["Root"])
async def root() -> dict:
    return {
        "service": "SafeLink AI Backend",
        "docs": "/docs",
        "health": f"{settings.safelink_api_prefix}/health",
    }
