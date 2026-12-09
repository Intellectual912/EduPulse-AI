from asyncio import CancelledError
from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
from fastapi.testclient import TestClient

import server
from src import rag_gemini
from src.runtime_limits import CapacityExceeded, GenerationBudget, SessionStore


CN = "/api/cn-knowledge-tracing"


class Clock:
    now = 0

    def __call__(self):
        return self.now


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("EDUPULSE_ENABLE_ENROLMENTS", raising=False)
    monkeypatch.delenv("EDUPULSE_ENABLE_AI", raising=False)
    monkeypatch.setattr(server, "AI_BUDGET", GenerationBudget())
    with TestClient(server.app) as test_client:
        yield test_client


def test_release_defaults_keep_aggregate_data_without_exposing_enrolments_or_enabling_ai(client, monkeypatch):
    def unexpected(**kwargs):
        pytest.fail("Disabled generation reached the provider gateway")

    monkeypatch.setattr(rag_gemini, "ask_question", unexpected)
    for path in ("/api/students", "/api/student/6516", "/api/model-predict/6516", "/api/lstm-predict/6516"):
        response = client.get(path)
        assert response.status_code == 503
        assert response.headers["Cache-Control"] == "no-store"
    assert client.post("/api/rag/ask", json={"question": "What is TCP?"}).status_code == 503
    assert client.get("/api/overview").status_code == 200


def test_www_has_no_cross_origin_access_or_implicit_private_directory_mount(client):
    response = client.get("/api/health", headers={"Origin": "https://unrelated.example"})
    assert "access-control-allow-origin" not in response.headers
    preflight = client.options("/api/rag/ask", headers={
        "Origin": "https://unrelated.example",
        "Access-Control-Request-Method": "POST",
    })
    assert "access-control-allow-origin" not in preflight.headers
    for path in ("/.env", "/data/processed/student_features.csv", "/models/risk_classifier.joblib"):
        assert client.head(path).status_code == 404


def test_search_treats_special_characters_literally_and_limits_records(client, monkeypatch):
    monkeypatch.setenv("EDUPULSE_ENABLE_ENROLMENTS", "1")
    for search in ("[", "."):
        response = client.get("/api/students", params={"search": search})
        assert response.status_code == 200
        assert response.json()["total"] == 0
    detail = client.get("/api/student/6516", params={"module": "AAA", "presentation": "2014J"})
    assert detail.status_code == 200
    assert set(detail.json()["student"]) == set(server.STUDENT_DETAIL_FIELDS)
    assert "disability" not in detail.json()["student"]
    assert client.get("/api/students", params={"search": "1" * 33}).status_code == 422


def test_api_rejects_oversized_bodies_and_does_not_echo_invalid_input(client, monkeypatch):
    monkeypatch.setenv("EDUPULSE_ENABLE_AI", "1")
    assert client.post("/api/rag/ask", json={"question": "x" * 17000}).status_code == 413
    chunks = iter([b'{"question":"', b"x" * 9000, b"x" * 9000, b'"}'])
    assert client.post("/api/rag/ask", content=chunks, headers={"Content-Type": "application/json"}).status_code == 413
    oversized = b'{"question":"' + b"x" * 17000 + b'"}'
    response = client.post("/api/rag/ask", content=oversized, headers={
        "Content-Type": "application/json", "Content-Length": "20",
    })
    assert response.status_code == 413
    response = client.post("/api/rag/ask", json={"question": "fixture-marker" * 200})
    assert response.status_code == 422
    assert "fixture-marker" not in response.text
    response = client.post("/api/knowledge-tracing/demo", json={"responses": [True] * 201})
    assert response.status_code == 400


def test_validation_does_not_reflect_unknown_field_names(client, monkeypatch):
    store = SessionStore()
    key, _ = store.create(object)
    monkeypatch.setattr(server, "CN_SESSIONS", store)
    response = client.post(f"{CN}/sessions/{key}/study-plan", json={
        "study_date": "2026-12-18",
        "available_minutes": 30,
        "private-fixture-field": "private-fixture-value",
    })
    assert response.status_code == 422
    assert response.json()["detail"] == [{"loc": ["body"], "type": "extra_forbidden"}]
    assert "private-fixture" not in response.text


def test_provider_errors_do_not_echo_internal_information(client, monkeypatch):
    monkeypatch.setenv("EDUPULSE_ENABLE_AI", "1")

    def unavailable(**kwargs):
        assert kwargs["provider_timeout"] == 12
        raise ValueError("private fixture detail")

    monkeypatch.setattr(rag_gemini, "ask_question", unavailable)
    response = client.post("/api/rag/ask", json={"question": "What is TCP?"})
    assert response.status_code == 503
    assert "private fixture detail" not in response.text


