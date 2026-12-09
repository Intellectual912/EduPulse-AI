import numpy as np
import pandas as pd
import pytest
import torch
from fastapi.testclient import TestClient

import server


ROUTES = ("student", "model-predict", "lstm-predict")


class StubXGBoost:
    def predict_proba(self, features):
        probability = features["studied_credits"].iat[0] / 100
        return np.array([[1 - probability, probability]])


def stub_lstm(inputs):
    return torch.logit(inputs[:, 0, 7])


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("EDUPULSE_ENABLE_ENROLMENTS", "1")
    # Distinct values make selecting the wrong enrolment visible in both predictions.
    enrolments = pd.DataFrame(
        [
            (80329, "CCC", "2014B", 10),
            (80329, "CCC", "2014J", 20),
            (80329, "DDD", "2014J", 30),
            (6516, "AAA", "2014J", 40),
        ],
        columns=["id_student", "code_module", "code_presentation", "studied_credits"],
    )
    monkeypatch.setattr(
        server, "DATA", {"df": enrolments, "manifest": {"feature_columns": ["studied_credits"]}}
    )
    monkeypatch.setattr(server, "MODEL_CACHE", StubXGBoost())

    # The LSTM sequence positions follow its own metadata order.
    metadata = enrolments.iloc[[3, 2, 0, 1]].reset_index(drop=True)
    sequences = np.zeros((len(metadata), 4, 10), dtype=np.float32)
    sequences[:, 0, 7] = metadata["studied_credits"] / 100
    monkeypatch.setattr(server, "LSTM_MODEL_CACHE", stub_lstm)
    monkeypatch.setattr(server, "LSTM_METADATA_CACHE", metadata)
    monkeypatch.setattr(
        server,
        "LSTM_SEQUENCE_CACHE",
        {"X": sequences, "score_missing_mask": np.zeros((len(metadata), 4, 3), dtype=np.float32)},
    )
    monkeypatch.setattr(
        server, "LSTM_CHECKPOINT_CACHE", {"feature_mean": np.zeros(10), "feature_std": np.ones(10)}
    )
    with TestClient(server.app) as api:
        yield api


@pytest.mark.parametrize("route", ROUTES)
@pytest.mark.parametrize(("module", "value"), [("CCC", 20), ("DDD", 30)])
def test_full_key_selects_the_requested_2014j_enrolment(client, route, module, value):
    response = client.get(f"/api/{route}/80329", params={"module": module, "presentation": "2014J"})

    assert response.status_code == 200
    data = response.json()
    enrolment = data["student"] if route == "student" else data
    assert (enrolment["id_student"], enrolment["code_module"], enrolment["code_presentation"]) == (
        80329, module, "2014J"
    )
    if route == "student":
        assert enrolment["studied_credits"] == value
        assert data["risk_profile"]["socratic_coaching_prompt"]
    else:
        assert data["risk_probability"] == value


@pytest.mark.parametrize("route", ROUTES)
@pytest.mark.parametrize("params", [{}, {"module": "CCC"}, {"presentation": "2014J"}])
def test_ambiguous_partial_key_returns_conflict(client, route, params):
    response = client.get(f"/api/{route}/80329", params=params)

    assert response.status_code == 409
    assert "Multiple enrolments" in response.json()["detail"]


@pytest.mark.parametrize("route", ROUTES)
def test_nonexistent_combination_returns_not_found(client, route):
    response = client.get(f"/api/{route}/80329", params={"module": "DDD", "presentation": "2014B"})

    assert response.status_code == 404


@pytest.mark.parametrize("route", ROUTES)
@pytest.mark.parametrize("params", [{}, {"presentation": "2014J"}])
def test_legacy_requests_for_a_unique_enrolment(client, route, params):
    response = client.get(f"/api/{route}/6516", params=params)

    assert response.status_code == 200
    data = response.json()
    enrolment = data["student"] if route == "student" else data
    assert (enrolment["id_student"], enrolment["code_module"], enrolment["code_presentation"]) == (
        6516, "AAA", "2014J"
    )
    if route != "student":
        assert data["risk_probability"] == 40.0
