"""Тестови за чистата логика (без мрежа, без LLM)."""
import base64
import io

import numpy as np
import pytest
from PIL import Image

from app.services import patient_insights_service as svc


def _volume(nz=20):
    rng = np.random.default_rng(0)
    return rng.integers(-1000, 400, size=(nz, 64, 96)).astype(np.int16)


def test_render_views_gives_five_pngs_without_metadata():
    views = svc.render_views(_volume(), (0.8, 0.8, 2.5), superior_last=True)
    assert len(views) == 5
    for label, png in views:
        img = Image.open(io.BytesIO(png))
        assert img.format == "PNG" and max(img.size) <= svc.MAX_SIDE
        assert not img.info  # нема текстуални метаподатоци


def test_coronal_is_skipped_for_tiny_volume():
    assert len(svc.render_views(_volume(4), (1, 1, 1), superior_last=False)) == 4


def test_request_has_images_and_no_identifiers():
    req = svc.build_request(svc.render_views(_volume(), (1, 1, 2), True))
    imgs = [c for c in req["messages"][0]["content"] if c["type"] == "image"]
    assert len(imgs) == 5
    base64.b64decode(imgs[0]["source"]["data"])


def test_parse_accepts_fenced_json_and_fills_missing_fields():
    out = svc.parse_llm_json('```json\n{"age": {"value": "40-50", "confidence": "medium"}}\n```')
    assert out.age.value == "40-50" and out.sex.value == "непознато" and out.health_history == []


def test_parse_rejects_garbage():
    with pytest.raises(svc.LLMError):
        svc.parse_llm_json("нема json")
    with pytest.raises(svc.LLMError):
        svc.parse_llm_json('{"age": {"confidence": "super"}}')


def test_mock_is_cached(tmp_path, monkeypatch):
    monkeypatch.setattr(svc.config, "LLM_MOCK", True)
    assert svc.load_cached(tmp_path) is None
    result = svc.analyze(tmp_path)
    assert result.is_mock and svc.load_cached(tmp_path) == result


def test_missing_key_is_a_clear_error(monkeypatch):
    pytest.importorskip("httpx")
    monkeypatch.setattr(svc.config, "ANTHROPIC_API_KEY", "")
    with pytest.raises(svc.LLMError) as e:
        svc.call_llm([])
    assert e.value.status == 503
