import pandas as pd
import pytest
from fastapi.testclient import TestClient

import server


@pytest.mark.parametrize(("inputs", "score"), [
    ({}, 21.6),
    (dict(vle_clicks_total=79, vle_active_days=4, vle_days_since_last_activity=15,
          assessment_submission_rate=0.4, mean_score=39, late_submission_rate=0.2, num_of_prev_attempts=2), 99.9),
    (dict(vle_clicks_total=600, vle_active_days=14, vle_days_since_last_activity=14,
          assessment_submission_rate=0.5, mean_score=55), 38.1),
    (dict(vle_clicks_total=601, vle_active_days=15, vle_days_since_last_activity=2, mean_score=75), 1.7),
    (dict(vle_clicks_total=250, vle_active_days=5, vle_days_since_last_activity=3,
          assessment_submission_rate=0.9, mean_score=40, late_submission_rate=0.6, num_of_prev_attempts=1), 71.4),
])
def test_simulator_preserves_previous_scores_and_accounts_for_all_seven_inputs(inputs, score):
    result = server.simulate_risk(server.SimulationInput(**inputs))
    assert result["risk_probability"] == score
    assert len(result["contributions"]) == 7
    assert sum(row["log_odds_contribution"] for row in result["contributions"]) + result["baseline_log_odds"] == pytest.approx(result["total_log_odds"])


def test_simulator_distinguishes_zero_score_and_missing_evidence():
    api = TestClient(server.app)
    absent = api.post("/api/simulate", json={"mean_score": None}).json()
    zero = api.post("/api/simulate", json={"mean_score": 0}).json()
    contribution = lambda output: next(row for row in output["contributions"] if row["input"] == "mean_score")
    assert contribution(absent)["log_odds_contribution"] is None
    assert contribution(zero)["log_odds_contribution"] == 1.20
    assert zero["risk_probability"] > absent["risk_probability"]
    scenario = api.post("/api/simulate", json={
        "vle_clicks_total": 0, "vle_active_days": 0, "vle_days_since_last_activity": None,
        "assessment_submission_rate": None, "mean_score": None, "late_submission_rate": None,
    }).json()
    assert sum(row["log_odds_contribution"] is None for row in scenario["contributions"]) == 4


@pytest.mark.parametrize("inputs", [
    {"assessment_submission_rate": 1.1}, {"mean_score": -1}, {"vle_active_days": 29},
    {"num_of_prev_attempts": -1}, {"late_submission_rate": -0.1},
    {"vle_clicks_total": 0}, {"assessment_submission_rate": 0, "mean_score": 0},
    {"vle_clicks_total": 0, "vle_active_days": 0},
    {"vle_clicks_total": 300.5},
])
def test_simulator_rejects_out_of_range_and_inconsistent_inputs(inputs):
    assert TestClient(server.app).post("/api/simulate", json=inputs).status_code == 422


def test_overview_counts_distinct_ids_and_keeps_undefined_means_null(monkeypatch):
    df = server.DATA["df"].iloc[:2].copy()
    df["id_student"] = [123, 123]
    df["target_at_risk"] = [0, 1]
    df["final_result"] = ["Pass", "Fail"]
    df["mean_score"] = [None, 0]
    df["vle_active_days"] = [0, 54]
    monkeypatch.setitem(server.DATA, "df", df)
    output = TestClient(server.app).get("/api/overview").json()
    assert (output["total_enrolments"], output["unique_learners"]) == (2, 1)
    assert output["comparative"]["vle_active_days"] == {"safe": 0, "risk": 54}
    assert output["comparative"]["mean_score"] == {"safe": None, "risk": 0}
    assert output["comparative_denominators"]["mean_score"] == {"safe": 0, "risk": 1}
    assert sum(group["at_risk"] for group in output["demographics"]["education"]) == 1


def test_cohort_page_clamps_and_preserves_stable_full_enrolment_order(monkeypatch):
    df = server.DATA["df"].iloc[:7].copy()
    df["id_student"] = range(1, 8)
    df["mean_score"] = [0, 0, 0, 0, 0, 0, pd.NA]
    monkeypatch.setitem(server.DATA, "df", df.iloc[::-1])
    monkeypatch.setenv("EDUPULSE_ENABLE_ENROLMENTS", "1")
    api = TestClient(server.app)
    params = {"sort_by": "mean_score", "sort_dir": "desc", "limit": 5}
    first = api.get("/api/students", params=params).json()
    last = api.get("/api/students", params=params | {"page": 100}).json()
    assert [s["id_student"] for s in first["students"]] == [1, 2, 3, 4, 5]
    assert last["page"] == last["total_pages"] == 2
    assert [(s["id_student"], s["mean_score"]) for s in last["students"]] == [(6, 0), (7, None)]