def test_idle_expiry_releases_capacity_and_never_expires_active_leases():
    clock = Clock()
    store = SessionStore(capacity=1, idle_seconds=10, clock=clock)
    key, original = store.create(object)
    with store.lease(key) as leased:
        clock.now = 12
        assert leased is original
        with pytest.raises(CapacityExceeded):
            store.create(object)
        with store.lease(key) as overlapping:
            assert overlapping is original
    clock.now = 21
    assert len(store) == 1
    clock.now = 22
    with store.lease(key) as expired:
        assert expired is None
    replacement, _ = store.create(object)
    assert replacement != key


def test_concurrent_session_creation_reserves_capacity_and_failed_factory_releases_it():
    store = SessionStore(capacity=1)
    started, unblock = Event(), Event()

    def failing_factory():
        started.set()
        assert unblock.wait(5)
        raise RuntimeError("fixture failure")

    with ThreadPoolExecutor(1) as executor:
        pending = executor.submit(store.create, failing_factory)
        try:
            assert started.wait(5)
            with pytest.raises(CapacityExceeded):
                store.create(object)
        finally:
            unblock.set()
        with pytest.raises(RuntimeError, match="fixture failure"):
            pending.result()
    assert store.create(object)[0]


def test_generation_budget_limits_active_and_rolling_starts():
    clock = Clock()
    budget = GenerationBudget(concurrent=1, per_minute=2, clock=clock)
    with budget.slot():
        with pytest.raises(CapacityExceeded):
            with budget.slot():
                pytest.fail("Generation exceeded the concurrency limit")
    with budget.slot():
        pass
    clock.now = 59
    with pytest.raises(CapacityExceeded):
        with budget.slot():
            pytest.fail("Generation exceeded the rolling limit")
    clock.now = 60
    with budget.slot():
        pass


@pytest.mark.parametrize("interruption", [RuntimeError, TimeoutError, CancelledError])
def test_generation_slot_is_released_when_work_aborts(interruption):
    budget = GenerationBudget(concurrent=1, per_minute=2)
    with pytest.raises(interruption):
        with budget.slot():
            raise interruption("fixture interruption")
    with budget.slot():
        pass
    with pytest.raises(CapacityExceeded):
        with budget.slot():
            pytest.fail("Interrupted work still counts toward the rolling limit")


def test_practice_and_textbook_generation_share_capacity_without_changing_mastery(client, monkeypatch):
    class Diagnostic:
        @staticmethod
        def create_practice(*args, **kwargs):
            pytest.fail("Rate-limited practice reached generation")

        @staticmethod
        def get_reports():
            return {"evidence_revision": 2}

    clock = Clock()
    store = SessionStore(capacity=1, idle_seconds=10, clock=clock)
    key, _ = store.create(Diagnostic)
    monkeypatch.setattr(server, "CN_SESSIONS", store)
    monkeypatch.setenv("EDUPULSE_ENABLE_AI", "1")
    monkeypatch.setattr(server, "AI_BUDGET", GenerationBudget(concurrent=1))
    module = {"module": 1, "concept_id": "fixture"}
    session_url = f"{CN}/sessions/{key}"
    with server.AI_BUDGET.slot():
        practice = client.post(f"{session_url}/practice", json=module)
        textbook = client.post("/api/rag/ask", json={"question": "What is TCP?"})
        for response in (practice, textbook):
            assert response.status_code == 429
            assert response.headers["Retry-After"] == "60"
        assert client.post(f"{CN}/sessions", json={"module": 1}).status_code == 503
        assert client.get(f"{session_url}/mastery").json()["evidence_revision"] == 2
    clock.now = 10
    stale = client.get(f"{session_url}/mastery")
    assert stale.status_code == 404
    assert stale.json()["detail"] == "Diagnostic session not found or expired."


def test_active_practice_keeps_its_session_alive_until_the_request_finishes(client, monkeypatch):
    started, unblock = Event(), Event()

    class Diagnostic:
        @staticmethod
        def create_practice(*args, **kwargs):
            started.set()
            assert unblock.wait(5)
            return {"status": "insufficient_evidence"}

        @staticmethod
        def get_reports():
            return {"evidence_revision": 2}

    clock = Clock()
    store = SessionStore(capacity=1, idle_seconds=10, clock=clock)
    key, _ = store.create(Diagnostic)
    monkeypatch.setattr(server, "CN_SESSIONS", store)
    monkeypatch.setenv("EDUPULSE_ENABLE_AI", "1")
    session_url = f"{CN}/sessions/{key}"
    with ThreadPoolExecutor(1) as executor:
        pending = executor.submit(client.post, f"{session_url}/practice", json={
            "module": 1, "concept_id": "fixture",
        })
        try:
            assert started.wait(5)
            clock.now = 20
            assert client.get(f"{session_url}/mastery").json()["evidence_revision"] == 2
            assert client.post(f"{CN}/sessions", json={"module": 1}).status_code == 503
        finally:
            unblock.set()
        assert pending.result().json()["status"] == "insufficient_evidence"
    clock.now = 30
    assert client.get(f"{session_url}/mastery").status_code == 404
