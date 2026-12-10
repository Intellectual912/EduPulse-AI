import os
import uuid
import json
import logging
import joblib
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from contextlib import contextmanager
from datetime import date
from threading import Lock
from typing import Annotated, Optional, Dict, Any, List, Literal
from fastapi import Depends, FastAPI, Query, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StrictInt, StringConstraints, field_validator

from src import cn_diagnostic_service
from src.runtime_limits import ApiBodyLimit, CapacityExceeded, GenerationBudget, SessionStore

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data", "processed")
CUTOFF_DIAGNOSTICS_PATH = os.path.join(DATA_DIR, "cutoff_diagnostics.csv")
REPORTS_DIR = os.path.join(BASE_DIR, "reports")
FIGURES_DIR = os.path.join(REPORTS_DIR, "figures")
WEB_DIR = os.path.join(BASE_DIR, "web")
MODEL_PATH = os.path.join(BASE_DIR, "models", "risk_classifier.joblib")
COMPARISON_XGBOOST_ARTIFACT = "xgboost_comparison_model.joblib"
RISK_TIER_BOUNDARIES = {"moderate": 25, "elevated": 45, "critical": 70}
LSTM_CLASSIFICATION_THRESHOLD = 0.50
MODEL_CACHE = None
XGBOOST_LOAD_LOCK = Lock()
LSTM_MODEL_PATH = os.path.join(
    BASE_DIR, "models", "lstm_risk_classifier.pt"
)
LSTM_SEQUENCE_PATH = os.path.join(
    DATA_DIR, "lstm_sequences.npz"
)
LSTM_METADATA_PATH = os.path.join(
    DATA_DIR, "lstm_sequence_metadata.csv"
)
LSTM_MODEL_CACHE = None
LSTM_CHECKPOINT_CACHE = None
LSTM_SEQUENCE_CACHE = None
LSTM_METADATA_CACHE = None
LSTM_LOAD_LOCK = Lock()
app = FastAPI(
    title="EduPulse AI Web Server",
    description="Early-Warning Academic Risk Classifier & Socratic Coaching Platform",
    version="1.0.0"
)

app.add_middleware(ApiBodyLimit)


@app.exception_handler(RequestValidationError)
async def invalid_api_request(_request, exc):
    return JSONResponse(status_code=422, content={"detail": [
        {
            "loc": error["loc"][:-1] if error["type"] == "extra_forbidden" else error["loc"],
            "type": error["type"],
        }
        for error in exc.errors()
    ]})


def require_enrolments():
    if os.getenv("EDUPULSE_ENABLE_ENROLMENTS") != "1":
        raise HTTPException(503, "Individual enrolment data is disabled on this instance.")


def require_generation():
    if os.getenv("EDUPULSE_ENABLE_AI") != "1":
        raise HTTPException(503, "AI generation is disabled on this instance.")


@contextmanager
def generation_slot():
    try:
        with AI_BUDGET.slot():
            yield
    except CapacityExceeded:
        raise HTTPException(429, "AI generation is busy. Please try again in a minute.",
                            headers={"Retry-After": "60"}) from None

# Global in-memory cache
DATA: Dict[str, Any] = {}
CN_SESSIONS = SessionStore(
    capacity=int(os.getenv("EDUPULSE_CN_MAX_SESSIONS", "64")),
    idle_seconds=int(os.getenv("EDUPULSE_CN_IDLE_TTL_SECONDS", "1800")),
)
AI_BUDGET = GenerationBudget()


class WeeklyLSTM(nn.Module):
    """LSTM classifier for four weekly student activity sequences."""

    def __init__(self, input_size=13, hidden_size=32, dropout=0.2):
        super().__init__()

        self.lstm = nn.LSTM(
            input_size=input_size,
            hidden_size=hidden_size,
            batch_first=True,
        )

        self.dropout = nn.Dropout(dropout)
        self.output = nn.Linear(hidden_size, 1)

    def forward(self, x):
        _, (hidden, _) = self.lstm(x)
        last_hidden = hidden[-1]
        return self.output(self.dropout(last_hidden)).squeeze(1)
def load_lstm_resources():
    with LSTM_LOAD_LOCK:
        if LSTM_MODEL_CACHE is None:
            _load_lstm_resources()


def _load_lstm_resources():
    global LSTM_MODEL_CACHE
    global LSTM_CHECKPOINT_CACHE
    global LSTM_SEQUENCE_CACHE
    global LSTM_METADATA_CACHE

    required_files = [
        LSTM_MODEL_PATH,
        LSTM_SEQUENCE_PATH,
        LSTM_METADATA_PATH,
    ]

    for path in required_files:
        if not os.path.exists(path):
            raise FileNotFoundError(
                f"Required LSTM file not found: {path}"
            )

    checkpoint = torch.load(
        LSTM_MODEL_PATH,
        map_location="cpu",
        weights_only=False,
    )

    model = WeeklyLSTM(
        input_size=checkpoint["input_size"],
        hidden_size=checkpoint["hidden_size"],
        dropout=checkpoint["dropout"],
    )

    model.load_state_dict(checkpoint["model_state_dict"])
    model.eval()

    sequences = np.load(LSTM_SEQUENCE_PATH)

    metadata = pd.read_csv(LSTM_METADATA_PATH)

    LSTM_CHECKPOINT_CACHE = checkpoint
    LSTM_SEQUENCE_CACHE = sequences
    LSTM_METADATA_CACHE = metadata
    LSTM_MODEL_CACHE = model

