from io import StringIO
from types import SimpleNamespace

import pandas as pd
import pytest

from src.preprocess import (
    ENROLMENT_KEY,
    build_assessment_catalog,
    build_assessment_features,
    cutoff_diagnostics,
    cutoff_vle_profile,
)


@pytest.fixture
def small_cutoff_inputs():
    spine = [("AAA", "2014J", i) for i in range(1, 6)] + [
        ("BBB", "2014J", 1), ("CCC", "2014J", 5),
    ]
    registrations = [(14, None), (0, 14), (15, 14), (15, None), (None, None)]
    return {
        "studentInfo.csv": pd.DataFrame(spine, columns=ENROLMENT_KEY),
        "studentRegistration.csv": pd.DataFrame(
            [(*key, *dates) for key, dates in zip(spine, registrations)],
            columns=[*ENROLMENT_KEY, "date_registration", "date_unregistration"],
        ),
        "courses.csv": pd.DataFrame(
            [("AAA", "2014J", 100), ("BBB", "2014J", 40), ("CCC", "2014J", 70)],
            columns=[*ENROLMENT_KEY[:2], "module_presentation_length"],
        ),
        "assessments.csv": pd.DataFrame(
            [(10, "AAA", "2014J", 14, "TMA", 50), (11, "AAA", "2014J", 14, "TMA", 50),
             (12, "BBB", "2014J", 28, "TMA", 50), (13, "BBB", "2014J", 29, "TMA", 50),
             (14, "CCC", "2014J", None, "Exam", 100)],
            columns=["id_assessment", *ENROLMENT_KEY[:2], "date", "assessment_type", "weight"],
        ),
        "studentAssessment.csv": pd.DataFrame(
            [(10, 1, 14, 0, 0), (11, 1, -2, 1, 80), (10, 2, 14, 0, 60),
             (10, 3, 14, 0, 60), (10, 4, 14, 0, 70), (10, 5, 14, 0, None),
             (11, 5, 15, 0, 70), (12, 1, 29, 0, 75), (13, 1, 20, 0, 75),
             (14, 5, 20, 0, 75)],
            columns=["id_assessment", "id_student", "date_submitted", "is_banked", "score"],
        ),
    }


def test_cutoff_statistics_use_eligible_enrolments_and_one_fixed_click_denominator(small_cutoff_inputs):
    # The second chunk has a second contribution on day 14. Pre-course clicks
    # count in both totals, and a post-cutoff row counts only in the denominator.
    source = SimpleNamespace(open=lambda _: StringIO("date,sum_click\n-1,20\n14,15\n14,15\n28,20\n60,30\n"))
    profile = cutoff_vle_profile(source, [14, 28], chunk_size=2)
    first, second = cutoff_diagnostics(small_cutoff_inputs, profile, [14, 28]).to_dict("records")

    assert first["original_enrolments"] == second["original_enrolments"] == 7
    assert (first["withdrawal_exclusions"], first["late_registration_exclusions"],
            first["overlapping_exclusions"], first["excluded_enrolments"]) == (2, 2, 1, 3)
    assert (first["eligible_enrolments"], second["eligible_enrolments"]) == (4, 5)
    assert (first["eligible_with_recorded_grade"], first["qualifying_recorded_grades"]) == (1, 2)
    assert (second["eligible_with_recorded_grade"], second["qualifying_recorded_grades"]) == (3, 4)
    assert (first["pct_eligible_with_recorded_grade"], second["pct_eligible_with_recorded_grade"]) == (25.0, 60.0)
    assert (first["mean_recorded_grades_per_eligible"], second["mean_recorded_grades_per_eligible"]) == (0.5, 0.8)
    assert (first["presentations_with_due_assessment"], second["presentations_with_due_assessment"]) == (1, 2)
    assert first["presentations_total"] == second["presentations_total"] == 3
    assert first["vle_clicks_full_log"] == second["vle_clicks_full_log"] == 100
    assert (first["vle_clicks_through_cutoff"], second["vle_clicks_through_cutoff"]) == (50, 70)
    assert (first["pct_full_log_clicks_through_cutoff"], second["pct_full_log_clicks_through_cutoff"]) == (50.0, 70.0)
    assert (second["scheduled_days_remaining_min"], second["scheduled_days_remaining_median"],
            second["scheduled_days_remaining_max"]) == (12, 42, 72)


def test_empty_eligible_cohort_and_full_log_have_undefined_rates(small_cutoff_inputs):
    # Apply a withdrawal to all rows, leaving an empty eligible cohort.
    small_cutoff_inputs["studentRegistration.csv"] = small_cutoff_inputs["studentInfo.csv"].assign(
        date_registration=0, date_unregistration=14,
    )
    source = SimpleNamespace(open=lambda _: StringIO("date,sum_click\n"))
    row = cutoff_diagnostics(small_cutoff_inputs, cutoff_vle_profile(source, [14], 2), [14]).iloc[0]
    assert row["eligible_enrolments"] == row["eligible_with_recorded_grade"] == 0
    assert pd.isna(row["pct_eligible_with_recorded_grade"])
    assert pd.isna(row["mean_recorded_grades_per_eligible"])
    assert pd.isna(row["pct_full_log_clicks_through_cutoff"])


def test_assessment_features_distinguish_unsubmitted_missing_and_genuine_zero(small_cutoff_inputs):
    raw = small_cutoff_inputs
    catalog, _ = build_assessment_catalog(raw["assessments.csv"], raw["courses.csv"])
    features, _ = build_assessment_features(catalog, raw["studentAssessment.csv"], raw["studentInfo.csv"], 28)
    with_zero_and_banked = features.loc[("AAA", "2014J", 1)]
    assert with_zero_and_banked["n_assessments_graded"] == 2
    assert with_zero_and_banked["mean_score"] == 40
    assert with_zero_and_banked["late_submission_rate"] == 0
    missing_score_and_late_grade = features.loc[("AAA", "2014J", 5)]
    assert missing_score_and_late_grade["assessment_submission_rate"] == 1
    assert missing_score_and_late_grade["assessment_graded_rate"] == 0.5
    assert missing_score_and_late_grade["mean_score"] == 70
    assert missing_score_and_late_grade["late_submission_rate"] == 0.5
    due_but_unsubmitted = features.loc[("BBB", "2014J", 1)]
    assert due_but_unsubmitted["n_assessments_unsubmitted"] == 1
    assert due_but_unsubmitted["assessment_submission_rate"] == 0
    assert due_but_unsubmitted["assessment_graded_rate"] == 0
    assert pd.isna(due_but_unsubmitted["mean_score"])
    assert pd.isna(due_but_unsubmitted["late_submission_rate"])
    no_due = features.loc[("CCC", "2014J", 5)]
    assert no_due["n_assessments_unsubmitted"] == 0
    assert pd.isna(no_due["assessment_submission_rate"])
    assert pd.isna(no_due["assessment_graded_rate"])
