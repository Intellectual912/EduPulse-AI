import json
from concurrent.futures import ThreadPoolExecutor
from threading import Event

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

    monkeypatch.setenv("EDUPULSE_ENABLE_AI", "1")
    monkeypatch.setattr(server, "CN_SESSIONS", server.SessionStore())
    monkeypatch.setattr(server, "AI_BUDGET", server.GenerationBudget())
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
    assert len(server.CN_SESSIONS) == 0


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


def test_coaching_defers_instruction_until_prerequisites_are_ready(client):
    session_id = start_session(client, {"module": 2})["session_id"]
    for item in ("advanced-a", "advanced-b"):
        assert submit(client, session_id, item, "B").status_code == 200

    steps = report(client, session_id)["coaching_recommendations"]
    assert (steps[0]["concept_id"], steps[0]["kind"]) == ("intro", "assessment")
    assert not any(step["concept_id"] == "advanced" and step["kind"] == "study" for step in steps)
    assert any(step["concept_id"] == "mixed" and step["kind"] == "assessment" for step in steps)
    combined = start_session(client, {})["session_id"]
    for question in ("intro-a", "intro-b"):
        assert submit(client, combined, question, "A").status_code == 200
    for question in ("advanced-a", "advanced-b"):
        assert submit(client, combined, question, "B").status_code == 200
    step = next(row for row in report(client, combined)["coaching_recommendations"]
                if row["concept_id"] == "advanced")
    assert "Guide me through Advanced in Computer Networks" in step["prompt"]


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


def study_plan(client, session_id, payload=None):
    return client.post(f"{CN_API}/sessions/{session_id}/study-plan", json=(
        payload if payload is not None else {"study_date": "2028-02-29"}
    ))


def test_retry_token_recovers_feedback_without_counting_another_attempt(client):
    session = start_session(client, {"module": 1})["session_id"]
    payload = {"session_id": session, "question_id": "intro-a", "selected_option": "A",
               "retry_token": "12345678-1234-4234-8234-123456789abc"}
    first = client.post(CN_API + "/answer", json=payload)
    assert first.status_code == 200
    assert client.post(CN_API + "/answer", json=payload).json() == first.json()
    assert client.post(CN_API + "/answer", json={**payload, "selected_option": "B"}).status_code == 400
    assert report(client, session)["evidence_revision"] == 1


def test_exhausted_concept_offers_review_without_diagnostic_credit(client):
    session = start_session(client, {"module": 1})["session_id"]
    assert submit(client, session, "single-a", "A").status_code == 200
    evidence = report(client, session)
    single = next(item for item in evidence["mastery_report"] if item["concept_id"] == "single")
    assert single["questions_attempted"] == 1 and single["remaining_questions"] == 0
    assert next(item for item in evidence["coaching_recommendations"] if item["concept_id"] == "single")["kind"] == "review"
    plan = study_plan(client, session).json()
    assert next(item for item in plan["activities"] if item["concept_id"] == "single")["kind"] == "review"
    assert report(client, session) == evidence


def test_planner_records_activities_that_do_not_fit(client):
    session = start_session(client, {})["session_id"]
    for question in ("intro-a", "intro-b"):
        assert submit(client, session, question).status_code == 200
    plan = study_plan(client, session, {"study_date": "2028-02-29", "available_minutes": 15}).json()
    assert plan["remaining_minutes"] == 5
    statuses = {row["reason_code"] for row in plan["deferred"]}
    assert "time_budget" in statuses


@pytest.mark.parametrize("budget", [15, 30, 45, 60])
def test_study_plan_budget_and_repeatability_with_assessed_prerequisite(client, budget):
    session_id = start_session(client, {})["session_id"]
    for question in ("intro-a", "intro-b", "advanced-a", "advanced-b"):
        assert submit(client, session_id, question, "B").status_code == 200
    evidence = report(client, session_id)
    payload = {"study_date": "2028-02-29", "available_minutes": budget}

    result = study_plan(client, session_id, payload)
    assert result.status_code == 200
    plan = result.json()
    assert plan == study_plan(client, session_id, payload).json()
    assert plan["session_id"] == session_id and plan["evidence_revision"] == 4
    assert plan["study_date"] == payload["study_date"]
    assert plan["available_minutes"] == budget
    assert plan["allocated_minutes"] + plan["remaining_minutes"] == budget
    assert plan["allocated_minutes"] == {15: 15, 30: 25, 45: 45, 60: 45}[budget]
    assert (plan["activities"][0]["concept_id"], plan["activities"][0]["kind"]) == ("intro", "study")
    assert all(item["kind"] == "assessment" and item["remaining_questions"] > 0 for item in plan["activities"][1:])
    assert "below the 70%" in plan["activities"][0]["reason"]
    assert "worked example" in plan["activities"][0]["prompt"]
    assert "self-check" in plan["activities"][0]["prompt"]
    assert "%" not in plan["activities"][0]["prompt"] and session_id not in plan["activities"][0]["prompt"]
    assert any(item["concept_id"] == "advanced" and "Intro (Module 1: needs attention)" in item["reason"]
               for item in plan["deferred"])
    assert report(client, session_id) == evidence