def load_data():
    csv_path = os.path.join(DATA_DIR, "student_features.csv")
    if os.path.exists(csv_path):
        df = pd.read_csv(csv_path)
        # Convert numeric NaN to None for clean JSON serialization
        DATA["df"] = df
    else:
        DATA["df"] = pd.DataFrame()

    manifest_path = os.path.join(DATA_DIR, "feature_manifest.json")
    if os.path.exists(manifest_path):
        with open(manifest_path, "r", encoding="utf-8") as f:
            DATA["manifest"] = json.load(f)
    else:
        DATA["manifest"] = {}

    if os.path.isfile(CUTOFF_DIAGNOSTICS_PATH):
        DATA["cutoff"] = pd.read_csv(CUTOFF_DIAGNOSTICS_PATH).to_dict(orient="records")
    else:
        DATA["cutoff"] = []
    corrected_path = os.path.join(DATA_DIR, "cutoff_diagnostics_v2.csv")
    if os.path.isfile(corrected_path):
        rows = pd.read_csv(corrected_path)
        DATA["cutoff_v2"] = rows.astype(object).where(rows.notna(), None).to_dict(orient="records")
    else:
        DATA["cutoff_v2"] = []

load_data()

class SimulationInput(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    vle_clicks_total: float = 300.0
    vle_active_days: float = 10.0
    vle_days_since_last_activity: float = 3.0
    assessment_submission_rate: float = 1.0
    mean_score: float = 65.0
    late_submission_rate: float = 0.0
    num_of_prev_attempts: int = 0
    studied_credits: int = Field(default=60, description="Legacy input accepted for compatibility. The simulator does not use it.")
class RAGQuestionInput(BaseModel):
    question: str = Field(max_length=2000)
    subject: Optional[str] = Field(default=None, max_length=64)
    top_k: int = 5

class CNSessionInput(BaseModel):
    module: Optional[StrictInt] = None


class CNAnswerInput(BaseModel):
    session_id: str = Field(max_length=80)
    question_id: str = Field(max_length=80)
    selected_option: str = Field(max_length=16)


class CNStudyPlanInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    study_date: date
    available_minutes: StrictInt = 30

    @field_validator("study_date", mode="before")
    @classmethod
    def validate_study_date(cls, value):
        if isinstance(value, str):
            try:
                parsed = date.fromisoformat(value)
                if parsed.isoformat() == value:
                    return parsed
            except ValueError:
                pass
        raise ValueError("Use a valid study date in YYYY-MM-DD format.")

    @field_validator("available_minutes")
    @classmethod
    def validate_available_minutes(cls, value):
        if value not in (15, 30, 45, 60):
            raise ValueError("Available minutes must be 15, 30, 45, or 60.")
        return value


class CNPracticeInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    concept_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,80}$")
    module: StrictInt = Field(gt=0)
    mode: Literal["practice", "guided"] = "practice"


class CNPracticeAnswerInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    selected_option: Literal["A", "B", "C", "D"]


