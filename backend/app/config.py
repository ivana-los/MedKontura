"""Конфигурација од environment променливи."""
import os
from pathlib import Path


def _load_env_file() -> None:
    """Го чита backend/.env сам (без разлика како е стартуван серверот).
    Веќе поставени environment променливи имаат предност."""
    path = Path(__file__).resolve().parents[1] / ".env"
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        os.environ.setdefault(key.strip(), value)


_load_env_file()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./medcontour.db")
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "./uploads")).resolve()
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")]
PATIENT_HASH_SALT = os.getenv("PATIENT_HASH_SALT", "dev-salt")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "1024"))
SEGMENT_WAIT_SECONDS = float(os.getenv("SEGMENT_WAIT_SECONDS", "10"))
USE_MOCK_AI = os.getenv("USE_MOCK_AI", "false").lower() == "true"
REPO_ROOT = Path(__file__).resolve().parents[2]

# --- LLM анализа на пациентот (слика од CT -> проценети карактеристики) ---
# LLM_PROVIDER: "openai" = OpenAI-компатибилен API (LiteLLM proxy), "anthropic" = Anthropic Messages API
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai" if os.getenv("LLM_BASE_URL") else "anthropic").lower()
LLM_API_KEY = os.getenv("LLM_API_KEY") or os.getenv("ANTHROPIC_API_KEY", "")
LLM_BASE_URL = os.getenv("LLM_BASE_URL", "").rstrip("/")  # пр. http://litellm.example:4000
LLM_MODEL = os.getenv("LLM_MODEL", "claude-sonnet-5-5")
LLM_API_URL = os.getenv("LLM_API_URL", "https://api.anthropic.com/v1/messages")
LLM_TIMEOUT_SECONDS = float(os.getenv("LLM_TIMEOUT_SECONDS", "90"))
# true = лажен одговор без повик до LLM (за развој на frontend)
LLM_MOCK = os.getenv("LLM_MOCK", "false").lower() == "true"
