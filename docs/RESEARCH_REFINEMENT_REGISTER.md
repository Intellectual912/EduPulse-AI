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

### Phase 2 visual acceptance

The project owner and ChatGPT accepted four components with minor refinements deferred to integrated polishing. The original 142-entry review remains open wherever the individual wording or evidence is unavailable.

| Accepted component | Deferred refinement |
|---|---|
| Overview | Optional chart improvements, overall historical prevalence reference, consistent percentage precision, readable comparison scales, OULAD attribution and grade-availability disclosure. |
| Student Cohort | Primary column ordering, horizontal navigation, assessment availability wording, terminology and singular/plural corrections. |
| Individual drawer | Compact model cards, consolidate repeated limitations, grade-availability disclosure, faculty-note wording and expanded interaction checks. |
| Risk Simulator | Partial-information score warning, remaining API consistency checks, plain-English log-odds explanation, neutral rule bands, optional score visualization and interaction checks. |

## Phase 3 research methodology and evaluation

| Scope | Disposition |
|---|---|
| Observation cutoff | V2 shows distinct denominators, five corrected windows and technical details. V1 remains historical. The selection rationale is descriptive. |
| Feature architecture | The ordered manifest supplies the dictionary. The supplemental snapshot records dimensions inspected from the two fitted tabular pipelines and the saved sequential inputs and checkpoint. |
| Pipeline evaluation | Separate validation and test results expose saved metrics and confusion counts. Aggregate data show repeat IDs and the majority-class reference. Temporal tests establish specific invariants and direct exclusions. |
| Diagnostic figures | Reproducible replacements clarify population, total click units, V2 eligibility and transformations. Historical figures remain available. |
| Remaining research | Calibration, confidence intervals, student-disjoint chronology, cutoff comparisons, ablation, subgroup validity, grade-release sensitivity, external validation and intervention effects remain open. No new fitting or holdout tuning occurred. |

