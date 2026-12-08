import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
import torch
from fastapi.testclient import TestClient

import server
from src.preprocess import feature_columns, feature_manifest_metadata, order_columns


ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture
def enrolment(monkeypatch):
    data = pd.DataFrame(
        [(6516, "AAA", "2014J", 60, "Pass", 0)],
        columns=["id_student", "code_module", "code_presentation", "studied_credits",
                 "final_result", "target_at_risk"],
    )
    monkeypatch.setattr(
        server, "DATA", {"df": data, "manifest": {"feature_columns": ["studied_credits"]}}
    )
    return data


@pytest.mark.parametrize(("raw_score", "displayed", "tier"), [
    (24.94, 24.9, "Low Risk"),
    (24.96, 25.0, "Moderate Risk"),
    (44.96, 45.0, "Elevated Risk"),
    (69.94, 69.9, "Elevated Risk"),
    (69.96, 70.0, "Critical Risk"),
])
def test_xgboost_artifact_and_tiers_use_the_rounded_score(monkeypatch, enrolment, raw_score, displayed, tier):
    class Stub:
        def predict_proba(self, features):
            assert list(features.columns) == ["studied_credits"]
            return np.array([[1 - raw_score / 100, raw_score / 100]])

    monkeypatch.setattr(server, "MODEL_CACHE", Stub())
    result = server.predict_saved_student(6516, "2014J", "AAA")
    assert result["model_artifact"] == "risk_classifier.joblib"
    assert result["risk_probability"] == displayed
    assert result["risk_tier"] == tier
    assert result["risk_tier_boundaries_percent"] == {"moderate": 25, "elevated": 45, "critical": 70}
    detail = server.get_student_detail(6516, "2014J", "AAA")
    assert detail["risk_profile"]["final_outcome"] == "Pass"
    assert detail["risk_profile"]["is_at_risk"] is False


@pytest.mark.parametrize(("probability", "tier"), [(0.4996, "On Track"), (0.50, "At Risk")])
def test_lstm_artifact_and_classification_use_the_unrounded_score(monkeypatch, enrolment, probability, tier):
    def predict(tensor):
        assert tuple(tensor.shape) == (1, 4, 13)
        return torch.logit(torch.tensor([probability]))

    monkeypatch.setattr(server, "LSTM_MODEL_CACHE", predict)
    monkeypatch.setattr(server, "LSTM_METADATA_CACHE", enrolment)
    monkeypatch.setattr(server, "LSTM_SEQUENCE_CACHE", {
        "X": np.zeros((1, 4, 10), dtype=np.float32),
        "score_missing_mask": np.zeros((1, 4, 3), dtype=np.float32),
    })
    monkeypatch.setattr(server, "LSTM_CHECKPOINT_CACHE", {"feature_mean": np.zeros(10), "feature_std": np.ones(10)})
    result = server.predict_lstm_student(6516, "2014J", "AAA")
    assert result["model_artifact"] == "lstm_risk_classifier.pt"
    assert result["classification_threshold"] == 0.50
    assert result["risk_probability"] == 50.0
    assert result["risk_tier"] == tier


def test_model_evaluation_distinguishes_artifacts_and_report_thresholds():
    with TestClient(server.app) as api:
        response = api.get("/api/model-evaluation")
    assert response.status_code == 200
    evaluation = response.json()
    assert (evaluation["test_presentation"], evaluation["test_enrolments"]) == ("2014J", 9211)
    assert evaluation["threshold_selection_presentation"] == "2014B"
    rows = evaluation["evaluations"]
    assert [(row["model_artifact"], row["threshold"], row["threshold_basis"], row["report"]) for row in rows] == [
        ("risk_classifier.joblib", 0.50, "Reference", "risk_model_metrics.json"),
        ("xgboost_comparison_model.joblib", 0.50, "Reference", "xgboost_comparison_metrics.json"),
        ("lstm_risk_classifier.pt", 0.50, "Reference", "lstm_model_metrics.json"),
        ("xgboost_comparison_model.joblib", 0.40, "Validation-selected", "final_test_evaluation.json"),
        ("lstm_risk_classifier.pt", 0.45, "Validation-selected", "final_test_evaluation.json"),
    ]
    assert rows[0]["confusion_matrix"] == [[4166, 1290], [1522, 2233]]
    assert rows[3]["accuracy"] == pytest.approx(0.67354250352839)
    assert rows[4]["roc_auc"] == pytest.approx(0.6987689190561168)


def test_missing_evaluation_reports_return_unavailable(monkeypatch, tmp_path):
    monkeypatch.setattr(server, "REPORTS_DIR", tmp_path)
    with TestClient(server.app) as api:
        response = api.get("/api/model-evaluation")
    assert response.status_code == 503


def test_feature_families_cover_the_manifest_without_changing_predictor_order():
    data_path = ROOT / "data" / "processed"
    manifest = json.loads((data_path / "feature_manifest.json").read_text(encoding="utf-8"))
    header = pd.read_csv(data_path / "student_features.csv", nrows=0)
    features = manifest["feature_columns"]
    assert feature_columns(order_columns(header)) == features
    assert feature_columns(header) == features
    assert feature_manifest_metadata(features) == {
        "feature_groups": manifest["feature_groups"],
        "feature_descriptions": manifest["feature_descriptions"],
    }
    groups = manifest["feature_groups"]
    assert {key: len(values) for key, values in groups.items()} == {
        "static": 9, "registration": 6, "assessment": 22, "vle": 26,
    }
    grouped = [feature for group in groups.values() for feature in group]
    assert len(grouped) == len(set(grouped)) == 63
    assert set(grouped) == set(features)
    assert "days_cutoff_to_course_end" in groups["registration"]
    assert groups["vle"][-4:] == [f"vle_clicks_wk{week}" for week in range(4)]
    with TestClient(server.app) as api:
        overview = api.get("/api/overview")
    assert overview.status_code == 200
    assert list(overview.json()["feature_families"].values()) == [9, 6, 22, 26]


def test_simulator_declares_the_method_and_keeps_legacy_credits_inert():
    with TestClient(server.app) as api:
        low_credits = api.post("/api/simulate", json={"studied_credits": 30})
        high_credits = api.post("/api/simulate", json={"studied_credits": 120})
        low_score = api.post("/api/simulate", json={"mean_score": 20, "studied_credits": 120})

    assert low_credits.status_code == high_credits.status_code == low_score.status_code == 200
    base = low_credits.json()
    assert base == high_credits.json()
    assert base["estimate_type"] == "illustrative_rule_based"
    assert base["risk_probability"] == 21.6
    assert low_score.json()["risk_probability"] > base["risk_probability"]
