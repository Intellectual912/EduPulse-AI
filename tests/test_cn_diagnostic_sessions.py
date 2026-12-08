import json
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

import server
from src import cn_diagnostic_service


CN_API = "/api/cn-knowledge-tracing"


@pytest.fixture
def client(tmp_path, monkeypatch):
    def concept(concept_id, name, module, prerequisites=()):
        return {
            "concept_id": concept_id,
            "concept_name": name,
            "module": module,
            "prerequisite_concept_ids": list(prerequisites),
        }

    concepts = [
        concept("intro", "Intro", 1),
        concept("single", "Single item concept", 1),
        concept("practice", "Practice", 1, ("intro",)),
        concept("advanced", "Advanced", 2, ("intro",)),
        concept("mixed", "Multiple prerequisites", 2, ("intro", "single")),
    ]
    questions = [
        {
            "question_id": question_id,
            "concept_id": concept_id,
            "question": "Synthetic test prompt",
            "options": {"A": "First sample option", "B": "Second sample option"},
            "correct_option": "A",
            "explanation": "Synthetic test feedback",
        }
        for question_id, concept_id in [
            ("intro-a", "intro"),
            ("intro-b", "intro"),
            ("single-a", "single"),
            ("practice-a", "practice"),
            ("advanced-a", "advanced"),
            ("advanced-b", "advanced"),
            ("mixed-a", "mixed"),
        ]
    ]
    for setting, content in [
        ("CONCEPT_CATALOG_PATH", {"concepts": concepts}),
        ("QUESTION_BANK_PATH", {"questions": questions}),
    ]:
        path = tmp_path / f"{setting}.json"
        path.write_text(json.dumps(content), encoding="utf-8")
        monkeypatch.setattr(cn_diagnostic_service, setting, path)

    monkeypatch.setattr(server, "CN_SESSIONS", {})
    with TestClient(server.app) as test_client:
        yield test_client


def start_session(client, payload):
    response = client.post(f"{CN_API}/sessions", json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def submit(client, session_id, question_id, option="A"):
    return client.post(f"{CN_API}/answer", json={
        "session_id": session_id,
        "question_id": question_id,
        "selected_option": option,
    })


def report(client, session_id):
    response = client.get(f"{CN_API}/sessions/{session_id}/mastery")
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize(("module", "question_id", "concept_ids", "question_count"), [
    (1, "intro-a", {"intro", "single", "practice"}, 4),
    (2, "advanced-a", {"advanced", "mixed"}, 3),
])
def test_module_sessions_issue_and_grade_only_their_own_questions(
    client, module, question_id, concept_ids, question_count,
):
    session = start_session(client, {"module": module})
    session_id = session["session_id"]
    assert session["module"] == module
    assert len(session["questions"]) == question_count
    assert {q["concept_id"] for q in session["questions"]} == concept_ids
    assert all("correct_option" not in q and "explanation" not in q for q in session["questions"])

    response = submit(client, session_id, question_id)
    assert response.status_code == 200
    assert response.json()["correct"] is True
    assert response.json()["mastery_percentage"] == 60.0

    result = report(client, session_id)
    rows = result["mastery_report"]
    updated_concept = response.json()["concept_id"]
    assert {row["concept_id"] for row in rows} == concept_ids
    assert {row["module"] for row in rows} == {module}
    assert {row["concept_id"]: row["questions_attempted"] for row in rows} == {
        concept_id: int(concept_id == updated_concept) for concept_id in concept_ids
    }
    assert {row["concept_id"] for row in result["prerequisite_report"]} == concept_ids


@pytest.mark.parametrize(("module", "status"), [(0, 400), (5, 400), (True, 422), ("1", 422)])
def test_invalid_module_does_not_create_a_session(client, module, status):
    response = client.post(f"{CN_API}/sessions", json={"module": module})
    assert response.status_code == status
    assert server.CN_SESSIONS == {}


@pytest.mark.parametrize(("question_id", "option", "message"), [
    ("intro-a", "A", "outside"),
    ("unknown", "A", "not found"),
    ("advanced-a", "Z", "Invalid answer option"),
])
def test_rejected_answer_preserves_mastery_and_prerequisite_evidence(
    client, question_id, option, message,
):
    session_id = start_session(client, {"module": 2})["session_id"]
    before = report(client, session_id)

    response = submit(client, session_id, question_id, option)

    assert response.status_code == 400
    assert message in response.json()["detail"]
    assert report(client, session_id) == before


def test_concurrent_duplicate_answers_are_counted_once(client):
    session_id = start_session(client, {"module": 1})["session_id"]
    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(
            lambda option: submit(client, session_id, "intro-a", option), ["A", "A"],
        ))

    assert sorted(response.status_code for response in responses) == [200, 400]
    rejection = next(response for response in responses if response.status_code == 400)
    assert "already been attempted" in rejection.json()["detail"]
    intro = next(row for row in report(client, session_id)["mastery_report"]
                 if row["concept_id"] == "intro")
    assert intro["questions_attempted"] == 1
    assert intro["mastery_percentage"] == 60.0