[Figure and metadata reproduction](../reports/research_views_methodology.md) · [Long-term roadmap and dependencies](PROJECT_STATUS.md#research-and-institutional-roadmap)

### Phase 3 visual acceptance and deferred polishing

The owner accepted the three research views from screenshots for checkpoint preservation. These scoped follow-ups remain for integrated Phase 5 review.

| View | Follow-ups |
|---|---|
| Cutoff Window | Make the grade-availability assumption prominent, clarify total recorded grades and cumulative full-log click share, remove API field names from learner copy, and consider a nonduplicative trend view. |
| Feature Catalog | Restore compact family counts (9, 6, 22, 26), improve desktop density and predictor typography, keep filters reachable, verify original numbering, clarify excluded raw and intermediate fields and rolling versus complete weeks, label XGBoost artifact roles, group LSTM inputs and explain masks, define abbreviations, and consider a model-input diagram. |
| Pipeline Audit | Compare matched-partition models visually, consider visual confusion matrices, add majority-reference positive recall, explain scales consistently, link threshold-selection methods, check full-resolution links, and label RAG evaluations small and development-exposed while preserving scientific limits. |

## Phase 4 educational integration

| Finding | Implemented disposition |
|---|---|
| Learners could try generation before discovering the profile was disabled | Show configured availability and index availability in the workspace. Surface verified aggregate scope without redistributing passages. A successful configuration check confirms no provider operation. |
| A previous request could finish after switching subjects | Abort browser waiting and ignore late results. The backend continues to enforce its request and provider limits. |
| Progress appended a long report beneath the current question | A separate progress view leaves the diagnostic controls and the learner's choice mounted. Its evidence sections are expandable. All five modules can be assessed in one session when the inventory supports it. |
| A lost diagnostic response could leave an already-counted answer without visible feedback | Recover the same feedback with a bounded per-question retry receipt. Changed choices and ordinary duplicates remain rejected. |
| Coaching could suggest dependent instruction while the planner deferred it | Coaching filters instructional steps using the same prerequisite evidence, while diagnostic evidence collection can be recommended separately. |
| Time-budget omissions were silent | The planner enumerates time, prerequisite, and question-coverage reasons with the unchanged deterministic allocation rules. |
| Academic and institutional acceptance | Pending faculty validation, source and provider permissions, independent RAG and mastery research, applicable pilot approval and authenticated persistence. Advanced mathematical typesetting, textbook figure retrieval, and adaptive conversational tutoring remain outside verified scope. |

### Phase 4 owner acceptance and Phase 5 follow-ups

The owner accepted Phase 4 for checkpoint preservation on 11 December 2026. The [owner walkthrough](PROJECT_STATUS.md#owner-checkpoint-acceptance--11-december-2026) records the observed functionality and the limits of that acceptance. Earlier findings for Overview, Student Cohort, the individual drawer, Risk Simulator, Cutoff Window, Feature Catalog and Pipeline Audit remain in this register.

| Scope | Open finding or requirement |
|---|---|
| Textbook AI | Improve the capability-aware empty answer and disabled-button explanation, add verified subject examples, consider a compact retrieval architecture diagram, and tailor guidance to drafts opened from study activities. |
| Diagnostic and mastery | Show compact progress indicators. Distinguish provisional mastery estimates, evidence sufficiency, and readiness. Improve the transition from a completed diagnostic into ongoing learning. |
| Assessment-first planning | Review coaching versus planner prerequisite restrictions. Unassessed prerequisites should not automatically prevent diagnostic evidence collection. Check concept-targeted navigation and remaining item availability so each suggested assessment is actionable. Improve useful allocation while leaving unsupported minutes open. |
| Planner duplication | Verify the reported possible duplicate content before classifying it as a defect. |
| Future reassessment | Faculty-verified post-learning reassessment requires a research protocol. Keep repeated items and unverified AI practice outside any new diagnostic BKT evidence. |

Genuine AI acceptance, academic source permissions, faculty verification, empirical model and Knowledge Tracing research, the educational pilot, and institutional readiness remain separate workstreams.

## Phase 5 dispositions

| Scope | Classification and action |
|---|---|
| Diagnostic policy | Functional inconsistency confirmed. A prerequisite gap previously blocked gathering new dependent evidence in the plan while coaching could recommend it. Assess unused in-session items independently. Keep prerequisite gates on instruction, study and reinforcement. Keep cross-module evidence session-scoped. |
| Targeted activity | Confirmed lack of targeting. Launch a matching unused question while preserving the ordered cursor and draft. Accepted responses remain unique. Availability and readiness stay distinct. |
| Planner and completion | Added non-diagnostic review for exhausted concepts with limited evidence when prerequisites permit. Preserve estimated time, time-budget and prerequisite reasons, and unallocated minutes. The reported duplication was an overlap in coaching and scheduled recommendations. They are two intentional displays. Coaching suggestions now appear in a separate disclosure. |
| Mastery | One attempt shows a provisional estimate with insufficient evidence. Zero attempts show no estimated proficiency. Completion explains the current boundary on reassessment. No new evidence model. |
| Textbook AI | Contextual draft guidance replaces unrelated examples while editing a learning activity. Added examples from reviewed benchmark topics. The blocked answer area explains that local drafts and sources remain available. A retrieval diagram remains optional. |
| Overview | Clarified OULAD attribution and timing assumptions. Existing prevalence and distinct enrolment denominators remain authoritative. Additional charts and precision alignment remain optional. |
| Cohort and detail | Added a horizontal-navigation cue and clarified release-time assumptions. Existing stable search, sorting, paging and rule-cue distinction apply. Column reordering, compact card redesign, and broader typography review remain optional. |
| Simulator | Fractional recorded click counts are rejected. Scores preserve the existing rules for valid inputs. Excluded inputs trigger a partial-evidence warning, neutral rule bands, and an explanation of the intermediate scale. |
| Cutoff Window | Clarified cumulative click share, assumptions, recorded-grade totals, and the historical comparison without implementation names. Preserved V1 and V2 figures and numbers. A second trend chart is deferred to avoid duplicating existing evidence. |
| Feature Catalog | Added clickable manifest counts and clarified rolling versus complete weeks and missing masks. Detailed feature-role and model diagrams remain optional. |
| Pipeline Audit | Added majority-reference positive recall, matched-partition framing, and development exposure of RAG results. Expanded model comparison graphics and matrix heatmaps remain optional alongside exact counts and figure links. |
| Research and deployment | Genuine provider quality, permissions, faculty verification, learner studies, reassessment, independent risk evaluation and institutional readiness require separate approvals and evidence. |

The owner accepted the Phase 5 checkpoint on 13 December 2026. The focused walkthrough verified the fresh 30-minute assessment-first plan, targeted Protocol Layering submission, return to the original unanswered choice, provisional evidence states and the updated plan. The targeted item wording and private session details stay outside this register. The broader implementation checks remain separate. No earlier empirical or institutional findings were closed by the walkthrough. [Owner acceptance](PROJECT_STATUS.md#phase-5-owner-checkpoint-acceptance) · [Next-stage readiness](DEMO_PROFILE.md#presentation-and-live-ai-readiness)
