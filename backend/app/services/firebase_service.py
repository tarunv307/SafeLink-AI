import json
import logging
import os
from threading import Lock
from typing import Any, Dict, List, Optional

from app.core.config import Settings

logger = logging.getLogger("safelink.storage")

try:
    import firebase_admin
    from firebase_admin import credentials, db as firebase_db

    FIREBASE_SDK_AVAILABLE = True
except ImportError:
    firebase_admin = None  # type: ignore
    credentials = None  # type: ignore
    firebase_db = None  # type: ignore
    FIREBASE_SDK_AVAILABLE = False


class StorageBackend:
    """Abstraction over Firebase Realtime Database with a strict in-memory local store for dev/testing."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.mode = settings.safelink_storage_mode.lower()
        self.firebase_connected = False
        self._lock = Lock()
        self._local: Dict[str, Dict[str, Any]] = {
            "devices": {},
            "telemetry": {},
            "events": {},
            "gateways": {},
            "dedup": {},
            "gps_trail": {},
            "logs": [],
        }

        if self.mode == "firebase":
            self._init_firebase()

    def _init_firebase(self) -> None:
        if not FIREBASE_SDK_AVAILABLE:
            logger.warning("firebase-admin package is not installed; falling back to local memory store.")
            self.mode = "local"
            return

        if not self.settings.firebase_database_url:
            logger.warning("FIREBASE_DATABASE_URL not set; falling back to local memory store.")
            self.mode = "local"
            return

        try:
            if not firebase_admin._apps:
                cred = None
                if self.settings.firebase_service_account_json:
                    info = json.loads(self.settings.firebase_service_account_json)
                    cred = credentials.Certificate(info)
                elif self.settings.google_application_credentials and os.path.exists(
                    self.settings.google_application_credentials
                ):
                    cred = credentials.Certificate(self.settings.google_application_credentials)
                else:
                    cred = credentials.ApplicationDefault()

                firebase_admin.initialize_app(
                    cred, {"databaseURL": self.settings.firebase_database_url}
                )
            self.firebase_connected = True
            logger.info("Firebase Realtime Database connected.")
        except Exception as exc:
            logger.error("Failed to initialize Firebase Admin SDK: %s", exc)
            self.mode = "local"
            self.firebase_connected = False

    def reset_local(self) -> None:
        with self._lock:
            self._local = {
                "devices": {},
                "telemetry": {},
                "events": {},
                "gateways": {},
                "dedup": {},
                "gps_trail": {},
                "logs": [],
            }

    def get_collection(self, name: str) -> Dict[str, Any]:
        if self.mode == "firebase" and self.firebase_connected:
            data = firebase_db.reference(name).get()
            return data if isinstance(data, dict) else {}
        with self._lock:
            val = self._local.get(name, {})
            return dict(val) if isinstance(val, dict) else {}

    def get_item(self, collection: str, key: str) -> Optional[Dict[str, Any]]:
        if self.mode == "firebase" and self.firebase_connected:
            data = firebase_db.reference(f"{collection}/{key}").get()
            return data if isinstance(data, dict) else None
        with self._lock:
            item = self._local.get(collection, {}).get(key)
            return dict(item) if isinstance(item, dict) else None

    def set_item(self, collection: str, key: str, value: Dict[str, Any]) -> None:
        if self.mode == "firebase" and self.firebase_connected:
            firebase_db.reference(f"{collection}/{key}").set(value)
            return
        with self._lock:
            self._local.setdefault(collection, {})[key] = value

    def update_item(self, collection: str, key: str, updates: Dict[str, Any]) -> None:
        if self.mode == "firebase" and self.firebase_connected:
            firebase_db.reference(f"{collection}/{key}").update(updates)
            return
        with self._lock:
            existing = self._local.setdefault(collection, {}).get(key, {})
            if isinstance(existing, dict):
                existing.update(updates)
                self._local[collection][key] = existing

    def append_log(self, entry: Dict[str, Any]) -> None:
        if self.mode == "firebase" and self.firebase_connected:
            firebase_db.reference("logs").push(entry)
            return
        with self._lock:
            logs: List[Dict[str, Any]] = self._local.setdefault("logs", [])
            logs.append(entry)
            if len(logs) > 200:
                del logs[:-200]

    def get_logs(self, limit: int = 50) -> List[Dict[str, Any]]:
        if self.mode == "firebase" and self.firebase_connected:
            data = firebase_db.reference("logs").order_by_key().limit_to_last(limit).get()
            if isinstance(data, dict):
                return list(reversed(list(data.values())))
            return []
        with self._lock:
            logs = self._local.get("logs", [])
            return list(reversed(logs[-limit:]))