def test_plan_assessment_is_session_scoped_and_deduplicates_shared_prerequisites(client):
    module_two = start_session(client, {"module": 2})["session_id"]
    plan = study_plan(client, module_two).json()
    assert plan["available_minutes"] == 30
    assert plan["evidence_revision"] == 0
    assert [item["concept_id"] for item in plan["activities"]] == ["advanced", "mixed"]
    step = plan["activities"][0]
    assert step["kind"] == "assessment" and step["minutes"] == 10
    assert step["module"] == 2 and step["in_session_scope"]
    assert "0 attempts" in step["reason"] and "%" not in step["reason"] and "prompt" not in step
    intro = next(item for item in plan["deferred"] if item["concept_id"] == "intro")
    assert intro["reason_code"] == "different_session" and "do not update this session" in intro["reason"]
    assert plan["remaining_minutes"] == 10

    other_session = start_session(client, {"module": 1})["session_id"]
    for question in ("intro-a", "intro-b"):
        assert submit(client, other_session, question).status_code == 200
    assert study_plan(client, module_two).json() == plan


def test_regeneration_uses_new_evidence_and_keeps_reinforcement_behind_targeted_study(client):
    session_id = start_session(client, {})["session_id"]
    first = study_plan(client, session_id).json()
    assert first["activities"][0]["kind"] == "assessment"
    assert submit(client, session_id, "intro-a").json()["evidence_revision"] == 1
    assert study_plan(client, session_id).json()["activities"][0]["kind"] == "assessment"
    for question, option in [("intro-b", "A"), ("advanced-a", "B"), ("advanced-b", "B")]:
        assert submit(client, session_id, question, option).status_code == 200

    short_plan = study_plan(client, session_id, {"study_date": "2028-02-29", "available_minutes": 15}).json()
    assert short_plan["allocated_minutes"] == 15 and short_plan["remaining_minutes"] == 0
    assert [item["kind"] for item in short_plan["activities"]] == ["study"]

    plan = study_plan(client, session_id).json()
    assert plan["evidence_revision"] == report(client, session_id)["evidence_revision"] == 4
    assert [(item["concept_id"], item["kind"], item["minutes"]) for item in plan["activities"]] == [
        ("advanced", "study", 15), ("intro", "reinforcement", 10),
    ]
    assert "meets the 70%" in plan["activities"][1]["reason"]
    assert "justify my reasoning" in plan["activities"][1]["prompt"]
    assert plan["remaining_minutes"] == 5


@pytest.mark.parametrize("overrides", [
    {"study_date": "2026-02-29"}, {"study_date": "2026-2-01"},
    {"study_date": "2026-12-09T00:00:00Z"}, {"study_date": 123},
    {"study_date": None}, {"available_minutes": "30"}, {"available_minutes": True},
    {"available_minutes": 30.0}, {"available_minutes": 20}, {"available_minutes": -15},
    {"available_minutes": 120}, {"other_session": "unexpected"},
])
def test_plan_rejects_invalid_dates_durations_and_extra_fields(client, overrides):
    session_id = start_session(client, {})["session_id"]
    result = study_plan(client, session_id, {"study_date": "2026-12-09", **overrides})
    assert result.status_code == 422


def test_plan_rejects_expired_session_and_missing_date(client):
    assert study_plan(client, "expired").status_code == 404
    session_id = start_session(client, {})["session_id"]
    assert study_plan(client, session_id, {}).status_code == 422
    assert study_plan(client, session_id, ["2026-12-09"]).status_code == 422


@pytest.fixture
def practice_generator(monkeypatch):
    from src import cn_practice

    calls = []
    result = {
        "status": "ready", "question": "Which option is the best match?",
        "options": {"A": "First", "B": "Second", "C": "Third", "D": "Fourth"},
        "correct_option": "B", "explanation": "Explanation withheld until grading.",
        "learning_objective": "Recall the introductory topic.",
        "sources": [{"source": "Sample.pdf", "page": 43, "passage_id": "sample-1"}],
        "verification_status": "ai_generated_not_faculty_verified",
    }

    def generate(concept):
        calls.append(concept["concept_id"])
        return result.copy()

    monkeypatch.setattr(cn_practice, "generate_practice", generate)
    return calls, result


