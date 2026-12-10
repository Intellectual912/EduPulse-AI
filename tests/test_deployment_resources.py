import json

import pandas as pd
import pytest
from fastapi.testclient import TestClient

import server
from src import cn_diagnostic_service


@pytest.fixture
def deployment(tmp_path, monkeypatch):
    cutoff = tmp_path / "cutoff_diagnostics.csv"
    concepts = tmp_path / "cn_concept_catalog.json"
    questions = tmp_path / "cn_diagnostic_questions.json"
    monkeypatch.setattr(server, "DATA_DIR", tmp_path)
    monkeypatch.setattr(server, "CUTOFF_DIAGNOSTICS_PATH", cutoff)
    monkeypatch.setattr(cn_diagnostic_service, "CONCEPT_CATALOG_PATH", concepts)
    monkeypatch.setattr(cn_diagnostic_service, "QUESTION_BANK_PATH", questions)
    monkeypatch.setattr(server, "DATA", {
        "df": pd.DataFrame({"id_student": [1]}),
        "manifest": {"feature_columns": ["studied_credits"]},
        "cutoff": [],
    })
    monkeypatch.setattr(server, "CN_SESSIONS", server.SessionStore())
    monkeypatch.delenv("EDUPULSE_ENABLE_ENROLMENTS", raising=False)
    monkeypatch.delenv("EDUPULSE_ENABLE_AI", raising=False)
    with TestClient(server.app) as client:
        yield client, cutoff, concepts, questions


def test_health_preserves_core_fields_and_reports_missing_deployment_resources(deployment):
    client, _, _, _ = deployment

    response = client.get("/api/health")

    assert response.status_code == 200
    data = response.json()
    availability = data.pop("resource_availability")
    assert data == {
        "status": "online",
        "service": "EduPulse-AI Dev Server",
        "dataset_rows": 1,
        "cutoff_day": 28,
        "features_count": 1,
        "access_configuration": {
            "individual_enrolments_enabled": False, "ai_generation_enabled": False,
        },
    }
    assert availability["cutoff_diagnostics"] == {"file_present": False, "table_loaded": False}
    assert availability["cutoff_diagnostics_v2"] == {"file_present": False, "table_loaded": False}
    assert availability["cn_diagnostics"] == {"concept_catalog_present": False, "question_bank_present": False}
    assert availability["rag_index"] == {"chunks_present": False, "embeddings_present": False}
    assert client.get("/api/cutoff-diagnostics").json()["table"] == []


def test_corrected_cutoff_is_additive_and_serializes_undefined_values(deployment):
    client, legacy, _, _ = deployment
    legacy.write_text("cutoff_day,pct_enrolments_with_ge1_graded\n28,62.8\n", encoding="utf-8")
    corrected = legacy.with_name("cutoff_diagnostics_v2.csv")
    corrected.write_text(
        "cutoff_day,eligible_enrolments,eligible_with_recorded_grade,pct_eligible_with_recorded_grade\n"
        "14,0,0,\n28,27522,20067,72.9126\n",
        encoding="utf-8",
    )
    server.load_data()
    result = client.get("/api/cutoff-diagnostics").json()
    assert result["table"] == [{"cutoff_day": 28, "pct_enrolments_with_ge1_graded": 62.8}]
    assert result["corrected"]["version"] == 2
    assert result["corrected"]["table"][0]["pct_eligible_with_recorded_grade"] is None
    assert result["corrected"]["table"][1]["pct_eligible_with_recorded_grade"] == 72.9126
    health = client.get("/api/health").json()
    assert health["resource_availability"]["cutoff_diagnostics_v2"] == {
        "file_present": True, "table_loaded": True,
    }


def test_health_distinguishes_cutoff_file_presence_from_loaded_rows(deployment):
    client, cutoff, _, _ = deployment
    cutoff.write_text("cutoff_day,cohort_after_exclusions\n28,10\n", encoding="utf-8")

    before = client.get("/api/health").json()["resource_availability"]["cutoff_diagnostics"]
    assert before == {"file_present": True, "table_loaded": False}

    server.load_data()

    after = client.get("/api/health").json()["resource_availability"]["cutoff_diagnostics"]
    assert after == {"file_present": True, "table_loaded": True}
    assert client.get("/api/cutoff-diagnostics").json()["table"] == [
        {"cutoff_day": 28, "cohort_after_exclusions": 10}
    ]


@pytest.mark.parametrize(("module", "has_concepts", "has_questions"), [
    (1, False, False),
    (2, False, True),
    (1, True, False),
])
def test_missing_cn_file_returns_service_unavailable(deployment, module, has_concepts, has_questions):
    client, _, concepts, questions = deployment
    if has_concepts:
        concepts.write_text('{"concepts": []}', encoding="utf-8")
    if has_questions:
        questions.write_text('{"questions": []}', encoding="utf-8")

    response = client.post("/api/cn-knowledge-tracing/sessions", json={"module": module})

    assert response.status_code == 503
    assert response.json() == {"detail": "Computer Networks diagnostic resources are unavailable."}
    inventory = client.get("/api/cn-knowledge-tracing/modules")
    assert inventory.status_code == 503
    assert inventory.json() == response.json()
    assert len(server.CN_SESSIONS) == 0
    assert client.get("/api/health").json()["resource_availability"]["cn_diagnostics"] == {
        "concept_catalog_present": has_concepts,
        "question_bank_present": has_questions,
    }


@pytest.mark.parametrize("module", [1, 2, 3, 4, 5])
def test_cn_session_can_start_with_supplied_files(deployment, module):
    client, _, concepts, questions = deployment
    concepts.write_text(json.dumps({"concepts": [
        {"concept_id": "fixture", "concept_name": "Fixture concept", "module": module},
    ]}), encoding="utf-8")
    questions.write_text(json.dumps({"questions": [
        {"question_id": f"fixture-{index}", "concept_id": "fixture", "question": "Fixture question",
         "options": {"A": "Fixture answer"}, "correct_option": "A"}
        for index in range(1, module + 1)
    ]}), encoding="utf-8")

    inventory = client.get("/api/cn-knowledge-tracing/modules")
    assert inventory.status_code == 200
    assert inventory.json() == {"modules": [
        {"module": module, "concept_count": 1, "question_count": module},
    ]}

    response = client.post("/api/cn-knowledge-tracing/sessions", json={"module": module})

    assert response.status_code == 200
    assert response.json()["module"] == module
    assert len(response.json()["questions"]) == module
    assert response.json()["questions"][0]["question_id"] == "fixture-1"
    assert "correct_option" not in response.json()["questions"][0]


def test_unreadable_cn_content_releases_the_session_reservation(deployment):
    client, _, concepts, questions = deployment
    concepts.write_text('{"concepts": []}', encoding="utf-8")
    questions.write_text("malformed fixture JSON", encoding="utf-8")

    response = client.post("/api/cn-knowledge-tracing/sessions", json={"module": 1})
    assert response.status_code == 503
    assert response.json() == {"detail": "Computer Networks diagnostic resources are unavailable."}
    assert len(server.CN_SESSIONS) == 0
