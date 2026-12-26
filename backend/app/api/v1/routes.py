import asyncio
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse

from app.core.security import enforce_rate_limit, verify_device_key, verify_operator_key
from app.models.schemas import (
    AIClassificationResult,
    AIClassifyRequest,
    AcknowledgeIn,
    DataOrigin,
    DeviceOut,
    EventIn,
    EventOut,
    GatewayStatusOut,
    HealthOut,
    NetworkStatusOut,
    ResolveIn,
    TelemetryIn,
    TestEventCreateIn,
)


def create_v1_router(get_service_fn: Any, get_start_time_fn: Any) -> APIRouter:
    router = APIRouter(dependencies=[Depends(enforce_rate_limit)])

    @router.get("/health", response_model=HealthOut, tags=["System"])
    async def health_check() -> HealthOut:
        svc = get_service_fn()
        uptime = (datetime.now(timezone.utc) - get_start_time_fn()).total_seconds()
        return HealthOut(
            status="ok",
            environment=svc.settings.safelink_env,
            storage_mode=svc.storage.mode,
            firebase_connected=svc.storage.firebase_connected,
            ai_model_status=svc.ai_service.status,
            timestamp=datetime.now(timezone.utc),
            uptime_seconds=round(uptime, 2),
        )

    @router.get("/devices", response_model=List[DeviceOut], tags=["Devices"])
    async def list_devices(_op: str = Depends(verify_operator_key)) -> List[DeviceOut]:
        return get_service_fn().list_devices()

    @router.get("/devices/{device_id}", response_model=DeviceOut, tags=["Devices"])
    async def get_device(
        device_id: str,
        _op: str = Depends(verify_operator_key),
    ) -> DeviceOut:
        device = get_service_fn().get_device(device_id)
        if not device:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Device not found")
        return device

    @router.post("/telemetry", tags=["Ingestion"])
    async def ingest_telemetry(
        payload: TelemetryIn,
        _key: str = Depends(verify_device_key),
    ) -> Dict[str, Any]:
        device, deduplicated = get_service_fn().ingest_telemetry(payload)
        return {"status": "ok", "deduplicated": deduplicated, "device": device}

    @router.post("/events", tags=["Events"])
    async def ingest_event(
        payload: EventIn,
        _key: str = Depends(verify_device_key),
    ) -> Dict[str, Any]:
        event, deduplicated = get_service_fn().ingest_event(payload)
        return {"status": "ok", "deduplicated": deduplicated, "event": event}

    @router.post("/events/test", response_model=EventOut, tags=["Events"])
    async def create_test_event(
        payload: TestEventCreateIn,
        _op: str = Depends(verify_operator_key),
    ) -> EventOut:
        return get_service_fn().create_test_event(payload)

    @router.get("/events", response_model=List[EventOut], tags=["Events"])
    async def list_events(
        data_origin: Optional[DataOrigin] = Query(default=None),
        device_id: Optional[str] = Query(default=None),
        _op: str = Depends(verify_operator_key),
    ) -> List[EventOut]:
        return get_service_fn().list_events(data_origin=data_origin, device_id=device_id)

    @router.get("/events/{event_id}", response_model=EventOut, tags=["Events"])
    async def get_event(
        event_id: str,
        _op: str = Depends(verify_operator_key),
    ) -> EventOut:
        event = get_service_fn().get_event(event_id)
        if not event:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
        return event

    @router.post("/events/{event_id}/resolve", response_model=EventOut, tags=["Events"])
    async def resolve_event(
        event_id: str,
        payload: ResolveIn,
        _op: str = Depends(verify_operator_key),
    ) -> EventOut:
        event = get_service_fn().resolve_event(event_id, payload)
        if not event:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
        return event

    @router.post("/events/{event_id}/acknowledge", response_model=EventOut, tags=["Events"])
    async def acknowledge_event(
        event_id: str,
        payload: AcknowledgeIn,
        _op: str = Depends(verify_operator_key),
    ) -> EventOut:
        event = get_service_fn().acknowledge_event(event_id, payload)
        if not event:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
        return event

    @router.post("/events/{event_id}/resolve", response_model=EventOut, tags=["Events"])
    async def resolve_event(
        event_id: str,
        payload: ResolveIn,
        _op: str = Depends(verify_operator_key),
    ) -> EventOut:
        event = get_service_fn().resolve_event(event_id, payload)
        if not event:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
        return event

    @router.get("/gateway/status", response_model=List[GatewayStatusOut], tags=["Network"])
    async def gateway_status(
        _op: str = Depends(verify_operator_key),
    ) -> List[GatewayStatusOut]:
        return get_service_fn().get_gateway_status()

    @router.get("/network/status", response_model=NetworkStatusOut, tags=["Network"])
    async def network_status(
        _op: str = Depends(verify_operator_key),
    ) -> NetworkStatusOut:
        return get_service_fn().get_network_status()

    @router.get("/logs", tags=["System"])
    async def get_logs(
        limit: int = Query(default=50, ge=1, le=200),
        _op: str = Depends(verify_operator_key),
    ) -> List[Dict[str, Any]]:
        return get_service_fn().get_logs(limit=limit)

    @router.get("/gps/trail", tags=["Network"])
    async def get_gps_trails(
        data_origin: Optional[DataOrigin] = Query(default=None),
        _op: str = Depends(verify_operator_key),
    ) -> Dict[str, List[Dict[str, Any]]]:
        return get_service_fn().get_gps_trails(data_origin=data_origin)

    @router.get("/stream", tags=["System"])
    async def stream_updates(
        request: Request,
        _op: str = Depends(verify_operator_key),
    ) -> StreamingResponse:
        async def event_generator():
            svc = get_service_fn()
            last_rev = -1
            while True:
                if await request.is_disconnected():
                    break
                if svc.revision != last_rev:
                    last_rev = svc.revision
                    yield f"data: {json.dumps({'revision': last_rev})}\n\n"
                await asyncio.sleep(0.5)

        return StreamingResponse(event_generator(), media_type="text/event-stream")

    @router.post("/ai/classify", response_model=AIClassificationResult, tags=["AI"])
    async def classify_motion(payload: AIClassifyRequest) -> AIClassificationResult:
        return get_service_fn().ai_service.classify(payload.acceleration, payload.gyroscope)

    return router