def practice(client, session_id, **changes):
    return client.post(f"{CN_API}/sessions/{session_id}/practice", json={
        "concept_id": "intro", "module": 1, **changes,
    })


def check_practice(client, session_id, item_id, option="B"):
    return client.post(f"{CN_API}/sessions/{session_id}/practice/{item_id}/answer", json={"selected_option": option})


@pytest.mark.parametrize(("option", "correct"), [("B", True), ("A", False)])
def test_practice_withholds_answers_and_never_mutates_diagnostic_progress(client, practice_generator, option, correct):
    session_id = start_session(client, {"module": 1})["session_id"]
    assert submit(client, session_id, "intro-a").status_code == 200
    before_report = report(client, session_id)
    before_plan = study_plan(client, session_id).json()
    calls, expected = practice_generator
    assert calls == []

    question = practice(client, session_id).json()
    assert set(question) == {"status", "question", "options", "verification_status", "item_id", "session_id",
                             "concept_id", "concept_name", "module"}
    assert question["status"] == "ready" and question["concept_name"] == "Intro"
    item_id = question["item_id"]
    assert check_practice(client, session_id, item_id, "E").status_code == 422
    answer = check_practice(client, session_id, item_id, option)
    assert answer.status_code == 200
    feedback = answer.json()
    assert feedback["correct"] is correct and feedback["correct_option"] == "B"
    assert feedback["explanation"] == expected["explanation"] and feedback["sources"] == expected["sources"]
    assert check_practice(client, session_id, item_id).status_code == 409
    assert report(client, session_id) == before_report
    assert study_plan(client, session_id).json() == before_plan
    assert calls == ["intro"]


def test_practice_rejects_invalid_scope_and_clients_cannot_supply_provider_content(client, practice_generator):
    calls, _ = practice_generator
    session_id = start_session(client, {"module": 2})["session_id"]
    assert practice(client, "expired").status_code == 404
    assert practice(client, session_id).status_code == 404
    assert practice(client, session_id, concept_id="unknown", module=2).status_code == 404
    assert practice(client, session_id, concept_id="advanced", module=1).status_code == 404
    assert practice(client, session_id, concept_id="../../other", module=2).status_code == 422
    assert practice(client, session_id, module=True).status_code == 422
    assert practice(client, session_id, concept_id="advanced", module=2, prompt="custom").status_code == 422
    assert calls == []
    assert practice(client, session_id, concept_id="advanced", module=2).status_code == 200
    assert calls == ["advanced"]


def test_practice_replaces_one_item_per_session_and_rejects_stale_or_cross_session_answers(client, practice_generator):
    assert practice_generator[0] == []
    session_a = start_session(client, {})["session_id"]
    session_b = start_session(client, {})["session_id"]
    first = practice(client, session_a).json()["item_id"]
    second = practice(client, session_a).json()["item_id"]
    other = practice(client, session_b).json()["item_id"]
    assert first != second != other
    for item_id in (first, other):
        assert check_practice(client, session_a, item_id).status_code == 409
    assert check_practice(client, session_b, second).status_code == 409
    assert check_practice(client, session_a, "bad-id").status_code == 422
    assert check_practice(client, "expired", second).status_code == 404
    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = sorted(executor.map(lambda _: check_practice(client, session_a, second).status_code, range(2)))
    assert statuses == [200, 409]
    assert check_practice(client, session_b, other).status_code == 200


def test_concurrent_practice_generation_is_rejected_without_blocking_mastery(client, monkeypatch, practice_generator):
    from src import cn_practice

    session_id = start_session(client, {"module": 1})["session_id"]
    active = practice(client, session_id).json()["item_id"]
    started = Event()
    release = Event()

    def generate(_):
        started.set()
        assert release.wait(timeout=5)
        return {"status": "generation_unavailable"}

    monkeypatch.setattr(cn_practice, "generate_practice", generate)
    with ThreadPoolExecutor(max_workers=2) as executor:
        first = executor.submit(practice, client, session_id)
        try:
            assert started.wait(timeout=5)
            assert practice(client, session_id).status_code == 409
            busy = check_practice(client, session_id, active)
            assert busy.status_code == 409 and busy.json()["detail"]["code"] == "practice_busy"
            assert report(client, session_id)["evidence_revision"] == 0
        finally:
            release.set()
        assert first.result().json()["status"] == "generation_unavailable"
    assert check_practice(client, session_id, active).status_code == 200