@pytest.mark.parametrize("payload", [{}, {"module": None}])
def test_all_module_session_reports_and_updates_all_scoped_concepts(client, payload):
    session = start_session(client, payload)
    session_id = session["session_id"]
    assert session["module"] is None
    assert len(session["questions"]) == 7
    for question_id in ("intro-a", "advanced-a"):
        assert submit(client, session_id, question_id).status_code == 200

    result = report(client, session_id)
    assert {row["module"] for row in result["mastery_report"]} == {1, 2}
    assert {row["concept_id"]: row["questions_attempted"] for row in result["mastery_report"]} == {
        "intro": 1, "single": 0, "practice": 0, "advanced": 1, "mixed": 0,
    }
    assert len(result["prerequisite_report"]) == 5


def test_cross_module_prerequisite_needs_evidence_from_its_own_module(client):
    session_id = start_session(client, {"module": 2})["session_id"]
    result = report(client, session_id)
    entries = {item["concept_id"]: item for item in result["prerequisite_report"]}

    assert entries["advanced"]["readiness"] == "Insufficient evidence"
    assert "Module 1 diagnostic" in entries["advanced"]["recommendation"]
    assert "all-module session" in entries["advanced"]["recommendation"]
    assert entries["advanced"]["prerequisites"] == [{
        "concept_id": "intro", "concept_name": "Intro", "module": 1,
        "in_session_scope": False, "mastery_percentage": 20.0,
        "questions_attempted": 0, "status": "Insufficient evidence",
    }]
    assert "too few items" in entries["mixed"]["recommendation"]


@pytest.mark.parametrize(("option", "expected"), [("A", "Ready"), ("B", "Needs attention")])
def test_readiness_distinguishes_evidence_from_mastery_threshold(client, option, expected):
    session_id = start_session(client, {})["session_id"]

    assert submit(client, session_id, "intro-a", option).status_code == 200
    after_one = {row["concept_id"]: row for row in report(client, session_id)["prerequisite_report"]}
    assert after_one["intro"]["readiness"] == "No prerequisites"
    assert after_one["advanced"]["prerequisites"][0]["questions_attempted"] == 1
    assert after_one["advanced"]["readiness"] == "Insufficient evidence"
    assert "in this session" in after_one["advanced"]["recommendation"]

    assert submit(client, session_id, "intro-b", option).status_code == 200
    after_two = {row["concept_id"]: row for row in report(client, session_id)["prerequisite_report"]}
    assert after_two["advanced"]["readiness"] == expected
    prerequisite = after_two["advanced"]["prerequisites"][0]
    assert prerequisite["in_session_scope"] is True
    assert prerequisite["questions_attempted"] == 2
    assert (prerequisite["mastery_percentage"] >= 70) == (expected == "Ready")

    assert after_two["mixed"]["readiness"] == "Insufficient evidence"
    assert "too few items" in after_two["mixed"]["recommendation"]
    if expected == "Needs attention":
        assert "Review these prerequisite concepts: Intro." in after_two["mixed"]["recommendation"]


