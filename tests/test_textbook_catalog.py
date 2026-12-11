from pathlib import Path

from fastapi.testclient import TestClient

import server
from src.textbook_catalog import textbook_catalog


def test_catalog_reconciles_actual_index_without_exposing_passages():
    subjects, available = textbook_catalog(Path(server.DATA_DIR))
    assert available
    assert [sum(item["chunks"] for item in row["documents"]) for row in subjects] == [3586, 1489, 107, 105]
    assert [sum(item["indexed_pages"] for item in row["documents"]) for row in subjects] == [1245, 525, 38, 35]
    assert sum(len(row["documents"]) for row in subjects) == 5
    assert all("text" not in item for row in subjects for item in row["documents"])


def test_catalog_reports_disabled_profile_and_missing_index(monkeypatch, tmp_path):
    monkeypatch.setattr(server, "DATA_DIR", tmp_path)
    monkeypatch.setenv("EDUPULSE_ENABLE_AI", "0")
    with TestClient(server.app) as client:
        data = client.get("/api/rag/capabilities").json()
        assert client.post("/api/rag/ask", json={"question": "Sample"}).status_code == 503
    assert data["generation_enabled"] is False and data["index_available"] is False
    assert "first-edition" in data["subjects"][2]["scope"]