@pytest.mark.parametrize("status", ["insufficient_evidence", "generation_unavailable", "invalid_response"])
def test_practice_failure_states_never_expose_raw_provider_output(client, monkeypatch, status):
    from src import cn_practice

    session_id = start_session(client, {})["session_id"]
    monkeypatch.setattr(cn_practice, "generate_practice", lambda _: {"status": status})
    assert practice(client, session_id).json() == {"session_id": session_id, "status": status}


def guide(client, session_id, item_id, action, revision, **values):
    return client.post(f"{CN_API}/sessions/{session_id}/practice/{item_id}/guide", json={
        "action": action, "revision": revision, **values,
    })


def test_guided_prediction_hints_and_revision_keep_diagnostic_evidence_intact(client, practice_generator):
    session_id = start_session(client, {"module": 1})["session_id"]
    submit(client, session_id, "intro-a")
    before = report(client, session_id), study_plan(client, session_id).json()
    question = practice(client, session_id, mode="guided").json()
    assert (question["mode"], question["stage"], question["revision"]) == ("guided", "predict", 0)
    item_id = question["item_id"]
    assert check_practice(client, session_id, item_id).status_code == 409
    assert guide(client, session_id, item_id, "reveal", 0, selected_option="B").status_code == 409
    assert guide(client, session_id, item_id, "hint", 0).status_code == 409
    initial = "<img src=x onerror=alert(1)>"
    prediction = guide(client, session_id, item_id, "predict", 0, selected_option="A", reasoning=initial).json()
    assert prediction == {"item_id": item_id, "stage": "reconsider", "revision": 1, "hints_remaining": 2}
    assert guide(client, session_id, item_id, "predict", 1, selected_option="B").status_code == 409
    with ThreadPoolExecutor(max_workers=2) as executor:
        pair = list(executor.map(lambda _: guide(client, session_id, item_id, "hint", 1), range(2)))
    assert sorted(response.status_code for response in pair) == [200, 409]
    first = next(response.json() for response in pair if response.status_code == 200)
    second = guide(client, session_id, item_id, "hint", 2).json()
    for step in [question, first, second]:
        assert not {"correct_option", "explanation", "sources", "learning_objective", "correct"} & set(step)
    assert [first["hint"]["level"], second["hint"]["level"]] == [1, 2]
    assert first["hint"]["kind"] == second["hint"]["kind"] == "general_reasoning"
    assert guide(client, session_id, item_id, "hint", 3).status_code == 409
    assert guide(client, session_id, item_id, "reveal", 2, selected_option="B").status_code == 409
    final = guide(client, session_id, item_id, "reveal", 3, selected_option="B", reasoning="I compared the choices.").json()
    assert (final["stage"], final["correct"], final["hints_used"]) == ("complete", True, 2)
    assert (final["initial_option"], final["selected_option"]) == ("A", "B")
    assert final["initial_reasoning"] == initial and final["reasoning"] == "I compared the choices."
    assert guide(client, session_id, item_id, "reveal", 3, selected_option="B").status_code == 409
    assert practice_generator[0] == ["intro"]
    assert (report(client, session_id), study_plan(client, session_id).json()) == before


def test_guided_mode_is_scoped_and_accepts_empty_reasoning_and_incorrect_final_answer(client, practice_generator):
    one = start_session(client, {})["session_id"]
    two = start_session(client, {})["session_id"]
    item = practice(client, one, mode="guided").json()["item_id"]
    assert guide(client, two, item, "predict", 0, selected_option="A").status_code == 409
    assert guide(client, one, item, "predict", 0, selected_option="A", reasoning="x" * 601).status_code == 422
    assert guide(client, one, item, "hint", True).status_code == 422
    assert guide(client, one, item, "hint", 0, reasoning="extra").status_code == 422
    assert guide(client, one, item, "predict", 0, selected_option="A").status_code == 200
    result = guide(client, one, item, "reveal", 1, selected_option="A").json()
    assert result["correct"] is False and result["reasoning"] == "" and result["hints_used"] == 0
    ordinary = practice(client, one).json()["item_id"]
    assert guide(client, one, ordinary, "predict", 0, selected_option="B").status_code == 409
    assert check_practice(client, one, ordinary).json()["correct"] is True


def test_failed_guided_generation_keeps_previous_exercise_available(client, practice_generator, monkeypatch):
    from src import cn_practice

    session = start_session(client, {})["session_id"]
    item = practice(client, session, mode="guided").json()["item_id"]
    for status in ("insufficient_evidence", "generation_unavailable"):
        monkeypatch.setattr(cn_practice, "generate_practice", lambda _: {"status": status})
        assert practice(client, session, mode="guided").json() == {"status": status, "session_id": session}
    assert guide(client, session, item, "predict", 0, selected_option="B").status_code == 200
