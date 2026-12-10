# Cutoff diagnostics and observation-window definitions

Phase 1 research-integrity correction, based on development checkpoint `0181b036fee3ca362c37de17f64c2a1a791effe0`. The original and corrected tables describe data availability. Day 28 is the prototype's selected cutoff. Predictive superiority over the other four cutoffs and intervention effectiveness have not been measured.

## Reproduce the aggregate tables

- **Legacy v1** [cutoff_diagnostics.csv](../data/processed/cutoff_diagnostics.csv) is preserved byte-for-byte. The original `cutoff_diagnostics()` at the baseline commit reproduced all five rows from the local archive. The historical notebook used the original enrolment spine for its grade-coverage plot, which remains available as historical output.
- **Corrected v2** [cutoff_diagnostics_v2.csv](../data/processed/cutoff_diagnostics_v2.csv) uses a consistent eligibility denominator for grades, the fixed full activity log for cumulative clicks, and scheduled durations from `courses.csv`. The underlying OULAD archive is attributed to Kuzilek, Hlosta and Zdrahal under CC BY 4.0. [Source provenance](data_quality_report.md#1-file-inventory-and-checksums)

The command reads the local OULAD archive in place. It scans only date and click counts from the large VLE table. It writes one aggregate artifact and leaves feature tables, model artifacts and the historical diagnostic untouched.

```powershell
& $eduPulsePython -B -m src.preprocess --diagnostics-only
```

Pass `--processed-dir <existing-or-new-output-directory>` to verify into a separate directory. The API preserves the historic values at `GET /api/cutoff-diagnostics` → `table`, with an explicit `table_methodology` warning. The current interface reads `corrected.table` (version 2). An unavailable corrected file produces an empty corrected table. Undefined numeric values are JSON `null`. Health distinguishes file presence from loaded rows for both versions.

## Assessment and eligibility audit

The base population is all **32,593** rows of `studentInfo.csv`, keyed by module, presentation and student ID. A known withdrawal on or before the cutoff or a known registration after the cutoff excludes an enrolment. Conditions are counted separately, and their intersection is counted once in the exclusion union. Missing dates do not trigger exclusion. Registration exactly at cutoff is eligible unless a withdrawal excludes the enrolment. All presentations with eligible or excluded enrolments are represented in the schedule summary.

The grade-coverage numerator counts eligible enrolments with at least one qualifying nonmissing score. The mean numerator counts all qualifying recorded grades in those enrolments. Both divide by all eligible enrolments, including those with no due work or no qualifying grade. A qualifying assessment has a known due date and a recorded submission day, both on or before the cutoff. A recorded zero qualifies. Banked scores qualify under the same date rules. An undated assessment or a missing score cannot contribute a recorded grade. OULAD supplies no grade-release timestamp. Treating recorded scores as available at the cutoff is an assumption based on the submission-date filter.

| Day | Original | Withdrawal condition | Late-registration condition | Overlap | Exclusion union | Eligible denominator | Eligible with ≥1 recorded grade | Eligible recorded grades | Module-presentations with due work |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 14 | 32,593 | 4,474 | 58 | 0 | 4,532 | 28,061 | 1,081 | 1,081 | 1/22 |
| 21 | 32,593 | 4,685 | 25 | 0 | 4,710 | 27,883 | 13,561 | 13,561 | 11/22 |
| 28 | 32,593 | 5,055 | 16 | 0 | 5,071 | 27,522 | 20,067 | 20,962 | 16/22 |
| 42 | 32,593 | 5,569 | 12 | 0 | 5,581 | 27,012 | 22,610 | 27,734 | 19/22 |
| 56 | 32,593 | 6,071 | 9 | 0 | 6,080 | 26,513 | 22,449 | 43,557 | 19/22 |

Legacy v1 combined the eligible cohort count with grade statistics computed across all 32,593 original enrolments. Its five grade-coverage numerators were 1,088, 13,783, 20,480, 23,345 and 23,555. Its five mean numerators were 1,088, 13,783, 21,377, 28,542 and 44,884 grade records. At day 28, **20,480/32,593 = 62.84%** (62.8% in v1). The corrected question uses **20,067/27,522 = 72.91%**. The coverage differences across dates reflect changes in both data availability and cohort membership.

## Cumulative VLE coverage and scheduled time

- **Numerator** Sum `sum_click` over all raw `studentVle.csv` rows with course-relative day at or before each cutoff, inclusive.
- **Denominator** Sum `sum_click` over the same entire recorded log once. It contains **39,605,099 clicks** in **10,655,280 rows** spanning observed days **−25 to 269**. Both sums include the **2,147,947 pre-course clicks** where day is negative. The reference log is the same at each cutoff and includes recorded activity for enrolments excluded from individual prediction cohorts. Recorded rows contribute additively.
- **Legacy error** Summing the five cumulative numerators gave **52,964,175**. The overlapping windows counted early activity repeatedly. The legacy row-count share itself used the full log row count. Corrected v2 uses cumulative clicks rather than row counts as the activity measure. Later log records enter the retrospective denominator only and are kept out of trained predictors.
- **Scheduled time** Use `max(0, module_presentation_length − cutoff_day)` for each of the 22 represented module-presentations and report the median and min–max. Each module-presentation has equal weight regardless of scheduled cohort size, actual enrolment time or outcome. Recorded scheduling lengths span **234–269 days**, median **261.5**. Remaining time is a descriptive schedule statistic.

| Day | Grade coverage v1 → v2 | Mean recorded grades v1 → v2 | Cumulative clicks | Click share v1 → v2 | Scheduled days remaining, median (range) |
|---:|---:|---:|---:|---:|---:|
| 14 | 3.3% → 3.8523% | 0.03 → 0.038523 | 6,195,302 | 11.7% → 15.6427% | 247.5 (220–255) |
| 21 | 42.3% → 48.6354% | 0.42 → 0.486354 | 8,465,934 | 16.0% → 21.3759% | 240.5 (213–248) |
| 28 | 62.8% → 72.9126% | 0.66 → 0.761645 | 10,093,730 | 19.1% → 25.4859% | 233.5 (206–241) |
| 42 | 71.6% → 83.7035% | 0.88 → 1.026729 | 12,804,458 | 24.2% → 32.3303% | 219.5 (192–227) |
| 56 | 72.3% → 84.6717% | 1.38 → 1.642854 | 15,404,751 | 29.1% → 38.8959% | 205.5 (178–213) |

## Feature windows and metric definitions

- **Cumulative tabular VLE** All eligible enrolment log rows with day ≤ 28, including negative days and day 28. The activity filter uses the course-relative day, with no additional registration-day lower bound on VLE rows.
- **Tabular weekly VLE and Weekly LSTM** Both use the same four course weeks, days **0–6, 7–13, 14–20, and 21–27**. There are no pre-course or day-28 clicks in those four weekly totals. Subtracting the pre-course and four weekly totals from the saved tabular cumulative totals gives **162,699 day-28 clicks** in the eligible cohort. The LSTM also limits new assessment events to submission days 0–27, requires dated assessments due by day 28, and excludes banked events.
- **Tabular assessments** Due day ≤ 28 and recorded submission day ≤ 28. Banked results count in submitted and recorded-score features. Late counts, rates and delay statistics use non-banked submissions only. A row with a missing recorded score still counts as a submission. The saved features treat recorded scores as available by cutoff because actual grade release is unobserved.

| Metric | Per-enrolment definition and missing-value behavior |
|---|---|
| Mean recorded assessment score | Arithmetic mean of qualifying nonmissing recorded scores, including genuine zeros. Undefined if none has a recorded score. |
| Submission rate | Distinct qualifying submitted assessments divided by due assessments. Zero for due work with no qualifying submission. Undefined when none was due. |
| Graded assessment rate | Qualifying recorded score count divided by due assessments. Counts missing scores only in the due denominator. Undefined when none was due. |
| Late submission rate | Non-banked qualifying submissions with submission day after their due day divided by all qualifying non-banked submissions. Undefined when none qualify. |
| Unsubmitted assessments | Due count minus distinct qualifying submissions, floored at zero. Due but unsubmitted work contributes no numerical score. |
| Recorded VLE-active days | Distinct course-relative days with a log row, including pre-course days. Zero with no qualifying VLE record. The saved cohort has **3,169** enrolments above 28, including **2,838** above the 29 possible dates from day 0 through day 28. Maximum **54**. |
| Days since last VLE activity | Cutoff day minus the latest qualifying logged day. Zero when a row exists on the cutoff day. Undefined when no VLE record qualifies. |
| Total recorded VLE clicks | Sum of the `sum_click` field over qualifying log rows, with zero when none qualify. |

The Overview comparative figures are **means of enrolment-level metrics** within historical outcome groups. Mean recorded score excludes enrolments without a score. Mean submission rate excludes enrolments without due assessments. Mean late rate excludes enrolments without a qualifying non-banked submission. Mean days since activity excludes enrolments without a log record. The click and activity-day means include zero for enrolments without records. Each displayed comparison includes its own count of enrolments with a defined value. The API per-module `avg_score` uses an enrolment-level mean and returns null when the group has no recorded grades, replacing the historical zero fallback. The v2 fixed-log click share is separately a **pooled click ratio**, and its grade rate is a **share of eligible enrolments** with recorded evidence.

Recorded VLE days and clicks describe platform records. They provide no direct measures of attendance, login frequency, study duration or verified learning behavior.

## Manifest and evaluation context

All 70 processed columns and the exact ordered 63 trained inputs are preserved. The four families contain **9 enrolment, 6 registration and timing, 22 assessment, and 26 VLE** predictors. `course_length_days` is metadata only. `days_cutoff_to_course_end` is a schedule-derived registration/timing predictor. The original missing IMD count was **1,111/32,593 (3.41%)**, versus **1,027/27,522 (3.73%)** retained. Missing registration day counts were **45/32,593** original and **7/27,522** retained. Metadata descriptions omit hardcoded rates so they remain valid for another cohort.

Inference with the three existing artifacts reproduced accuracy, balanced accuracy, precision, recall, F1, ROC-AUC, average precision, and all confusion cells in the seven saved evaluation rows. For the 2014J holdout, the training-majority rule predicts the negative class for all 9,211 enrolments and scores **5,456/9,211 = 59.2335% accuracy** and **50% balanced accuracy**, with confusion counts **(5,456, 0, 3,755, 0)** in TN, FP, FN, TP order. This is a reference classifier rather than historical prevalence or predicted risk prevalence. [Exact metrics, protocols and limitations](../docs/PROJECT_CONTEXT.md#model-artifacts-and-saved-results)
