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

## Phase 2 analytics acceptance

The Phase 1 checkpoint is `0fb3101c673bb303bae122f4eb2ba53be58e68ae`. Acceptance confirmed that the clean Git snapshot contains the v2 CSV, the Cutoff Window consumes `corrected.table`, and the legacy API data and notebook figure have explicit v1 labels. The predictor order and values did not change.

The scope IDs below refer to the three finding ranges supplied for this phase. The repository has no separate item-by-item wording for those IDs. The dispositions cover the outcomes supplied for each range.

| Scope | Initial classification | Verified disposition | Status |
|---|---|---|---|
| OV-01–OV-16 | Confirmed defect | The mixed-unit chart with scaled-up active days was replaced with separate measure scales and unmodified means. Historical enrolments, distinct learner IDs and historical outcomes have separate counts and denominators. Qualification is labelled as education. Missing means, loading and retry states are explicit. The copy describes the two observation windows and the independent CN learning path. | Completed and verified |
| SC-01–SC-17 | Confirmed defect | The cohort and drawer use exact enrolment identity and explicit historical outcomes, with stable paging and stale-response guards. Missing assessment and VLE evidence appear separately from recorded zero. The dead CSV control was removed and the individual-record opt-in retained. The drawer emphasizes both model results and labels rule cues separately. OULAD area-level deprivation is contextual metadata and the CN path preserves active sessions. | Completed and verified |
| RS-01–RS-20 | Confirmed defect | The app replaces unsupported probability, causal, and invented coaching language. Backend rules supply all seven contributions. Undefined inputs are excluded, inconsistent inputs are rejected, and valid inputs retain the established score. Reset, retry, clipboard, and the route to independent guided learning are explicit. The browser exercised reset, invalid and unavailable values, retries, and navigation. | Completed and verified |
| P2-01 | Deferred research extension | Prespecify a five-cutoff predictive comparison on common and cutoff-eligible cohorts, with an untouched temporal test split. Plan a student-disjoint sensitivity analysis, held-out calibration and sample-aware subgroup fairness evaluation. Interpret those results separately from descriptive availability and from any future causal evaluation. | Deferred research extension |
| P2-02 | External approval required | Faculty assessment review, provider and redistribution permissions, private provisioning, hosted access-control acceptance and academic approval remain open. | External approval required |

The expanded suite passed 243 pytest and 46 Node cases. Mocked-provider loopback acceptance passed 42 checks, including all five CN modules, plans, simple practice, guided feedback and all six reference predictions. Chrome at 1440 × 1000, 1920 × 1080 and 390 × 844 exercised the three revised sections with real local analytics, keyboard drawer entry and exit, delayed cohort results and failure recovery. The page fit at all three sizes. [Phase 2 results](PROJECT_STATUS.md#phase-2-research-analytics)
