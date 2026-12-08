# EduPulse AI project status

- **Checkpoint** 8 December 2026
- **Development branch** `dev/edupulse-stabilization`
- **Baseline commit** `8784a62f401981f1ae71c1045e5cb7514f0e7758` on `master`
- **Faculty demonstration target** 18 December 2026

## Verified baseline

- Windows Store Python 3.12.10 x64. All 17 runtime imports match their pins, pytest 9.0.3 imports, and `pip check` passed. Use narrowly scoped execution approval where the Windows sandbox blocks the interpreter.
- The original `tests/` suite passed **48/48** in **10.75 seconds**. The audit's estimate of 49 included a parametrization decorator as a test function.
- Actual local Uvicorn startup, dashboard assets, core API routes, day-28 cohort and feature data, rule-based simulator, both saved prediction models, and CN Modules 1 and 2 were verified. Module 1 was exercised through answer and mastery reporting. Module 2 verification covered session creation.
- The RAG index is locally readable with 5,287 chunks and 384-dimensional embeddings. End-to-end retrieval, external generation and fallback, visual browser behavior, and deployment reproducibility still require verification.

## Development checkpoint

- **Latest completed task** Established the local development branch, documented project context, and verified the enrolment identity fix. The previous detail path could return `CCC / 2014B` when student 80329 was selected in `2014J`. The feature table has 648 ambiguous student/presentation pairs. The cohort now supplies the full key to all three drawer requests. A unique partial identity remains supported, ambiguity returns HTTP 409, and a missing enrolment returns HTTP 404.
- **Verification** The complete `tests/` suite passed **72/72 in 12.12 seconds**, with 24 new pytest cases. JavaScript syntax and both Node regression tests passed. **19/19** loopback API and actual inference checks passed. The local test server was stopped.
- **Actual serving results** Student 80329 / CCC / 2014J resolved to CCC, with XGBoost **90.7% Critical Risk** and LSTM **59.2% At Risk**. Student 80329 / DDD / 2014J resolved to DDD, with XGBoost **46.4% Elevated Risk** and LSTM **34.7% On Track**. The 6516 / AAA / 2014J scores matched the baseline for both full-key and legacy prediction requests.
- **Current task** This local checkpoint is complete. Production deployment and visual browser acceptance remain pending.

## Roadmap

| Priority | Work |
|---|---|
| 1 | Enrolment identity is fixed and regression-tested locally. Include both demonstrated enrolments in browser and deployment acceptance checks once authorized. |
| 2 | Verify Render Free provisioning and readiness. Account for ignored CN banks and the cutoff diagnostics CSV, document build/start configuration, and verify a clean-checkout deployment. Review student-level data access and textbook redistribution permissions before broader exposure. |
| 3 | Address faculty RAG readability feedback. Use real answer fixtures for dark-theme contrast, typography, tables, citations, and mobile layout. Investigate Unicode corruption and provider fallback with focused regression cases. Preserve the working retrieval pipeline. |
| 4 | Restore mobile navigation. Exercise the actual browser workflow and include small-screen checks for the dashboard, answer reader, and diagnostics. |
| 5 | Align model reporting and product labels. Preserve serving versus offline model identity and threshold distinctions, label historical outcomes separately, and document calibration, subgroup evidence, and VTU validation gaps. |
| 6 | Confirm diagnostic scope for CN Modules 3–5 and TOC/IR. Address session scope and cross-module prerequisite handling. Obtain faculty review of question/concept mappings and assess the feasibility of mastery-linked coaching. |
| 7 | Prepare final academic deliverables for the 18 December 2026 demonstration. Reconcile the README with the application, cite the exact saved metrics, document limitations and data permissions, and rehearse the faculty demonstration. |

**Recommended next development task** Verify and document clean-checkout Render provisioning for the demonstration-critical assets.

See [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) for source, model metrics, historical requirements, and scientific limitations.