class CNGuideHint(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    action: Literal["hint"]
    revision: StrictInt = Field(ge=0, le=3)


class CNGuideChoice(CNPracticeAnswerInput):
    model_config = ConfigDict(extra="forbid", strict=True)
    action: Literal["predict", "reveal"]
    revision: StrictInt = Field(ge=0, le=3)
    reasoning: Annotated[str, StringConstraints(max_length=600, strip_whitespace=True)] = ""

@app.get("/api/health")
def health():
    return {
        "status": "online",
        "service": "EduPulse-AI Dev Server",
        "dataset_rows": len(DATA.get("df", [])),
        "cutoff_day": 28,
        "features_count": len(DATA.get("manifest", {}).get("feature_columns", [])),
        "access_configuration": {
            "individual_enrolments_enabled": os.getenv("EDUPULSE_ENABLE_ENROLMENTS") == "1",
            "ai_generation_enabled": os.getenv("EDUPULSE_ENABLE_AI") == "1",
        },
        "resource_availability": {
            "cutoff_diagnostics": {
                "file_present": os.path.isfile(CUTOFF_DIAGNOSTICS_PATH),
                "table_loaded": bool(DATA.get("cutoff")),
            },
            "cutoff_diagnostics_v2": {
                "file_present": os.path.isfile(os.path.join(DATA_DIR, "cutoff_diagnostics_v2.csv")),
                "table_loaded": bool(DATA.get("cutoff_v2")),
            },
            "cn_diagnostics": {
                "concept_catalog_present": cn_diagnostic_service.CONCEPT_CATALOG_PATH.is_file(),
                "question_bank_present": cn_diagnostic_service.QUESTION_BANK_PATH.is_file(),
            },
            "rag_index": {
                "chunks_present": os.path.isfile(os.path.join(DATA_DIR, "rag_chunks.jsonl")),
                "embeddings_present": os.path.isfile(os.path.join(DATA_DIR, "rag_embeddings.npy")),
            },
            "prediction_artifacts": {
                "xgboost_present": os.path.isfile(MODEL_PATH),
                "weekly_lstm_files_present": all(os.path.isfile(path) for path in (
                    LSTM_MODEL_PATH, LSTM_SEQUENCE_PATH, LSTM_METADATA_PATH
                )),
            },
        },
    }

@app.get("/api/overview")
def get_overview():
    df: pd.DataFrame = DATA.get("df")
    if df.empty:
        raise HTTPException(status_code=500, detail="Data not loaded")

    total_enrolments = int(len(df))
    at_risk_count = int(df["target_at_risk"].sum())
    at_risk_prevalence = round(float(at_risk_count / total_enrolments) * 100, 2)

    # Outcomes breakdown
    outcomes = df["final_result"].value_counts().to_dict()

    # Module breakdown
    module_stats = []
    for mod, group in df.groupby("code_module"):
        count = len(group)
        risk_cnt = int(group["target_at_risk"].sum())
        module_stats.append({
            "module": mod,
            "total": count,
            "at_risk": risk_cnt,
            "risk_rate": round((risk_cnt / count) * 100, 1),
            "safe_count": count - risk_cnt,
            "avg_score": round(float(group["mean_score"].dropna().mean()), 1) if not group["mean_score"].dropna().empty else 0,
            "avg_clicks": round(float(group["vle_clicks_total"].mean()), 1)
        })

    # Presentation breakdown
    presentation_stats = []
    for pres, group in df.groupby("code_presentation"):
        count = len(group)
        risk_cnt = int(group["target_at_risk"].sum())
        presentation_stats.append({
            "presentation": pres,
            "total": count,
            "at_risk": risk_cnt,
            "risk_rate": round((risk_cnt / count) * 100, 1)
        })

    groups = DATA.get("manifest", {}).get("feature_groups", {})
    feature_families = {
        "Demographic Attributes": len(groups.get("static", [])),
        "Registration Timing": len(groups.get("registration", [])),
        "Windowed Assessments": len(groups.get("assessment", [])),
        "VLE Engagement & Velocity": len(groups.get("vle", [])),
    }

    # Comparative Averages (Safe vs At-Risk)
    safe_df = df[df["target_at_risk"] == 0]
    risk_df = df[df["target_at_risk"] == 1]

    comparative = {
        "vle_clicks_total": {
            "safe": round(float(safe_df["vle_clicks_total"].mean()), 1),
            "risk": round(float(risk_df["vle_clicks_total"].mean()), 1)
        },
        "vle_active_days": {
            "safe": round(float(safe_df["vle_active_days"].mean()), 1),
            "risk": round(float(risk_df["vle_active_days"].mean()), 1)
        },
        "mean_score": {
            "safe": round(float(safe_df["mean_score"].dropna().mean()), 1),
            "risk": round(float(risk_df["mean_score"].dropna().mean()), 1)
        },
        "submission_rate": {
            "safe": round(float(safe_df["assessment_submission_rate"].mean()) * 100, 1),
            "risk": round(float(risk_df["assessment_submission_rate"].mean()) * 100, 1)
        },
        "days_since_activity": {
            "safe": round(float(safe_df["vle_days_since_last_activity"].dropna().mean()), 1),
            "risk": round(float(risk_df["vle_days_since_last_activity"].dropna().mean()), 1)
        },
        "late_submission_rate": {
            "safe": round(float(safe_df["late_submission_rate"].dropna().mean()) * 100, 1),
            "risk": round(float(risk_df["late_submission_rate"].dropna().mean()) * 100, 1)
        }
    }

    # Demographics risk rates
    demo_gender = []
    for g, grp in df.groupby("gender"):
        demo_gender.append({
            "category": "Female" if g == "F" else "Male",
            "total": len(grp),
            "risk_rate": round(float(grp["target_at_risk"].mean()) * 100, 1)
        })

    demo_education = []
    for edu, grp in df.groupby("highest_education"):
        demo_education.append({
            "category": edu,
            "total": len(grp),
            "risk_rate": round(float(grp["target_at_risk"].mean()) * 100, 1)
        })
    demo_education.sort(key=lambda x: x["risk_rate"], reverse=True)

    demo_age = []
    for age, grp in df.groupby("age_band"):
        demo_age.append({
            "category": age,
            "total": len(grp),
            "risk_rate": round(float(grp["target_at_risk"].mean()) * 100, 1)
        })

    return {
        "total_enrolments": total_enrolments,
        "at_risk_count": at_risk_count,
        "on_track_count": total_enrolments - at_risk_count,
        "at_risk_prevalence": at_risk_prevalence,
        "outcomes": outcomes,
        "module_stats": module_stats,
        "presentation_stats": presentation_stats,
        "feature_families": feature_families,
        "comparative": comparative,
        "demographics": {
            "gender": demo_gender,
            "education": demo_education,
            "age": demo_age
        }
    }

@app.get("/api/students", dependencies=[Depends(require_enrolments)])
def get_students(
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=5, le=100),
    search: Annotated[Optional[str], Query(max_length=32)] = None,
    module: Optional[str] = "all",
    presentation: Optional[str] = "all",
    risk: Optional[str] = "all",
    sort_by: Optional[str] = "id_student",
    sort_dir: Optional[str] = "asc"
):
    df: pd.DataFrame = DATA.get("df")
    if df.empty:
        raise HTTPException(status_code=500, detail="Data not loaded")

    sub = df

    if search:
        s_clean = search.strip()
        sub = sub[sub["id_student"].astype(str).str.contains(s_clean, regex=False)]

    if module and module != "all":
        sub = sub[sub["code_module"] == module]

    if presentation and presentation != "all":
        sub = sub[sub["code_presentation"] == presentation]

    if risk and risk != "all":
        if risk == "at_risk":
            sub = sub[sub["target_at_risk"] == 1]
        elif risk == "safe":
            sub = sub[sub["target_at_risk"] == 0]

    # Sorting
    ascending = (sort_dir.lower() == "asc")
    if sort_by in COHORT_SORT_FIELDS:
        sub = sub.sort_values(by=sort_by, ascending=ascending, na_position="last")

    total_count = len(sub)
    total_pages = max(1, (total_count + limit - 1) // limit)
    offset = (page - 1) * limit
    page_df = sub.iloc[offset:offset + limit]

    columns_to_return = [
        "id_student", "code_module", "code_presentation", "gender", "highest_education",
        "mean_score", "vle_clicks_total", "vle_active_days", "assessment_submission_rate",
        "n_late_submissions", "vle_days_since_last_activity", "final_result", "target_at_risk"
    ]

    records = []
    for _, row in page_df.iterrows():
        rec = {}
        for col in columns_to_return:
            val = row[col]
            if pd.isna(val):
                rec[col] = None
            elif isinstance(val, (np.integer, int)):
                rec[col] = int(val)
            elif isinstance(val, (np.floating, float)):
                rec[col] = round(float(val), 2)
            else:
                rec[col] = str(val)
        records.append(rec)

    return {
        "page": page,
        "limit": limit,
        "total": total_count,
        "total_pages": total_pages,
        "students": records
    }

def find_enrolment(
    records: pd.DataFrame,
    id_student: int,
    module: Optional[str],
    presentation: Optional[str],
) -> pd.DataFrame:
    """Resolve one enrolment and retain its original row index for sequence lookup."""
    matches = records.loc[records["id_student"] == id_student]
    if module is not None:
        matches = matches.loc[matches["code_module"] == module]
    if presentation is not None:
        matches = matches.loc[matches["code_presentation"] == presentation]

    if matches.empty:
        raise HTTPException(status_code=404, detail="No enrolment matches the supplied identity.")
    if len(matches) > 1:
        raise HTTPException(
            status_code=409,
            detail="Multiple enrolments match the supplied identity. Select a unique module and presentation.",
        )
    return matches


COHORT_SORT_FIELDS = frozenset({
    "id_student", "mean_score", "vle_clicks_total", "vle_active_days",
    "assessment_submission_rate", "vle_days_since_last_activity", "n_late_submissions", "target_at_risk",
})
STUDENT_DETAIL_FIELDS = (
    "id_student", "code_module", "code_presentation", "gender", "age_band",
    "highest_education", "imd_band", "studied_credits", "num_of_prev_attempts",
    "registration_days_before_start", "n_assessments_due", "n_assessments_graded",
    "assessment_submission_rate", "mean_score", "n_late_submissions", "vle_clicks_total",
    "vle_active_days", "vle_days_since_last_activity", "vle_clicks_precourse",
    "vle_clicks_forum", "vle_clicks_content", "final_result", "target_at_risk",
)


@app.get("/api/student/{id_student}", dependencies=[Depends(require_enrolments)])
def get_student_detail(
    id_student: int,
    presentation: Annotated[Optional[str], Query(min_length=5, max_length=5)] = None,
    module: Optional[str] = None,
):
    df: pd.DataFrame = DATA.get("df")
    if df.empty:
        raise HTTPException(status_code=500, detail="Data not loaded")

    row = find_enrolment(df, id_student, module, presentation).iloc[0]
    data_dict = {}
    for col in STUDENT_DETAIL_FIELDS:
        if col not in row:
            continue
        val = row[col]
        if pd.isna(val):
            data_dict[col] = None
        elif isinstance(val, (np.integer, int)):
            data_dict[col] = int(val)
        elif isinstance(val, (np.floating, float)):
            data_dict[col] = round(float(val), 2)
        else:
            data_dict[col] = str(val)

    # Risk diagnosis & Drivers
    drivers = []
    protective = []

    # VLE activity check
    clicks = data_dict.get("vle_clicks_total") or 0
    days_inactive = data_dict.get("vle_days_since_last_activity")
    if clicks < 100:
        drivers.append({"factor": "Critically Low VLE Engagement", "impact": "High", "detail": f"Only {clicks} clicks recorded up to Day 28 (cohort average is ~390)"})
    elif clicks > 450:
        protective.append({"factor": "Strong VLE Engagement", "detail": f"{clicks} total clicks (top tier for Day 28)"})

    if days_inactive is not None and days_inactive > 14:
        drivers.append({"factor": "Extended Study Disengagement", "impact": "High", "detail": f"No learning activity for {days_inactive} days prior to cutoff"})
    elif days_inactive is not None and days_inactive <= 3:
        protective.append({"factor": "Recent Active Presence", "detail": f"Active within the last {days_inactive} days"})

    # Assessment checks
    sub_rate = data_dict.get("assessment_submission_rate")
    mean_sc = data_dict.get("mean_score")
    n_due = data_dict.get("n_assessments_due") or 0
    late_cnt = data_dict.get("n_late_submissions") or 0

    if n_due > 0:
        if sub_rate is not None and sub_rate < 1.0:
            drivers.append({"factor": "Missed Mandatory Assessment", "impact": "Critical", "detail": f"Only completed {sub_rate * 100:.0f}% of due assessments"})
        if mean_sc is not None:
            if mean_sc < 50:
                drivers.append({"factor": "Failing Early Assessment Score", "impact": "High", "detail": f"Mean score is {mean_sc:.1f} / 100 (pass threshold is 40)"})
            elif mean_sc >= 75:
                protective.append({"factor": "High Early Graded Score", "detail": f"Strong score of {mean_sc:.1f} on initial coursework"})
        if late_cnt > 0:
            drivers.append({"factor": "Late Coursework Submission", "impact": "Medium", "detail": f"{late_cnt} assessment(s) turned in past official deadline"})

    # Prior attempts
    prev_att = data_dict.get("num_of_prev_attempts") or 0
    if prev_att > 0:
        drivers.append({"factor": "Repeat Enrolment History", "impact": "Medium", "detail": f"{prev_att} previous unsuccessful attempt(s) on this course"})

    
    # Archetype classification & Socratic Coach Blueprint
    # Decisions use day-28 information, not the eventual outcome.
    
    if clicks < 60 and (sub_rate is None or sub_rate < 0.5):
        archetype = "Disengaged Inactive (Ghosting Risk)"
        coaching_strategy = "Re-engagement & Barrier Identification"
        intervention_action = (
            "Contact the student to identify access, personal or workload "
            "barriers. Arrange a short advisor check-in."
        )
        socratic_prompt = (
            f"Hi {data_dict.get('id_student')}, we noticed limited "
            "course activity. Is anything preventing you from accessing "
            "or progressing through your learning materials?"
        )
    
    elif n_due > 0 and sub_rate is not None and sub_rate < 1.0:
        archetype = "Assessment Completion Risk"
        coaching_strategy = "Assessment Recovery & Barrier Identification"
        intervention_action = (
            "Identify outstanding assessments, understand why they were "
            "missed, and create a realistic completion plan with the student."
        )
        socratic_prompt = (
            f"Hi {data_dict.get('id_student')}, our records show that "
            f"you completed {sub_rate * 100:.0f}% of the assessments due "
            "by day 28. What made completing the remaining assessment(s) "
            "difficult, and what support would help you complete them?"
        )
    
    elif mean_sc is not None and mean_sc < 55:
        archetype = "Academic Struggler (Concept Gap)"
        coaching_strategy = "Targeted Socratic Scaffolding & Formative Remediation"
        intervention_action = (
            "Identify foundational concept gaps and provide a diagnostic "
            "quiz followed by targeted practice."
        )
        socratic_prompt = (
            "Which concept in your initial coursework did you find most "
            "difficult? Let's work through a practice question together."
        )
    
    elif late_cnt > 0 or (days_inactive is not None and days_inactive > 7):
        archetype = "Pacing & Time Management Risk"
        coaching_strategy = "Milestone Chunking & Study Routine Structuring"
        intervention_action = (
            "Create a seven-day study schedule with manageable daily milestones."
        )
        socratic_prompt = (
            "What is the biggest obstacle to maintaining your study routine? "
            "Let's plan your next learning milestone."
        )
    
    else:
        archetype = "Engaged Learner ? Monitor Progress"
        coaching_strategy = "Positive Reinforcement & Advanced Challenge"
        intervention_action = (
            "Maintain regular monitoring and provide optional enrichment "
            "material to sustain momentum."
        )
        socratic_prompt = (
        "Your learning activity shows encouraging engagement. "
        "Which topic would you like to explore more deeply?"
    )
    # Historical outcome metadata only; not used for coaching decisions.
    is_at_risk = bool(data_dict.get("target_at_risk") == 1)

    return {
        "student": data_dict,
        "risk_profile": {
            "is_at_risk": is_at_risk,
            "final_outcome": data_dict.get("final_result"),
            "risk_drivers": drivers,
            "protective_factors": protective,
            "archetype": archetype,
            "coaching_strategy": coaching_strategy,
            "recommended_action": intervention_action,
            "socratic_coaching_prompt": socratic_prompt
        }
    }

@app.get("/api/cutoff-diagnostics")
def get_cutoff_diagnostics():
    records = DATA.get("cutoff", [])
    corrected = DATA.get("cutoff_v2", [])
    explanation = {
        "selected_cutoff": 28,
        "rationale": "Day 28 was selected using descriptive data availability and the scheduled time remaining. Predictive performance across the five cutoffs and intervention effectiveness have not been established.",
        "comparisons": [
            {
                "day": row["cutoff_day"],
                "verdict": "Selected observation cutoff" if row["cutoff_day"] == 28 else "Descriptive reference window",
                "issue": (
                    f'{row["eligible_with_recorded_grade"]:,} of {row["eligible_enrolments"]:,} eligible '
                    "enrolments had qualifying recorded grades."
                    if row.get("eligible_enrolments") else "Eligible-cohort grade coverage is unavailable."
                ),
            }
            for row in corrected
        ]
    }
    return {
        "table": records,
        "table_methodology": "Legacy v1. Grade coverage used all original enrolments. The historical click denominator sums overlapping windows. Use corrected.table for analysis.",
        "analysis": explanation,
        "corrected": {"version": 2, "table": corrected, "methodology": {
            "assessment": "Eligible enrolments at each cutoff, including those without due work. Qualifying assessments were due and submitted by the cutoff and have a recorded score. Release dates are unavailable.",
            "vle": "Retrospective share of clicks through the cutoff in the fixed full OULAD VLE log, including pre-course days in both totals.",
            "duration": "Scheduled days remaining from courses.csv, weighted equally across represented module-presentations.",
        }},
    }

@app.get("/api/features")
def get_features():
    manifest = DATA.get("manifest", {})
    return manifest


@app.get("/api/model-evaluation")
def get_model_evaluation():
    """Present aggregate held-out evidence with explicit artifact provenance."""
    def read_report(filename):
        with open(os.path.join(REPORTS_DIR, filename), encoding="utf-8") as file:
            return json.load(file)

    metric_keys = ("accuracy", "balanced_accuracy", "precision", "recall", "f1",
                   "roc_auc", "average_precision", "confusion_matrix")
    try:
        serving_file = "risk_model_metrics.json"
        comparison_file = "xgboost_comparison_metrics.json"
        lstm_file = "lstm_model_metrics.json"
        final_file = "final_test_evaluation.json"
        serving = read_report(serving_file)
        comparison = read_report(comparison_file)
        lstm = read_report(lstm_file)
        final = read_report(final_file)
        lstm_artifact = os.path.basename(LSTM_MODEL_PATH)
        rows = [
            ("Serving XGBoost", os.path.basename(MODEL_PATH), serving["threshold"],
             "Reference", serving_file, serving),
            ("Offline comparison XGBoost", COMPARISON_XGBOOST_ARTIFACT, 0.50,
             "Reference", comparison_file, comparison["test_metrics"]),
            ("Weekly LSTM", lstm_artifact, lstm["classification_threshold"],
             "Reference", lstm_file, lstm["test_metrics"]),
            ("Offline comparison XGBoost", COMPARISON_XGBOOST_ARTIFACT, final["thresholds"]["XGBoost"],
             "Validation-selected", final_file, final["models"]["XGBoost"]),
            ("Weekly LSTM", lstm_artifact, final["thresholds"]["LSTM"],
             "Validation-selected", final_file, final["models"]["LSTM"]),
        ]
        return {
            "dataset": final["dataset"],
            "test_presentation": final["test_presentation"],
            "test_enrolments": final["test_students"],
            "positive_class": final["positive_class"],
            "threshold_selection_presentation": final["threshold_selection_presentation"],
            "evaluations": [
                {"model": name, "model_artifact": artifact, "threshold": threshold,
                 "threshold_basis": basis, "report": filename,
                 **{key: metrics[key] for key in metric_keys}}
                for name, artifact, threshold, basis, filename, metrics in rows
            ],
        }
    except (OSError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=503, detail="Saved model evaluation reports are unavailable.") from exc


@app.get("/api/model-predict/{id_student}", dependencies=[Depends(require_enrolments)])
def predict_saved_student(
    id_student: int,
    presentation: Annotated[Optional[str], Query(min_length=5, max_length=5)] = None,
    module: Optional[str] = None,
):
    global MODEL_CACHE

    df = DATA.get("df")
    manifest = DATA.get("manifest", {})
    features = manifest.get("feature_columns", [])

    if df is None or df.empty:
        raise HTTPException(
            status_code=503,
            detail="Student dataset is not loaded."
        )

    if not features:
        raise HTTPException(
            status_code=500,
            detail="Feature list is missing from the manifest."
        )

    enrolment = find_enrolment(df, id_student, module, presentation)

    with XGBOOST_LOAD_LOCK:
        if MODEL_CACHE is None:
            try:
                MODEL_CACHE = joblib.load(MODEL_PATH)
            except Exception as exc:
                logging.getLogger(__name__).warning("XGBoost artifact unavailable (%s)", type(exc).__name__)
                raise HTTPException(503, "Trained XGBoost model is unavailable.") from None

    student_features = enrolment.loc[:, features].copy()

    try:
        probability = float(
            MODEL_CACHE.predict_proba(student_features)[0, 1]
        )
    except Exception as exc:
        logging.getLogger(__name__).warning("XGBoost prediction failed (%s)", type(exc).__name__)
        raise HTTPException(500, "XGBoost prediction failed.") from None

    risk_percent = round(probability * 100, 1)

    if risk_percent >= RISK_TIER_BOUNDARIES["critical"]:
        tier = "Critical Risk"
    elif risk_percent >= RISK_TIER_BOUNDARIES["elevated"]:
        tier = "Elevated Risk"
    elif risk_percent >= RISK_TIER_BOUNDARIES["moderate"]:
        tier = "Moderate Risk"
    else:
        tier = "Low Risk"

    return {
        "id_student": id_student,
        "code_module": enrolment["code_module"].iat[0],
        "code_presentation": enrolment["code_presentation"].iat[0],
        "model": "Trained XGBoost pipeline",
        "model_artifact": os.path.basename(MODEL_PATH),
        "risk_probability": risk_percent,
        "risk_tier": tier,
        "risk_tier_boundaries_percent": RISK_TIER_BOUNDARIES,
        "prediction_source": "Saved model using day-28 OULAD features",
        "target_definition": "Final course outcome is Fail or Withdrawn",
        "limitation": (
            "This model uses OULAD data and has not been validated "
            "on VTU students."
        )
    }

@app.get("/api/lstm-predict/{id_student}", dependencies=[Depends(require_enrolments)])
def predict_lstm_student(
    id_student: int,
    presentation: Annotated[Optional[str], Query(min_length=5, max_length=5)] = None,
    module: Optional[str] = None,
):
    try:
        load_lstm_resources()
    except Exception as exc:
        logging.getLogger(__name__).warning("LSTM artifacts unavailable (%s)", type(exc).__name__)
        raise HTTPException(503, "LSTM resources are unavailable.") from None

    enrolment = find_enrolment(LSTM_METADATA_CACHE, id_student, module, presentation)
    student_index = int(enrolment.index[0])

    X = LSTM_SEQUENCE_CACHE["X"][student_index].astype(np.float32)
    score_mask = LSTM_SEQUENCE_CACHE[
        "score_missing_mask"
    ][student_index].astype(np.float32)

    # Reproduce the exact training preprocessing.
    X[:, :7] = np.log1p(np.maximum(X[:, :7], 0))

    mean = LSTM_CHECKPOINT_CACHE["feature_mean"]
    std = LSTM_CHECKPOINT_CACHE["feature_std"]

    X_normalized = (X - mean.reshape(1, 10)) / std.reshape(1, 10)

    X_final = np.concatenate(
        [X_normalized, score_mask],
        axis=1
    ).astype(np.float32)

    try:
        input_tensor = torch.from_numpy(X_final).unsqueeze(0)

        with torch.no_grad():
            logits = LSTM_MODEL_CACHE(input_tensor)
            probability = torch.sigmoid(logits).item()

    except Exception as exc:
        logging.getLogger(__name__).warning("LSTM prediction failed (%s)", type(exc).__name__)
        raise HTTPException(500, "LSTM prediction failed.") from None

    risk_percent = round(probability * 100, 1)
    is_at_risk = probability >= LSTM_CLASSIFICATION_THRESHOLD

    return {
        "id_student": id_student,
        "code_module": enrolment["code_module"].iat[0],
        "code_presentation": enrolment["code_presentation"].iat[0],
        "model": "Trained Weekly LSTM",
        "model_artifact": os.path.basename(LSTM_MODEL_PATH),
        "risk_probability": risk_percent,
        "risk_tier": (
            "At Risk" if is_at_risk else "On Track"
        ),
        "classification_threshold": LSTM_CLASSIFICATION_THRESHOLD,
        "prediction_source": (
            "Saved LSTM model using four weeks of OULAD activity sequences"
        ),
        "target_definition": "Final course outcome is Fail or Withdrawn",
        "limitation": (
            "This model uses OULAD data and has not been validated "
            "on VTU students."
        )
    }

@app.post("/api/simulate")
def simulate_risk(inp: SimulationInput):
    # Illustrative rules anchored to the OULAD cohort base rate.
    log_odds = -0.237

    # VLE clicks effect (strong negative)
    # Average clicks is ~390. Below 100 increases risk significantly, above 500 reduces risk.
    if inp.vle_clicks_total < 80:
        log_odds += 1.35
    elif inp.vle_clicks_total < 250:
        log_odds += 0.65
    elif inp.vle_clicks_total > 600:
        log_odds -= 0.95
    else:
        log_odds -= 0.25

    # Active days
    if inp.vle_active_days < 5:
        log_odds += 0.85
    elif inp.vle_active_days > 14:
        log_odds -= 0.70

    # Inactivity recency
    if inp.vle_days_since_last_activity > 14:
        log_odds += 1.10
    elif inp.vle_days_since_last_activity <= 2:
        log_odds -= 0.50

    # Assessment submission rate
    if inp.assessment_submission_rate < 0.5:
        log_odds += 1.40
    elif inp.assessment_submission_rate >= 1.0:
        log_odds -= 0.80

    # Mean score
    if inp.mean_score < 40:
        log_odds += 1.20
    elif inp.mean_score < 55:
        log_odds += 0.50
    elif inp.mean_score >= 75:
        log_odds -= 0.90

    # Late submission
    if inp.late_submission_rate > 0:
        log_odds += (inp.late_submission_rate * 0.75)

    # Previous attempts
    if inp.num_of_prev_attempts > 0:
        log_odds += (inp.num_of_prev_attempts * 0.45)

    # Convert log odds to probability
    prob = 1.0 / (1.0 + np.exp(-log_odds))
    prob_pct = round(float(prob) * 100, 1)

    if prob_pct >= RISK_TIER_BOUNDARIES["critical"]:
        tier = "Critical Risk"
        badge_color = "red"
        advice = "These inputs trigger the highest illustrative risk tier. Consider a prompt tutor check-in."
    elif prob_pct >= RISK_TIER_BOUNDARIES["elevated"]:
        tier = "Elevated Risk"
        badge_color = "amber"
        advice = "Student is showing warning signs in coursework pacing or study frequency. Recommend automated tutor nudge."
    elif prob_pct >= RISK_TIER_BOUNDARIES["moderate"]:
        tier = "Moderate Risk"
        badge_color = "blue"
        advice = "Student is generally keeping up but monitoring is recommended around upcoming assignment deadlines."
    else:
        tier = "Low Risk (On Track)"
        badge_color = "emerald"
        advice = "Student demonstrates strong study habits, regular platform engagement, and solid early assessment scores."

    return {
        "risk_probability": prob_pct,
        "risk_tier": tier,
        "estimate_type": "illustrative_rule_based",
        "badge_color": badge_color,
        "advisory_recommendation": advice,
        "key_factors": [
            {"factor": "VLE Clicks Input", "value": f"{inp.vle_clicks_total:.0f} clicks"},
            {"factor": "Active Study Days", "value": f"{inp.vle_active_days:.0f} of 28 days"},
            {"factor": "Days Since Last Login", "value": f"{inp.vle_days_since_last_activity:.0f} days ago"},
            {"factor": "Assessment Completion", "value": f"{inp.assessment_submission_rate * 100:.0f}% submitted"},
            {"factor": "Coursework Score", "value": f"{inp.mean_score:.1f} / 100"}
        ]
    }

# Mount static figures
if os.path.exists(FIGURES_DIR):
    app.mount("/figures", StaticFiles(directory=FIGURES_DIR), name="figures")

# Mount frontend
@app.post("/api/knowledge-tracing/demo")
def knowledge_tracing_demo(payload: dict):
    """Demonstrate BKT on a supplied response sequence; not real student data."""
    from src.knowledge_tracing import BKTParameters, trace_skill

    responses = payload.get("responses")
    if not isinstance(responses, list) or not 1 <= len(responses) <= 200:
        raise HTTPException(
            status_code=400,
            detail="'responses' must contain between 1 and 200 true/false values."
        )
    if any(type(item) is not bool for item in responses):
        raise HTTPException(
            status_code=400,
            detail="Every response must be a JSON boolean: true or false."
        )

    parameters = BKTParameters()
    history = trace_skill(responses, parameters)

    return {
        "model": "Bayesian Knowledge Tracing (BKT)",
        "mode": "demonstration",
        "responses": responses,
        "mastery_after_each_response": history,
        "final_mastery_percent": round(history[-1] * 100, 2),
        "parameters": {
            "initial_mastery": parameters.initial_mastery,
            "learn_probability": parameters.learn_probability,
            "guess_probability": parameters.guess_probability,
            "slip_probability": parameters.slip_probability,
        },
        "limitation": (
            "Demonstration only. No verified assessment-to-concept mapping "
            "or real student mastery validation is connected yet."
        ),
    }
def _load_cn_diagnostics(module=None):
    try:
        return cn_diagnostic_service.CNDiagnosticService(module=module)
    except (OSError, ValueError, KeyError, TypeError) as exc:
        logging.getLogger(__name__).warning("CN diagnostic resources unavailable (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=503,
            detail="Computer Networks diagnostic resources are unavailable.",
        ) from None


@contextmanager
def cn_session(session_id: str):
    with CN_SESSIONS.lease(session_id) as service:
        if service is None:
            raise HTTPException(404, "Diagnostic session not found or expired.")
        yield service


def lease_cn_session(session_id: str):
    with cn_session(session_id) as service:
        yield service


ActiveCNSession = Annotated[cn_diagnostic_service.CNDiagnosticService, Depends(lease_cn_session)]


@app.get("/api/cn-knowledge-tracing/modules")
def get_cn_diagnostic_modules():
    """Return counts from the installed diagnostic resources."""
    return {"modules": _load_cn_diagnostics().get_module_inventory()}


@app.post("/api/cn-knowledge-tracing/sessions")
def start_cn_diagnostic_session(payload: CNSessionInput):
    """Start an independent Computer Networks diagnostic session."""
    def load_session():
        service = _load_cn_diagnostics(payload.module)
        questions = service.get_questions()
        if not questions:
            raise HTTPException(400, "No diagnostic questions found for this module.")
        return service

    try:
        session_id, service = CN_SESSIONS.create(load_session)
    except CapacityExceeded:
        raise HTTPException(503, "The diagnostic is at session capacity. Please try again later.") from None

    return {
        "session_id": session_id,
        "mode": "demonstration",
        "module": payload.module,
        "questions": service.get_questions(),
        "idle_timeout_seconds": CN_SESSIONS.idle_seconds,
        "limitation": (
            "In-memory demonstration session. Progress is lost after inactivity or a server restart. "
            "Concept mappings and questions "
            "are pending faculty verification."
        ),
    }


@app.post("/api/cn-knowledge-tracing/answer")
def submit_cn_diagnostic_answer(payload: CNAnswerInput):
    """Submit one answer and update the session's concept mastery."""
    with cn_session(payload.session_id) as service:
        try:
            return service.submit_answer(payload.question_id, payload.selected_option)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None


@app.get("/api/cn-knowledge-tracing/sessions/{session_id}/mastery")
def get_cn_session_mastery(session_id: str, service: ActiveCNSession):
    """Return the concept mastery report for one diagnostic session."""
    return {
        "session_id": session_id,
        "mode": "demonstration",
        **service.get_reports(),
    }


@app.post("/api/cn-knowledge-tracing/sessions/{session_id}/study-plan")
def create_cn_study_plan(session_id: str, payload: CNStudyPlanInput, service: ActiveCNSession):
    """Create a deterministic schedule from the current diagnostic evidence."""
    return {
        "session_id": session_id,
        **service.get_study_plan(payload.study_date, payload.available_minutes),
    }

@app.post("/api/cn-knowledge-tracing/sessions/{session_id}/practice")
def create_cn_practice(session_id: str, payload: CNPracticeInput, service: ActiveCNSession):
    require_generation()
    try:
        with generation_slot():
            item = service.create_practice(payload.concept_id, payload.module, guided=payload.mode == "guided")
    except HTTPException:
        raise
    except cn_diagnostic_service.PracticeConceptNotFound as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from None
    except cn_diagnostic_service.PracticeConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None
    except Exception as exc:
        logging.getLogger(__name__).warning("CN practice unavailable (%s)", type(exc).__name__)
        item = {"status": "generation_unavailable"}
    return {"session_id": session_id, **item}


@app.post("/api/cn-knowledge-tracing/sessions/{session_id}/practice/{item_id}/answer")
def check_cn_practice_answer(item_id: uuid.UUID, payload: CNPracticeAnswerInput, service: ActiveCNSession):
    try:
        return service.check_practice_answer(item_id, payload.selected_option)
    except cn_diagnostic_service.PracticeBusy:
        raise HTTPException(status_code=409, detail={"code": "practice_busy"}) from None
    except cn_diagnostic_service.PracticeConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None


@app.post("/api/cn-knowledge-tracing/sessions/{session_id}/practice/{item_id}/guide")
def advance_cn_guide(
    item_id: uuid.UUID,
    payload: Annotated[CNGuideHint | CNGuideChoice, Field(discriminator="action")],
    service: ActiveCNSession,
):
    try:
        return service.advance_guided_practice(
            item_id, **payload.model_dump(),
        )
    except cn_diagnostic_service.PracticeBusy:
        raise HTTPException(status_code=409, detail={"code": "practice_busy"}) from None
    except cn_diagnostic_service.PracticeConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None


@app.post("/api/rag/ask", dependencies=[Depends(require_generation)])
def rag_ask(payload: RAGQuestionInput):
    question = payload.question.strip()

    if not question:
        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty."
        )

    if payload.top_k < 1 or payload.top_k > 10:
        raise HTTPException(
            status_code=400,
            detail="top_k must be between 1 and 10."
        )

    allowed_subjects = {
        "Computer Networks",
        "Theory of Computation",
        "Information Retrieval",
        "AIML Scheme and Syllabus",
    }

    if payload.subject is not None and payload.subject not in allowed_subjects:
        raise HTTPException(
            status_code=400,
            detail="Invalid subject selected."
        )

    try:
        with generation_slot():
            from src.rag_gemini import ask_question
            return ask_question(
                question=question, subject=payload.subject, top_k=payload.top_k, provider_timeout=12,
            )
    except HTTPException:
        raise
    except Exception as exc:
        logging.getLogger(__name__).warning("Textbook AI unavailable (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=503,
            detail="Textbook AI is temporarily unavailable. Please try again shortly."
        ) from None
if os.path.exists(WEB_DIR):
    app.mount("/", StaticFiles(directory=WEB_DIR, html=True), name="web")


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8080"))
    uvicorn.run(app, host="127.0.0.1", port=port, reload=False, access_log=False)
