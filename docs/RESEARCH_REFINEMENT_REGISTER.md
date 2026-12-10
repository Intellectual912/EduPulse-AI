# Research-integrity refinement register

## Phase 1 scope

This is the first of several controlled corrections following the manual review of all eight application sections. The development baseline is `0181b036fee3ca362c37de17f64c2a1a791effe0` on `dev/edupulse-stabilization`, with 223 pytest cases, 42 Node regressions, and 67 localhost checks previously passing. It contains 27,522 retained OULAD enrolments, 63 trained tabular predictors, two serving artifacts and the offline comparison XGBoost artifact. The private CN bank contains 115 questions, 34 concepts and 27 prerequisite relationships. External AI generation remains disabled for the supervised demo. Items outside this register still require review.

## Findings and corrections

| ID | Initial classification | Finding and Phase 1 disposition | Status |
|---|---|---|---|
| P1-01 | Confirmed defect | Legacy diagnostics place eligible cohort size beside assessment coverage for the entire original cohort. V2 uses the same eligible cohort for both grade measures and records each exclusion condition, intersection, and union. | Completed and verified |
| P1-02 | Confirmed defect | The legacy click denominator sums five overlapping cumulative windows. V2 divides each cumulative total by the single full-log click count. This fixed retrospective population is separate from the prediction cohorts. | Completed and verified |
| P1-03 | Confirmed defect | The interface assumed a 268-day presentation, and some copy claimed later cutoffs yield stronger models. Remaining days now come from all 22 represented scheduled lengths with equal weight. The UI and reproducibility docs describe the selection as descriptive. | Completed and verified |
| P1-04 | Confirmed defect | The feature manifest classified scheduled days remaining as both a predictor and metadata. Documentation also used raw missingness statistics without their population and conflated recorded VLE days with study days. The metadata-only list, descriptions, and display terminology now reflect the implemented feature roles and measured windows. | Completed and verified |
| P1-05 | Verification required | Check distinct assessment states, four weekly buckets, retained feature schema and model input order. Verify all seven saved metric rows, chronology, repeated students, and the majority reference without training. | Completed and verified |
| P1-06 | Proposed improvement | Document v1 and v2 side by side and expose current descriptive results without changing legacy endpoint values. Use the diagnostics-only path and confirm reproducibility directly from the raw archive. | Completed and verified |
| P1-07 | Verification required | OULAD contains recorded scores with submission dates and no grade-release timestamps. Real deployment requires evidence for release-time availability. Audit the assumption in an approved future dataset. | Verification required |
| P1-08 | Deferred research extension | Compare predictive performance across cutoffs under a prespecified design. The current chronology splits enrolment rows and allows repeated students. Define how to obtain a temporally meaningful, student-disjoint comparison. | Deferred research extension |
| P1-09 | Deferred research extension | Independent probability calibration, subgroup fairness, VTU external validation, and intervention effects remain unmeasured. Keep historical outcome prevalence, reference accuracy, and individual model scores distinct. | Deferred research extension |
| P1-10 | External approval required | Faculty verification, private bank provisioning, content redistribution, provider passage transmission and genuine provider acceptance remain pending. | External approval required |

## Verification evidence

- Reproduced the original CSV from the baseline function, then matched every measure in all five v2 rows with an independent raw-archive calculation. A second v2 generation using a different chunk size was byte-identical. [Numerators, denominators and reproduction](../reports/cutoff_diagnostics_methodology.md)
- Reproduced seven saved evaluation rows using the unchanged artifacts. Exact saved thresholds, metrics, confusion counts, partition overlap, and limits are documented in the project context. The majority reference is 5,456 of 9,211 correct. [Saved model results](PROJECT_CONTEXT.md#model-artifacts-and-saved-results)
- Full verification passed 227 pytest cases, 42 Node regressions, JavaScript syntax checking, and 15 focused localhost checks on a separate process. All three reference prediction pairs matched. The final statuses describe this phase only.
