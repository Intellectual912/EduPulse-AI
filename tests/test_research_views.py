import json
from pathlib import Path

from fastapi.testclient import TestClient

import server
from src.build_research_views import feature_architecture


def test_saved_architecture_matches_local_fitted_models_and_sequence():
    architecture = server.research_views()["architecture"]
    assert architecture == feature_architecture()
    assert [(row["raw"], row["transformed"], row["numeric"], row["categorical"])
            for row in architecture["tabular"]] == [(63, 92, 57, 6)] * 2
    assert architecture["sequential"]["steps"] == 4
    assert architecture["sequential"]["inputs"] == 13
    assert architecture["sequential"]["score_missing_indicators"] == 3


def test_saved_metrics_remain_exact_and_validation_is_separate():
    def report(name):
        return json.loads((Path(server.REPORTS_DIR) / name).read_text(encoding="utf-8"))

    comparison = report("xgboost_comparison_metrics.json")
    lstm = report("lstm_model_metrics.json")
    final = report("final_test_evaluation.json")["models"]
    with TestClient(server.app) as api:
        result = api.get("/api/model-evaluation").json()
    assert (result["test_enrolments"], result["validation_enrolments"]) == (9211, 6509)
    expected = [report("risk_model_metrics.json"), comparison["test_metrics"], lstm["test_metrics"],
                final["XGBoost"], final["LSTM"], comparison["validation_metrics"], lstm["validation_metrics"]]
    rows = result["evaluations"] + result["validation_evaluations"]
    assert len(rows) == len(expected)
    keys = ("accuracy", "balanced_accuracy", "precision", "recall", "f1", "roc_auc",
            "average_precision", "confusion_matrix")
    for row, source in zip(rows, expected):
        assert {key: row[key] for key in keys} == {key: source[key] for key in keys}


def test_research_snapshot_and_cutoff_use_distinct_populations():
    with TestClient(server.app) as api:
        result = api.get("/api/cutoff-diagnostics").json()
        design = api.get("/api/model-evaluation").json()["study_design"]
    selected = next(row for row in result["corrected"]["table"] if row["cutoff_day"] == 28)
    assert selected["eligible_with_recorded_grade"] == 20_067
    assert selected["vle_clicks_full_log"] == 39_605_099
    assert [selected[key] for key in ("original_enrolments", "eligible_enrolments", "withdrawal_exclusions",
                                      "late_registration_exclusions", "overlapping_exclusions")] == [
        design[key] for key in ("original_enrolments", "retained_enrolments", "withdrawal_exclusions",
                                 "late_registration_exclusions", "overlapping_exclusions")]
    assert design["majority_reference"]["correct"] == 5456
    assert design["test"]["unique_students"] == 8862
    assert design["serving_training"]["test_id_overlap"] == 1257


def test_optional_research_metadata_missing_keeps_saved_evaluation(monkeypatch):
    monkeypatch.setattr(server, "research_views", lambda: {})
    with TestClient(server.app) as api:
        features = api.get("/api/features").json()
        evaluation = api.get("/api/model-evaluation").json()
    assert len(features["feature_columns"]) == 63
    assert features["research_architecture"] is None
    assert len(evaluation["evaluations"]) == 5
    assert evaluation["study_design"] is None
