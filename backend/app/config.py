"""Конфигурација од environment променливи."""
import os
from pathlib import Path

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./medcontour.db")
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./uploads")).resolve()
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")]
PATIENT_HASH_SALT = os.getenv("PATIENT_HASH_SALT", "dev-salt")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "1024"))
SEGMENT_WAIT_SECONDS = float(os.getenv("SEGMENT_WAIT_SECONDS", "10"))
USE_MOCK_AI = os.getenv("USE_MOCK_AI", "false").lower() == "true"
REPO_ROOT = Path(__file__).resolve().parents[2]