def test_low_mastery_prioritizes_a_prerequisite_and_prepares_a_study_prompt(client):
    session_id = start_session(client, {"module": 1})["session_id"]
    for item in ("intro-a", "intro-b"):
        assert submit(client, session_id, item, "B").status_code == 200

    coaching = report(client, session_id)["coaching_recommendations"]
    step = coaching[0]
    assert step["concept_id"] == "intro"
    assert step["kind"] == "study"
    assert "Prerequisite for Practice" in step["reason"]
    assert "2 attempts" in step["reason"] and "below the 70% study threshold" in step["reason"]
    assert "Intro as a prerequisite for Practice" in step["prompt"]
    assert "worked example" in step["prompt"] and "self-check question" in step["prompt"]
    assert session_id not in step["prompt"] and "%" not in step["prompt"]
    assert sum(candidate["concept_id"] == "intro" for candidate in coaching) == 1


@pytest.mark.parametrize("attempts", [0, 1])
def test_insufficient_evidence_recommends_assessment_without_a_mastery_claim(client, attempts):
    session_id = start_session(client, {"module": 1})["session_id"]
    if attempts:
        assert submit(client, session_id, "intro-a", "B").status_code == 200

    steps = report(client, session_id)["coaching_recommendations"]
    assert steps[0]["concept_id"] == "intro"
    assert steps[0]["kind"] == "assessment"
    assert "%" not in steps[0]["reason"] and "prompt" not in steps[0]
    assert "in this session" in steps[0]["action"]
    single_item = next(step for step in steps if step["concept_id"] == "single")
    assert single_item["kind"] == "assessment" and "too few items" in single_item["action"]


def test_direct_review_follows_prerequisite_assessment(client):
    session_id = start_session(client, {"module": 2})["session_id"]
    for item in ("advanced-a", "advanced-b"):
        assert submit(client, session_id, item, "B").status_code == 200

    steps = report(client, session_id)["coaching_recommendations"]
    assert [(step["concept_id"], step["kind"]) for step in steps[:3]] == [
        ("intro", "assessment"), ("single", "assessment"), ("advanced", "study"),
    ]
    assert "Guide me through Advanced in Computer Networks" in steps[2]["prompt"]


def test_cross_module_prerequisite_requires_evidence_in_current_session(client):
    all_modules = start_session(client, {})["session_id"]
    for item in ("intro-a", "intro-b"):
        assert submit(client, all_modules, item, "B").status_code == 200
    assert report(client, all_modules)["coaching_recommendations"][0]["kind"] == "study"

    module_two = start_session(client, {"module": 2})["session_id"]
    step = report(client, module_two)["coaching_recommendations"][0]
    assert step["concept_id"] == "intro"
    assert step["kind"] == "assessment" and step["module"] == 1
    assert "0 attempts" in step["reason"] and "Prerequisite for Advanced" in step["reason"]
    assert "Module 1 diagnostic" in step["action"] and "prompt" not in step


def test_sufficient_mastery_offers_one_reinforcement_action(client):
    session_id = start_session(client, {"module": 1})["session_id"]
    for item in ("intro-a", "intro-b"):
        assert submit(client, session_id, item).status_code == 200

    steps = report(client, session_id)["coaching_recommendations"]
    practice = [step for step in steps if step["kind"] == "reinforcement"]
    assert len(practice) == 1
    assert practice[0]["concept_id"] == "intro"
    assert "meets the 70%" in practice[0]["reason"]
    assert "self-check question about Intro" in practice[0]["prompt"]
    assert "%" not in practice[0]["prompt"]
    assert steps[-1] == practice[0]
