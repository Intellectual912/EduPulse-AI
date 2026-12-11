# EduPulse AI project status

- **Technical feature freeze** 10 December 2026
- **Development branch** `dev/edupulse-stabilization`
- **Baseline commit** `8784a62f401981f1ae71c1045e5cb7514f0e7758` on `master`
- **Planning horizon** Research quality and institutional readiness guide the schedule. The former 18 December 2026 demonstration target no longer governs development.

## Final technical baseline

- **Core prototype verified locally** The OULAD cohort dashboard and its two risk models link to an independent CN learner workspace with diagnostic assessment, BKT mastery and prerequisites, personalized study planning, and grounded and guided practice. Textbook AI provides source-scoped answers and reference metadata. Local browser and API tests used mocked provider transports.
- **Risk-model evidence** The 2014J holdout ROC AUC and F1 are **0.7537 / 0.6136** for the serving XGBoost artifact at the 0.50 evaluation cutoff, and **0.6988 / 0.6150** for the Weekly LSTM at 0.50. The offline comparison artifacts and their thresholds are recorded separately. These are OULAD results with calibration, subgroup validity, and external VTU validation open. [Exact metrics and serving rules](PROJECT_CONTEXT.md#model-artifacts-and-saved-results)
- **Diagnostic scope** The local private CN bank covers five modules with **115 questions, 34 concepts and 27 prerequisite links**. Faculty item review, mappings, source permissions and private bank provisioning remain pending.
- **Final RAG evidence** The unchanged 16-query benchmark and separate 10-query extension improved complete top-five evidence coverage to **12/13** and **4/7** answerable cases, respectively. Retrieval and citation provenance establish neither answer accuracy nor live provider quality. [Evaluation report](../reports/rag_retrieval_evaluation.md#final-offline-comparison)
- **Operating limits** The verified supervised profile binds to loopback and uses one worker. Individual enrolment and generation routes default off. The in-memory CN lifecycle defaults to 64 sessions and 30 minutes of idle time. Restart loses progress. These controls provide neither account authentication nor per-user authorization. Hosted Linux and Render acceptance, content and provider-transmission permissions, genuine provider testing, and faculty approval remain open. [Demonstration runbook](DEMO_PROFILE.md)
- **Freeze scope** Keep demo preparation and acceptance on the verified feature set. Durable assessment persistence, TOC and IR diagnostics, textbook figure retrieval and math rendering remain deferred. The private faculty acceptance checklist is outside Git and all approvals are pending.

## Phase 1 research-integrity corrections

- The legacy cutoff CSV and its API values are preserved as v1. Corrected v2 uses eligible enrolments for grade coverage, the fixed full OULAD log for the cumulative VLE share, and equally weighted scheduled course lengths. Day 28 now shows **20,067/27,522 (72.91%)** with a recorded grade and a median **233.5** scheduled days remaining (**206–241**). [Complete diagnostic and observation definitions](../reports/cutoff_diagnostics_methodology.md)
- The 63 ordered trained inputs and their values are intact. Manifest descriptions now distinguish scheduled length metadata from the scheduled days remaining predictor, and recorded scores and VLE activity from unobserved release dates and behavior. The seven saved evaluation rows were reproduced in memory.
- **227/227 pytest in 21.88 s**, **42/42 Node in 0.130 s**, JavaScript syntax check, and **15/15 focused localhost API checks in 3.65 s** passed. The test server used a separate loopback port. The three established prediction pairs matched. The independent raw check and byte-for-byte v2 regeneration matched all five rows. [First-phase findings and unresolved work](RESEARCH_REFINEMENT_REGISTER.md)

## Phase 2 research analytics

- **Phase 1 completed and verified** at `0fb3101c673bb303bae122f4eb2ba53be58e68ae`. V2 remains in the checkout. The Cutoff Window reads v2 while the legacy API values and historical image retain their original interpretation.
- **Overview** shows 27,522 historical enrolments, 24,832 unique learner IDs, and 12,143/27,522 (44.12%) historical Fail/Withdrawn outcomes. Native tables and per-measure bars display counts, denominators, and the distinct observation windows without Chart.js. An undefined mean appears as unavailable.
- **Cohort and drawer** use stable full-key paging and stale-request protection. Their displays distinguish absent coursework evidence from a recorded zero, clarify area-level deprivation, and separate heuristic review cues from the two trained scores. The inactive export control was removed. Individual access remains restricted and the separate CN experience retains active sessions.
- **Simulator** displays the seven authoritative log-odds contributions and retains scores for valid reference scenarios. It shows an illustrative score out of 100, excludes undefined evidence, rejects inconsistent scenarios, and offers general support with a link to the independent CN workflow. [Exact rules and API semantics](PROJECT_CONTEXT.md#simulator-scoring-and-interpretation)
- **Verification** 243/243 pytest in 20.68 s, 46/46 Node in 0.108 s, JavaScript syntax check, and 42/42 loopback checks in 0.332 s after server startup. All checks exited successfully. Chrome passed the scoped dashboard, keyboard, stale-cohort, unavailable, failure and retry checks at 1440 × 1000, 1920 × 1080 and 390 × 844. The three reference prediction pairs were unchanged. Practice and guided generation used mock outputs.
- **Review state** The project owner and ChatGPT accepted the revised Overview, Student Cohort table, individual drawer and Risk Simulator, with minor refinements deferred to integrated polishing. The full review contained 142 entries across eight sections. Individual wording absent from the repository has no recorded resolution. [Deferred refinements](RESEARCH_REFINEMENT_REGISTER.md#phase-2-visual-acceptance)

## Phase 3 research views

- Cutoff Window separates eligible-cohort coverage from the fixed full-log denominator, with exact counts, exclusions, scheduled duration, and an explicitly historical V1 view.
- Feature Catalog lists the manifest in original order, supports family and definition search, and shows artifact-verified tabular and weekly input representations.
- Pipeline Audit separates training, validation and the examined 2014J holdout. It presents seven metrics, full confusion counts, and the majority-class baseline. Four revised descriptive figures use reproducible local aggregate calculations. [Reproduction and sources](../reports/research_views_methodology.md)
- Phase 3 is saved locally at `093fbcf245499b356199629c221244d6bf17a91d`. Verification passed **247 pytest** in 19.23 s, **46 Node regressions** in 0.117 s, JavaScript syntax and **43 focused loopback checks** including all five CN diagnostic and study-plan workflows and all six reference model predictions. Chrome verified the three research views at **1440 × 1000**, **1920 × 1080** and **390 × 844**. Targeted checkpoint acceptance passed **18 pytest** in 2.85 s. The checkpoint contains all four figures and the aggregate snapshot, and its regeneration uses the checked-in sequence builder's ordering.

## Phase 4 learner experience

- Textbook AI shows configured availability, subject scope with an editable example, corpus counts and publication provenance, safe answers with distinct citation states, and a browser-only **Stop waiting** action. The actual inventory totals 5,287 passages and 1,843 indexed document pages from five files.
- Knowledge Tracing now separates the current diagnostic from learning progress. Learners can return to the same selection and feedback, resume a session, run a combined assessment, inspect configured BKT criteria, and see which planning activities are deferred and why. Retrying the same diagnostic answer can recover existing feedback without changing the evidence count.
- The supervised profile keeps external generation off. Local development verification uses an isolated mock-only profile for answer, practice and guided workflows. Genuine provider quality, claim-level validation, item validation, and durable history remain open.
- Final verification passed **251 pytest** in 17.72 s, **49 Node regressions** in 0.124 s, JavaScript syntax and **39 loopback checks**, with both model outputs for the three reference enrolments unchanged. Chrome exercised the learner journey at **1440 × 1000**, **1920 × 1080** and **390 × 844**, including keyboard progress navigation, restored selections, mocked provider failure, evidence-gap and retry states. The shared rate limit interrupted an expanded QA run. Splitting the mock walkthroughs across separate runs kept the application limit unchanged and verified recovery at all requested sizes.

### Owner checkpoint acceptance — 11 December 2026

The owner accepted the Textbook AI initial workspace, Computer Networks source metadata, and the Information Retrieval first-edition excerpt versus prescribed second-edition disclosure. External AI generation remained disabled.

The owner accepted diagnostic and progress navigation, confirmed preservation of an unsubmitted answer across views, and observed correct-answer feedback. The Module 1 session finished with **22 of 22 questions answered** and **7 of 7 concepts assessed**. Independent concept attempt counts summed to **22**. The completed report displayed mastery estimates with evidence and the configured criterion. Prerequisite readiness classifications agreed with the displayed concept estimates.

New diagnostic evidence invalidated the study plan, and the owner regenerated it after completing the diagnostic. **Study with Textbook AI** prepared a **287-character editable draft** without automatic submission. The owner did not independently inspect its exact wording. Phase 4 is accepted for checkpoint preservation. Generated-answer quality, genuine provider acceptance, faculty academic validation, and institutional approval remain open.

## Research and institutional roadmap

| Workstream | Next scope and dependencies |
|---|---|
| Phase 4 | Owner accepted Textbook AI and Knowledge Tracing for checkpoint preservation. Genuine provider tests depend on content permissions and explicit authorization. |
| Phase 5 | **Integrated Software Acceptance and Professional Refinement.** Start in the next development session. Consolidate deferred findings across the application and verify suspected defects before implementing corrections. |
| Machine learning research | Prespecify cutoff comparisons and conventional baselines, student-disjoint chronology, grade-availability sensitivity, calibration, confidence intervals, ablation and subgroup analysis. Approve the protocol and data access before fitting. Use a separate untouched evaluation source for independent final claims. The examined 2014J holdout cannot fill that role. |
| RAG research | Broaden independently reviewed retrieval benchmarks. Evaluate genuine answer quality, source support and abstention after provider-transmission permissions and live-provider approval. |
| Knowledge Tracing research | Obtain faculty review of the item bank and concept graph. Collect approved learner evidence before estimating and validating mastery empirically. |
| Educational pilot | Obtain institutional and ethics approval as applicable, define consent and privacy practices, and prespecify usability and educational-effectiveness outcomes. |
| Institutional readiness | Define authenticated roles, retention and deletion for durable learning history, privacy and deployment security, monitoring, backups and recovery before a public or institutional rollout. |
| Manuscript and reproducibility | Publish protocols, analysis scripts and allowed aggregates after permission and independent review. Distinguish descriptive findings from predictive and intervention evidence. |

## Historical verification

- Windows Store Python 3.12.10 x64. All 17 runtime imports match their pins, pytest 9.0.3 imports, and `pip check` passed. Use narrowly scoped execution approval where the Windows sandbox blocks the interpreter.
- The original `tests/` suite passed **48/48** in **10.75 seconds**. The audit's estimate of 49 included a parametrization decorator as a test function.
- Actual local Uvicorn startup, dashboard assets, core API routes, day-28 cohort and feature data, rule-based simulator, both saved prediction models, and CN Modules 1 and 2 were verified. Module 1 was exercised through answer and mastery reporting. Module 2 verification covered session creation.
- The RAG index is locally readable with 5,287 chunks and 384-dimensional embeddings. Offline retrieval, mocked provider behavior, and local browser displays have been verified in subsequent checkpoints. Live provider fallback and current Render reproducibility remain open.

## Development checkpoint

- **Saved local checkpoint** `df037fbefb9ed63353c510b9f458c48d4db2aaf9` on `dev/edupulse-stabilization`, with message `Document project baseline and fix enrolment identity`. The cohort sends the full enrolment key to all three drawer requests. Unique partial identities remain supported. Ambiguity returns HTTP 409 and missing combinations return HTTP 404.
- **Checkpoint verification** The complete `tests/` suite passed **72/72 in 12.12 seconds**. JavaScript syntax, both Node regressions, and **19/19** loopback requests passed.
- **Actual serving results** Student 80329 / CCC / 2014J resolved to CCC, with XGBoost **90.7% Critical Risk** and LSTM **59.2% At Risk**. Student 80329 / DDD / 2014J resolved to DDD, with XGBoost **46.4% Elevated Risk** and LSTM **34.7% On Track**. The 6516 / AAA / 2014J scores matched the baseline for both full-key and legacy prediction requests.
- **Saved packaging checkpoint** `1c1a7ec103e2dcd7232f38accd931d185b898a1e` on `dev/edupulse-stabilization`, with message `Improve deployment resource packaging and readiness reporting`. The aggregate cutoff CSV is committed with documented attribution. CN deployment still awaits approved inputs.
- **Saved Textbook AI checkpoint** `2b7e2905e62853a65df55093400e37133aa20de4` on `dev/edupulse-stabilization`, with message `Redesign Textbook AI interface and improve RAG reliability`. It includes the desktop width refinement.
- **Saved unified UI checkpoint** `155d26d9f4861c484617f49bcc45308ed45bee60` on `dev/edupulse-stabilization`, with message `Unify EduPulse AI application design and accessibility`. The commit contains the three web files and the status update.
- **Saved Knowledge Tracing checkpoint** `e445b0db7148b661864cc42a98cd359caa894659` on `dev/edupulse-stabilization`, with message `Strengthen diagnostic session scope and prerequisite reporting`.
- **Saved five-module CN code checkpoint** `c4d8e112eb4fdf556ceb1cd475b5d1775633ad6c` on `dev/edupulse-stabilization`, with message `Expand Computer Networks diagnostic coverage across five modules`. The Git commit contains application code, tests, and documentation. The expanded banks are preserved separately in the ignored private checkpoint.
- **Saved session-guided coaching checkpoint** `74911e185a62f5c6df7e3c45208d9522c7d30b22` on `dev/edupulse-stabilization`, with message `Integrate mastery-driven study recommendations with Textbook AI`.
- **Saved RAG grounding checkpoint** `2a7bc62efe4fdc7d25c14eff70e0a787f59741fb` on `dev/edupulse-stabilization`, with message `Evaluate RAG retrieval and strengthen citation grounding`. It includes the benchmark and source metadata checks.
- **Saved ML reporting checkpoint** `3e50be3483afecdffa3d62bbf9dfff1a0db77231` on `dev/edupulse-stabilization`, with message `Align model evaluation reporting and feature metadata`. It includes the verified model labels, feature metadata, simulator explanations, and regression evidence.
- **Saved GitHub checkpoint** `e1efe1d11e7ad791b87421244ca12f8713c4c9f0` on `dev/edupulse-stabilization`, with message `Record remaining faculty requirements and release roadmap`. Local and remote development refs matched at the start of the planner task.
- **Saved study planner checkpoint** `ce358d73ebe45a82b8aab3b9db5fe90a0708a6ce`, with message `Implement evidence-based personalized micro-learning schedules`. It is local on `dev/edupulse-stabilization`.
- **Saved grounded practice checkpoint** `2c8645c19b0f2b4dd76ee388b18af061d275b83b`, with message `Implement and validate textbook-grounded interactive practice`. The four acceptance artifacts were copied to a private local evidence directory outside Git and verified by SHA-256.
- **Saved Socratic checkpoint** `5c58e3f0973410f64082356dfd0553c0ce4cde9b`, with message `Integrate structured Socratic guided learning`.
- **Saved risk-to-learning checkpoint** `dc3f47cc9026395ad9bdfc57f21e574511504869`, with message `Connect academic risk analytics with the guided learning workflow`. The checkpoint contains the integration, frontend regressions and project documentation.
- **Saved security checkpoint** `d915983d6346becce083394eb14e0bde1b181672`, with message `Harden application security and bound diagnostic session lifecycle`. [Security acceptance and release blockers](#release-audit)
- **Saved demonstration checkpoint** `f104bbcdf0728dc2c1d9b752e8c92accaba1d7f5` on the synchronized development branch. [Demonstration runbook](DEMO_PROFILE.md)
- **Final RAG checkpoint** Targeted comparison retrieval, scheme scoping, and evidence-gap handling. A passage on a shared section boundary must identify a compared side directly to count for that side. The before-and-after ranking outputs exactly matched the recorded runs for both sets. The final suite passed **223/223 pytest**, **42/42 Node**, syntax checking and **67/67 mocked-provider localhost checks**. [Evaluation report](../reports/rag_retrieval_evaluation.md#final-offline-comparison)

## Deployment resource inventory

| Resource | Status at checkpoint | Runtime role and candidate |
|---|---|---|
| `data/processed/student_features.csv` and `feature_manifest.json` | Committed, generated by `src/preprocess.py` | Required for populated cohort data and tabular inference. The working features endpoint returns the manifest. |
| `models/risk_classifier.joblib` | Committed, generated by `src/train_model.py` | Required for XGBoost serving. The separate comparison artifact is offline evidence. |
| `models/lstm_risk_classifier.pt`, `data/processed/lstm_sequences.npz`, and `lstm_sequence_metadata.csv` | Committed, generated by the Weekly LSTM sequence and training scripts | Required for LSTM serving. The checkpoint and saved sequence inputs loaded in both snapshots. |
| `data/processed/rag_chunks.jsonl` and `rag_embeddings.npy` | Committed, generated by the PDF extraction, chunking, and embedding pipeline | Required local index inputs for RAG. Both snapshots had 5,287 by 384 embeddings. Model initialization and provider readiness remain unverified. |
| `web/index.html`, `web/app.js`, and `web/style.css` | Committed | Required static frontend resources. All three served their expected bytes in both snapshots. |
| `data/processed/cutoff_diagnostics.csv` | Committed in the packaging checkpoint | Optional for startup and needed to populate the cutoff table. The aggregate CSV is byte-unchanged from the verified candidate. |
| `data/processed/cn_concept_catalog.json` and `cn_diagnostic_questions.json` | Ignored and absent from the archive | Required for CN sessions. Keep both outside Git unless their provenance and publication permissions are approved. |

### Clean-checkout verification

- An isolated `git archive` of the checkpoint started using the already installed Windows Python 3.12.10 runtime. Health, overview, features, static files, both model predictions, and RAG file access passed. Health reported 27,522 rows, 63 predictors, and cutoff day 28. The cutoff endpoint returned HTTP 200 with an empty table. Both CN session requests returned HTTP 500. The server logged `FileNotFoundError: [Errno 2] No such file or directory` for `data/processed/cn_concept_catalog.json`. Both CN inputs were absent.
- A second archive of the same commit overlaid only `.gitignore`, `server.py`, `src/cn_diagnostic_service.py`, and the aggregate cutoff CSV. Both predictions matched the checkpoint values of 18.6% and 46.6% for 6516 / AAA / 2014J. The cutoff endpoint returned HTTP 200 with days 14, 21, 28, 42, and 56. Both CN session requests returned HTTP 503 with `Computer Networks diagnostic resources are unavailable.` Health retained its original fields and now reports file presence for each CN input and the cutoff CSV, plus whether cutoff rows loaded. File presence does not certify valid content or successful operation.
- The candidate working tree passed **79/79 pytest cases in 12.14 seconds**, including seven new deployment cases. Both Node regression tests and JavaScript syntax checking passed. Both snapshot smoke commands exited **0** against their respective expected behaviors. Temporary servers and archive copies were removed. These checks verify local behavior using preinstalled packages. The Linux build and hosted Render behavior remain unverified.

### Resource provenance and distribution

- The cutoff CSV is generated by `cutoff_diagnostics()` in `src/preprocess.py`. Reproduce it using the approved local OULAD archive and `--cutoff 28` with separate `--processed-dir` and `--reports-dir` outputs. Its five rows and eight aggregate columns match section 4 of [the committed data-quality report](../reports/data_quality_report.md) numerically. The CSV contains no student records or identifiers. Source attribution is Jakub Kuzilek, Martin Hlosta, and Zdenek Zdrahal, Open University Learning Analytics Dataset, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The CSV is an EduPulse aggregate adaptation. [Authors' dataset record](https://doi.org/10.6084/m9.figshare.5081998.v1), [UCI dataset and license](https://doi.org/10.24432/C5KK69).
- The local CN concept catalog names the VTU 2022 Scheme, Semester 5 syllabus as its source. Both files are curated demo material pending faculty verification. The reviewed checkout has no generator or documented license for these question and concept banks. They are instructional material rather than student records. Ownership and redistribution permissions still require confirmation. Once approved for use, provision both files privately at the required runtime paths and verify Modules 1–5 on the intended deployment. The historic archive test deliberately excluded them.

### Expected Render configuration

These are the historically reported settings. The current hosted revision, settings, and file provisioning were not inspected.

| Setting | Historically reported value |
|---|---|
| Plan | Render Free |
| Deployment branch | `master` |
| Build command | `pip install -r requirements.txt` |
| Start command | `uvicorn server:app --host 0.0.0.0 --port $PORT` |
| Intended Python version | 3.12.10 |

## Textbook AI acceptance

- The Textbook AI tab now uses a light workspace with a separate question form, submitted-question summary, white reading surface, copy control, and retrieved PDF references. Marked and DOMPurify render Markdown through a sanitized fragment. A missing renderer or sanitizer triggers plain-text rendering. Tables and long code scroll inside the answer. The responsive Sections control gives small screens access to all eight sections.
- The RAG route preserves `answer`, `sources`, `provider`, and `fallback` and adds `generation_mode` with `primary`, `backup`, or `retrieval_only`. OpenRouter uses the standard-library request import. Blank and non-text provider responses advance the chain, the retrieved-passages response uses real paragraph breaks, and the UI labels each outcome. Seven specific mojibake sequences observed in saved samples are repaired without changing valid Unicode. Provider model defaults and retrieval behavior are unchanged.
- The full suite passed **89/89 pytest cases in 15.92 seconds**, including ten new RAG cases. Both existing and seven new Node regressions passed, as did JavaScript syntax checking. A 12-request loopback smoke check covered health, static files, two enrolments through all three routes, one CN session, and empty RAG input validation.
- Headless Chrome at **1440 × 1000** and **390 × 844** used the app's public Marked, DOMPurify, Chart.js, and font assets with mocked RAG responses. Inspection included screenshots, keyboard navigation and focus, loading and error states, copying, three provider outcomes, Unicode, source deduplication, and plain-text fallback. Normal answer text measured **10.35:1** against white with font sizes **17 px** and **16 px**, respectively. The document did not overflow horizontally after the navigation correction. Wide tables and code scrolled inside the mobile answer. Live provider operation, retrieval quality, and faculty acceptance remain open.
- The user approved the light design direction and reported a successful local Groq-generated answer. The subsequent layout check used mocked answers to isolate presentation. At **100% zoom**, the desktop width limit and padding restricted the visible cards to **1,152 px**. The CSS-only refinement widened the wrapper from **1,240 to 1,320 px** and the card grid from **1,152 to 1,272 px** at **1440 × 1000** and **1920 × 1080**. The question panel remained **320 px**, the answer card expanded from **804 to 924 px**, and the maximum prose width kept the measured text column at **736 px** versus **734 px** before. Desktop references gained spacing and slightly larger text. At **390 × 844**, the **351 px** stacked grid and accessible Sections menu were preserved. Chrome showed no page-level horizontal overflow at any of the three widths. All nine Node tests, the JavaScript syntax check, and 12 localhost smoke checks passed.

## Unified application UI verification

- Shared navigation, branding, and all seven dashboard and diagnostic sections now use off-white backgrounds, white panels, navy and slate text, blue controls, visible focus, and risk labels with explicit text. Dashboard charts use the shared palette. Tables scroll inside their cards. The Textbook AI workspace and its answer rendering are preserved.
- Actual headless Chrome screenshots and interactions covered all eight sections at **1440 × 1000**, **1920 × 1080**, and **390 × 844** at 100% zoom. No section overflowed the page horizontally. Testing exposed mobile overflow in Pipeline Audit and a drawer focus timing issue. Both passed the final rerun after the fixes.
- Chrome exercised all four Overview charts, cohort search, filters, sorting and pagination, both 80329 enrolments and saved predictions, simulator controls, all five cutoff rows, the 63-feature catalog, Pipeline Audit figures, and a complete 14-question local Module 1 session with six mastery rows and six prerequisite entries. Keyboard testing covered section navigation and drawer focus on open, Escape, and close.
- Mocked Textbook AI responses verified sanitized Markdown, Unicode, references, copying, loading, error, and all three provider labels. Normal answer text measured **10.35:1**. Wide Markdown tables and code scroll inside the answer surface. No external AI provider calls were made during verification.
- The complete `tests/` suite passed **89/89 in 15.86 seconds**. All **9 Node regressions**, JavaScript syntax checking, and **12 localhost smoke checks** passed. Pytest, Node, and the Chrome and smoke command each exited **0**. The local test servers and browser processes were stopped. Backend code, API contracts, model artifacts, thresholds, datasets, and CN resources were outside the unified UI changes.

## Knowledge Tracing stabilization

- Session creation now fixes the authorized question scope. Rejected answers preserve the mastery and prerequisite reports, and concurrent duplicate answers count once. Module reports contain only their own concepts. Omitted and null module requests return all 17 concepts from the local bank. The BKT calculation and two-attempt and 70% readiness criteria are unchanged.
- The API distinguishes unassessed prerequisites from assessed low mastery, names prerequisites in other modules, and explains where to gather evidence. The UI shows an unassessed label and suppresses unsupported prerequisite percentages. The browser picker still offers Modules 1 and 2.
- Coverage by module is **14 questions / 6 concepts**, **32 / 8**, **5 / 2**, **2 / 1**, and **0 / 0**. The Module 1 TCP/IP and OSI concepts each have one item. Modules 3 and 4 have partial coverage, and Module 5 is absent. The catalog's only cross-module dependency is Module 3 Packet Switching requiring Module 1 Computer Networks and Network Types. All 53 questions and 17 concepts are flagged unverified. [Per-concept inventory and academic source requirements](PROJECT_CONTEXT.md#local-diagnostic-coverage).
- The full suite passed **104/104 pytest cases in 16.17 seconds**, including 15 added cases. All **9 Node regressions**, JavaScript syntax checking, and **30 localhost diagnostic requests** passed. Browser screenshots and interactions verified complete Module 1 and 2 workflows at **1440 × 1000** and **390 × 844**. A test-only browser selection also completed the five Module 3 questions to verify the cross-module missing-evidence display. No page-level overflow was observed. Chrome and the loopback server were stopped.
- Both diagnostic JSON files were preserved and remain ignored. Faculty verification and approved private deployment provisioning are still required.

## Five-module CN diagnostic expansion

- The local banks grew from 53 questions and 17 concepts to **115 questions and 34 concepts**. Counts by module are **22/7**, **37/8**, **21/7**, **15/5**, and **20/7**. All assessed concepts have at least two items. Unique IDs, valid answer keys and options, valid prerequisite and concept references, draft flags, and the acyclic 27-edge prerequisite graph passed validation. The [coverage matrix](PROJECT_CONTEXT.md#local-diagnostic-coverage) records per-concept counts and the academic references.
- The live module picker takes counts from `GET /api/cn-knowledge-tracing/modules`, which reports data from the installed files or returns HTTP 503 when they are missing. The draft disclaimer and session-based mastery reporting remain visible. Two introductory switching items were remapped and two existing items were revised with verified source references. BKT and readiness thresholds were unchanged.
- **111/111 pytest cases in 16.36 seconds**, **9/9 Node regressions**, and JavaScript syntax checking passed. **149 localhost API requests** exercised all 115 items plus invalid and cross-module cases. Headless Chrome completed Modules 1 and 2 at **1440 × 1000** and Modules 3–5 at **390 × 844** with the actual bank, correct question counts and reports, and no page-level horizontal overflow. The local test server and Chrome were stopped.
- The ignored backups are in `data/processed`. SHA-256 was verified against the original files before editing.
  - `cn_concept_catalog.json.before_cn_coverage_20261208.bak` — `047dffb558b4149e3b008c864008da0432c37a47cf9298d1f5dd85217544a323`
  - `cn_diagnostic_questions.json.before_cn_coverage_20261208.bak` — `d5633505d24fb936ebaec935ae4b83d09fe833e5c5676a634d58397ec80443bf`

## Private CN checkpoint and faculty review

- The ignored folder `data/processed/cn_private_checkpoint_20261208` contains byte-for-byte copies of the 115-question and 34-concept banks, the SHA-256 `manifest.json` associated with the CN code commit, and the 115-row `faculty_review.csv`. The CSV includes question wording and options, module and concept mappings, answer keys, explanations, available item references, prerequisite relationships, and both verification flags. It is local review material pending permission and faculty review.
- Expanded catalog SHA-256 is `7f686a24b3587a59dab5d0509004af37205ed4dc8869541af7eeeff46883a271`. Expanded question bank SHA-256 is `c3a5f44f9e1ab96b1a8089584a40ae39d099df366aff8fa85037c0dc7f21f136`. Both match the active files. The Git checkpoint alone requires separate bank provisioning to run the diagnostics.

## Session-guided coaching verification

- Knowledge Tracing surfaces up to five session-based study, assessment, and reinforcement steps in its progress and final reports. Prerequisites are prioritized, and zero- or one-attempt estimates do not trigger low-mastery study recommendations. Cross-module assessment guidance names the module. The two-attempt and 70% rules are unchanged.
- **Study with Textbook AI** opens an editable Computer Networks question. Zero RAG requests are made at handoff. Explicit submission uses the existing standalone Textbook AI request with the edited question, subject, and retrieval limit. The draft staging control can restore a previous question. New diagnostic sessions clear old recommendations and reject delayed report responses from the prior session.
- The full suite passed **117/117 pytest cases in 16.08 seconds**. All **12 Node regressions**, JavaScript syntax checking, and **39 localhost API requests** passed. Headless Chrome completed Module 1 at **1440 × 1000** and Module 3 at **390 × 844**. Both verified evidence-based guidance, focus at the beginning of the prepared question, mock responses only after explicit submission, clearing recommendations when changing sessions, and no horizontal overflow. Chrome and the local server were stopped.

## RAG grounding verification

- The final offline run improved complete top-five coverage from **10/13 to 12/13** on the preserved original set and from **2/7 to 4/7** on the independently framed extension. Any judged top-five evidence improved from **12/13 to 13/13** and **3/7 to 5/7**, respectively. IPv4 fragmentation and DNS already reached the judged passages for the new phrasings. The stricter circuit-capacity comparison, TCP/UDP, shared-Ethernet collision question, and DNS syllabus lookup still have missing judged evidence. The six negative cases continue to retrieve same-subject candidates and require independent answerability review.
- Local tests passed **222/222 pytest**, **42/42 Node**, syntax checking, and **66/66** loopback API checks with both provider transports mocked. Chrome at **1440 × 1000** and **390 × 844** verified the incomplete-comparison notice, retained references, unmatched citations, and the guided-learning workflow. The three reference risk prediction pairs matched. No provider quality or semantic validation claim follows from these tests.

- The indexed inventory is **3,586 CN textbook chunks**, **1,489 TOC textbook chunks**, **107 IR excerpt chunks**, and **105 scheme and syllabus chunks**. TOC matches the BCS503 textbook edition and is suitable for a module-level diagnostic source audit. The local IR PDF contains the 1999 edition's introduction and front matter. A broader BAI515B bank requires approved advanced chapters aligned to the syllabus.
- The [offline retrieval benchmark](../reports/rag_retrieval_evaluation.md) uses an existing cached MiniLM snapshot and 16 locally judged questions. Before and after, the ranks of all returned chunks were identical. At least one judged page was retrieved at top 1/3/5 for **5/13**, **10/13**, and **12/13** answerable cases. All evidence groups were hit at top five for **10/13**. All three gap cases returned candidates within their filters. No relevance cutoff was added.
- Tokenless BM25 queries previously raised a key error and now retain semantic ranking. With no usable passages the API reports insufficient sources before invoking a provider. The prompt distinguishes substantive textbook evidence from contents and syllabus material. It asks for an explicit evidence-gap statement when the supplied passages cannot answer.
- Citation checks distinguish matching metadata, unmatched markers, and missing markers. Incorrect citations stay visible and are never substituted. Retrieved references are displayed separately. A metadata match does not establish claim support. Provider abstention on live questions remains unverified.
- The full suite passed **128/128 pytest cases in 16.61 seconds**, all **16 Node regressions**, and JavaScript syntax checking. **11 mocked-provider localhost API smoke checks** passed. Headless Chrome verified seven citation and availability states at **1440 × 1000** and **390 × 844**, with active Markdown sanitization, unchanged reference page metadata, and no horizontal overflow. Chrome and the loopback server were stopped.

## Model reporting and inference verification

- Independent local inference with the three saved artifacts reproduced every scalar metric and confusion cell in the seven saved validation and test rows, plus all 14 validation threshold-sweep rows. The tabular and sequential files matched on all 27,522 enrolment keys and targets. The 2014J holdout contains 9,211 enrolments across 8,862 students. Of those students, 1,257 also occur in serving XGBoost training, 764 in comparison-model training, and 551 in the validation split. [Artifact identities, exact metrics, and confusion counts](PROJECT_CONTEXT.md#model-artifacts-and-saved-results).
- Both prediction APIs retain their legacy fields and add the serving artifact filename. The drawer shows separate XGBoost and Weekly LSTM scores alongside the historical outcome and the score criteria. Serving XGBoost tiers rounded one-decimal percent scores at 25%, 45%, and 70%. Serving LSTM uses the unrounded score at 50%. Pipeline Audit uses `GET /api/model-evaluation` to label 2014J results by artifact and threshold, including the offline 40% comparison XGBoost and 45% LSTM cutoffs selected on 2014B. ROC AUC and average precision summarize ranking. Accuracy uses the stated evaluation threshold.
- The Feature Catalog and Overview account for all **63 predictors** across 9 enrolment attributes, 6 registration and course-timing inputs, 22 assessment inputs, and 26 VLE inputs. The five metadata additions cover scheduled days remaining and four weekly click totals. The predictor names, order, values, and model inputs were preserved. The simulator shows seven effective controls and identifies the result as an illustrative rule-based score. The legacy `studied_credits` field remains accepted and has no effect.
- **139/139 pytest cases in 17.64 seconds**, **18/18 Node regressions**, JavaScript syntax checking, and **21 localhost API checks** passed with exit code **0**. The existing artifacts returned unchanged scores for `6516 / AAA / 2014J` (18.6% Low Risk and 46.6% On Track), `80329 / CCC / 2014J` (90.7% Critical Risk and 59.2% At Risk), and `80329 / DDD / 2014J` (46.4% Elevated Risk and 34.7% On Track). Ambiguous identities returned HTTP 409 and invalid enrolment combinations returned HTTP 404.
- Headless Chrome at **1440 × 1000** and **390 × 844** exercised all three drawer examples, the 63-feature catalog and its search, the five held-out rows, and the simulator controls. The document had no horizontal overflow. The browser and loopback server were stopped. No external AI provider requests were made.
- OULAD lacks grade-release timestamps, so eligible recorded scores are treated as available at cutoff. The chronological split permits repeated student IDs across presentations. Independent calibration, subgroup validity, and external validation with VTU students remain unestablished.

## Personalized Study Plan verification

- The CN mastery report offers a local-date picker, 15/30/45/60-minute budgets with a 30-minute default, and an ordered plan showing planned and unused minutes. Assessment, targeted study and reinforcement have separate actions. Deferred items explain the prerequisite evidence or question coverage needed. The rules and additive session API are described in [project context](PROJECT_CONTEXT.md#personalized-study-plan).
- Live Module 1 examples included a 15-minute assessment-first plan with 10 minutes for Data Communication, a 30-minute plan with 15 minutes of targeted Data Communication study after two incorrect answers (17.21% estimated mastery), and a 30-minute plan with two 10-minute assessment activities plus a 10-minute Data Communication self-check after two correct answers (89.03%). These are session estimates for demo diagnostics.
- **158/158 pytest cases in 17.01 seconds**, **25/25 Node regressions**, JavaScript syntax checking, and **26 focused localhost API checks** passed. The API checks covered all budgets, bank scope, repeatability, session isolation, invalid requests, unchanged mastery, and unchanged scores for the `6516 / AAA / 2014J` model replay.
- Headless Chrome at **1440 × 1000** and **390 × 844** exercised real assessment-first, low-estimate and reinforcement sessions, keyboard generation, evidence and duration changes, cross-module guidance, request-error recovery, and editable Textbook AI handoff. The **1920 × 1080** check covered assessment-first planning and duration changes. Normal planner text measured **9.55:1** against its surface. No page-level horizontal overflow or automatic Textbook AI requests were observed.
- Planning does not save progress or transfer assessment evidence across sessions. Generated plans expire with the diagnostic session. Date and duration remain available while changing sessions on the same page. Persistent personalized guidance remains open.

## Textbook-grounded practice verification

- The Knowledge Tracing plan and coaching report can open a focused practice panel. Generation waits for an explicit learner request. One question is retained per session, and grading reveals the answer, explanation, objective, and validated passage identity once. Practice leaves the plan, Textbook AI drafts, and BKT evidence intact. Browser tests distinguish insufficient evidence, malformed output, and unavailable providers. [Practice architecture and constraints](PROJECT_CONTEXT.md#textbook-grounded-concept-practice).
- This focused evaluation used the existing MiniLM cache and the local textbook PDF. The three reviewed original mock items were checked against these one-based PDF pages and passed the structured provenance check through localhost. Their passages ranked within the top five after topic and scope filtering.

| Case | Source evidence and expected outcome |
|---|---|
| Data Communication | `Computer Networks Textbook.pdf`, page 43, `chunk_000184`, rank 1. The cable in an exchange is the transmission medium. |
| OSI Reference Model | Same PDF, page 83, `chunk_000307`, rank 1. OSI provides a layered design framework. The mock primary timeout recovered with a valid backup item. |
| HDLC and PPP | Same PDF, page 344, `chunk_000985`, rank 2. Normal response and asynchronous balanced are the two common HDLC modes in the passage. |
| Evidence gaps | An empty index or unmatched topic skips providers. A mocked provider abstention from retrieved content also returns insufficient evidence and contains no question. |
| Validation and availability | Unknown passages or pages, non-matching quotations, and malformed items are rejected. Exhausting both providers yields a distinct unavailable or invalid-response outcome. |

- The local checks establish application behavior and evidence provenance for representative examples. They do not establish live provider quality, faculty acceptance, or full-bank coverage. No external LLM was called. Optional prerequisite practice could use some otherwise unallocated study time in a future iteration. The scheduler's allocation rules are unchanged.
- The final run passed **189/189 pytest cases in 19.80 seconds**, **32/32 Node regressions**, JavaScript syntax checking, and **28/28 localhost API checks**. Headless Chrome completed the diagnostic-to-plan-to-practice flow at **1440 × 1000**, **390 × 844**, and **1920 × 1080**, replaying correct and incorrect answers, regeneration, validation and provider failures, evidence gaps, and return navigation. Keyboard focus was visible, normal notice text measured **10.35:1**, and the page did not overflow horizontally. Chrome and the localhost server exited after verification.

### Independent practice acceptance

| Severity | Reproduced finding and disposition |
|---|---|
| Critical | None observed in the reviewed local scenarios. |
| High | Explicit answer keys, choice checkmarks, and named instruction markers could pass otherwise valid output. Practice now rejects these forms and selected deceptive formatting. A false key paired with a real quotation can still pass provenance checks. Independent semantic review is a release requirement. |
| Medium | Socket inactivity limits could allow a trickling response to hold a session beyond its stated timeout. Practice now uses asynchronous per-provider deadlines. A failed replacement previously discarded the active question. It now preserves the question, and the UI distinguishes busy from stale answers. |
| Medium | Exact catalog wording missed four textbook concepts and retrieved weak IPv4 prefix evidence. Verified textbook terminology and scoped page ranges recovered evidence. An FTP abbreviation also prevented validation of a relevant source span and is now recognized. |
| Low | The browser now rejects malformed ready responses before showing a question, and regression tests exercise both busy-answer retry and delayed grades after navigation. |
| Deferred enhancement | Faculty review, approved live provider evaluation, session expiry policy, and interactive Socratic coaching remain open. |

#### Retrieval-only coverage

The real-index audit used the cached MiniLM model and inspected the supplied top five passages for each concept. **Relevant** means specific material for representative catalog scope. **Partial** means useful evidence for some subtopics, or ambiguous support for a comparison. **Insufficient** means no usable candidate. These are passage-level judgments and do not establish question correctness. Before correction, the four zero-candidate concepts were introductory packet switching, data-link framing, data-link control services, and medium access control.

| CN module | Relevant evidence | Partial or ambiguous evidence |
|---|---|---|
| 1 | Data Communication, Computer Networks and Network Types, Protocol Layering, TCP/IP Protocol Suite, OSI Reference Model, Transmission Media, Packet Switching Fundamentals | None |
| 2 | Error Detection and Block Coding, Cyclic Codes and CRC, Checksum, Data-Link Framing, Flow and Error Control, Data-Link Control Services | HDLC and PPP (HDLC material is stronger), Medium Access Control (contention stronger than controlled access) |
| 3 | Packet Switching and Forwarding, Network Layer: Addressing and Routing, IPv4 Addressing and Prefix Matching, Routing Algorithms, Multicast Routing and MOSPF | IPv4 and IPv6 Datagrams (IPv6 dominates), Unicast Routing Protocols (incomplete evidence across RIP, OSPF, and BGP) |
| 4 | Transport Layer: Reliable End-to-End Delivery, UDP Service and Datagram Format, TCP Connection Lifecycle, TCP Reliability and Flow Control, TCP Congestion Control | None |
| 5 | Client-Server Programming, Web and HTTP, File Transfer Protocol, Electronic Mail, TELNET and Remote Terminals | Domain Name System (resolution details incomplete), Secure Shell (overview does not cover all authentication and channel details) |

The final coverage judgment is **28 relevant, 6 partial, 0 insufficient**. The focused review covered **14 academic scenarios**. Twelve original mock items passed direct one-based PDF and validator checks. Two subtopics remained evidence gaps. Two additional false-key controls used genuine OSI and framing citations. They still passed provenance validation with the unverified status, and reviewer judgment rejected their keys. The [live acceptance protocol](PROJECT_CONTEXT.md#textbook-grounded-concept-practice) requires separate authorization and source permission.

| Module | Direct PDF review and answer reasoning |
|---|---|
| 1 | Page 43 distinguishes the transmission medium from the sender and receiver. Page 83 supports OSI as a reference framework. Page 253 supports treating packets independently in a datagram network. |
| 2 | Page 334 supports escaping a delimiter-like payload byte, page 338 supports independent frames in connectionless service, page 344 supports HDLC's NRM and ABM modes, and page 365 supports the absence of an assigned controller in random access. |
| 3 | Page 589 supports choosing the longest matching mask. The IPv6-centered retrieved set did not support the requested detailed IPv4 fragmentation item. |
| 4 | Page 776 supports UDP's unreliability and connectionless operation. Page 844 supports the three phases of a TCP connection. |
| 5 | Page 916 supports default HTTP/1.1 persistence and page 929 supports FTP data versus control connections. Retrieved DNS passages did not support a complete item on recursive versus iterative message flow. |

The final run passed **199/199 pytest** in **18.11 s**, **34/34 Node regressions** in **97 ms**, `node --check web/app.js`, and **49/49 localhost API checks** in **4.15 s**, all with exit code **0**. Pytest ran with `python -B -m pytest -p no:cacheprovider tests -q --basetemp <private temp>`. The Node run used `node --test` on both `tests/*.test.cjs` files. The local Node harness launched the mocked application and headless Chrome at **1440 × 1000**, **1920 × 1080**, and **390 × 844**. It verified long-text wrapping, keyboard selection, focus restoration, stale-response suppression, loading and failure states, and no page-level horizontal overflow. The API checks covered all five modules, preserved study plans and recommendations, ordinary Textbook AI fallback and unmatched-citation warnings, and three unchanged XGBoost/LSTM reference pairs. No live provider requests were made.

### Interactive Socratic coaching

The guided exercise uses the grounded practice question and one-item session slot. Learners record a first prediction, optionally write their reasoning, request up to two graduated general hints, and keep or revise the prediction before revealing the answer. Feedback includes the initial and final choices, hint use, and learner notes beside the sourced explanation. Written reasoning stays local to the session and receives no automated score. Diagnostic attempts, mastery, and plans are preserved. See [guided mode and state transitions](PROJECT_CONTEXT.md#interactive-socratic-coaching).

The full suite passed **202/202 pytest cases in 18.50 s**, **36/36 Node regressions**, and `node --check web/app.js`. The offline localhost harness passed **61/61** checks, including ordinary practice, Textbook AI backup and citation warnings, all five CN modules, and three established XGBoost/LSTM reference pairs. Headless Chrome exercised the full study-plan-to-guided-practice flow at **1440 × 1000**, **1920 × 1080**, and **390 × 844**. Checks included keyboard selection, long-text wrapping without horizontal overflow, two hints, correct and incorrect answers, evidence-gap recovery, and return to the original plan. Chrome also verified that the hint button disappears when the two hints are exhausted. Provider transports were mocked. There were no live AI requests or provider calls for guided steps after generation.

### Risk-to-learning integration

**Explore learning support** opens Knowledge Tracing from the OULAD drawer at all risk tiers and when a model is unavailable. The two prediction cards maintain their individual results and decision criteria. The drawer provides general support guidance and faculty notes, with no inference about CN concept weaknesses. Navigation makes no network request and transfers no enrolment data. The existing learner session, plan, and guided item remain available. Starting a replacement diagnostic requires confirmation and a successful response. [Workflow and evidence boundaries](PROJECT_CONTEXT.md#risk-to-learning-pathway).

The full suite passed **202/202 pytest** in **20.12 s**, **40/40 Node regressions** and JavaScript syntax checking. Localhost API verification passed **61/61** checks. Headless Chrome verified **1440 × 1000**, **1920 × 1080**, and **390 × 844**. It went from the cohort drawer through a Module 1 diagnostic, mastery, a study plan, grounded practice, and guided feedback. It checked keyboard navigation, long-text wrapping, model outage recovery, preservation across an enrolment switch, confirmation cancellation, and no horizontal overflow. All three reference prediction pairs matched their existing values: 18.6% / 46.6% for `6516 / AAA / 2014J`, 90.7% / 59.2% for `80329 / CCC / 2014J`, and 46.4% / 34.7% for `80329 / DDD / 2014J` (XGBoost / LSTM). Provider transports were mocked. Live provider quality, academic verification, and release acceptance remain open.

## Release audit

The local candidate is ready for supervised demonstration with approved inputs. Public release remains blocked by access and redistribution decisions, academic acceptance, genuine provider review, and hosted verification.

### Findings and corrections

| Severity | Confirmed finding | Correction and remaining scope |
|---|---|---|
| High | Four unauthenticated routes exposed individual OULAD enrolments or model scores, and the detail route returned the whole feature row. | Individual enrolment access defaults off. Opt-in detail output is limited to fields used by the demo and its existing guidance. A public role/access policy and decision on the tracked student-level artifacts remain open. |
| High | Unauthenticated Textbook AI and practice generation could consume provider resources. Ordinary Textbook AI lacked the practice path's bounded deadlines. | Generation defaults off. When enabled, a shared process budget admits two concurrent requests and 12 starts per rolling minute. Both providers get individual 12-second deadlines. Caller-level access, quotas, abuse monitoring and cost controls remain release decisions. |
| Medium | Diagnostic sessions accumulated indefinitely. | Added a configurable 30-minute idle timeout and 64-slot ceiling. Active requests hold leases, creation reserves capacity, and one practice item is retained per session. Existing sessions are not evicted to make room. The browser reports expiry and requires an explicit restart. |
| Medium | Wildcard credentialed CORS was configured despite a same-origin UI. Student search interpreted input as a regular expression, and malformed searches could fail. | Removed CORS middleware, switched to bounded literal search, and limited sorting to demonstration fields. API validation bounds request bodies and relevant inputs, and responses carry `Cache-Control: no-store`. |
| Medium | Some model and textbook failures returned exception text. Unreadable CN JSON could surface an internal error. | API failures give generic explanations while relevant logs record error types. Validation errors omit request values. Unreadable diagnostic resources return HTTP 503. The direct local launcher disables request logs to avoid logging session-bearing URLs. |
| Release concern | Opaque UUID session IDs are bearer-style handles. A caller who knows a handle can use it, and anonymous callers can fill the process quota. | No learner identity or authentication was added. Keep restricted workflows behind approved access controls, enforce request limits at the access boundary, and keep session handles out of logs and screenshots. |
| Release concern | The browser loads CDN scripts and fonts, including an unpinned Marked URL. Data renderers trust committed dataset values and reports. | Generated and learner-entered text uses text nodes, or sanitized Markdown with a plain-text fallback. No user-controlled HTML path was found in the reviewed workflow. Review dependency pinning, integrity, and browser security policy before public release. |

Default unauthenticated access includes the dashboard, figures, OpenAPI and interactive docs, health, aggregate overview and cutoff data, the feature catalog, model evaluation, and the risk and BKT simulators. Provisioning the CN banks makes the corresponding diagnostic routes usable. The individual enrolment and model prediction routes and both AI generation entry points require explicit opt-in. Public release needs a decision about each enabled surface.

### Clean snapshot and private provisioning

- The audit archived the local checkpoint and overlaid only the changed runtime files. The **19-check** clean run passed in **1.96 s** using `python -B server.py` on a dynamically assigned loopback port. It served 27,522 rows, 63 predictors, populated cutoff diagnostics, model reports and static files. CN modules and creation returned HTTP 503 with the resource message. Individual enrolment routes and AI generation remained disabled. The tracked files outside the static mounts were unavailable over HTTP.
- The **30-check** run passed in **2.67 s** using one Uvicorn worker. It used hash-verified temporary copies of the two CN JSON files outside the archived checkout. `EDUPULSE_CN_RESOURCES_DIR` resolved both files, all five modules opened, and their inventory totaled 115 questions. The 6516 reference pair matched with enrolment access enabled. Health showed the RAG index files present. Generation remained disabled in both runs. Both listeners stopped and the smoke command exited **0**.
- The supported local method is an absolute, access-restricted directory containing `cn_concept_catalog.json` and `cn_diagnostic_questions.json`. Keep a SHA-256 manifest and verify inventory after startup. On approved hosting, Render documents secret files under `/etc/secrets`, with a 1 MB combined limit per service or environment group. The two current banks total about 115 kB. An approved administrator would set `EDUPULSE_CN_RESOURCES_DIR=/etc/secrets` and verify hosted permissions, hashes and module readiness. This mechanism was verified in documentation only. Render Free has an ephemeral filesystem and does not support persistent disks. [Render secret files](https://render.com/docs/configure-environment-variables#secret-files) · [Render Free limitations](https://render.com/docs/free)
- For any approved Render candidate, verify the selected revision, set `PYTHON_VERSION=3.12.10`, build with `python -m pip install -r requirements.txt`, and start with `uvicorn server:app --host 0.0.0.0 --port "$PORT" --workers 1 --no-access-log`. Use `/api/health` for liveness, inspect its access and resource flags, and verify enabled routes separately. Provision the existing MiniLM embedding model through an approved cache path or controlled setup before enabling RAG. The development check used the existing offline cache. A Linux build, cold start, rendered charts from the public CDN, and actual Render settings remain unverified in this audit. [Render Python version](https://render.com/docs/python-version) · [Render port binding](https://render.com/docs/web-services#port-binding)

### Content and publication inventory

| Asset | Disposition before broader release |
|---|---|
| Original FastAPI, diagnostic, frontend and test code | Tracked. Confirm project ownership and an intentional code license. The audited checkout has no standalone license file. Review third-party component notices as part of packaging. |
| XGBoost and Weekly LSTM model files, including the offline comparison artifact | Tracked. Document training provenance and distribution approval. Serving loads trusted artifacts from disk. Keep artifacts outside user upload and static mounts. |
| OULAD-derived `student_features.csv`, LSTM metadata and sequence arrays | Tracked baseline student-level data. Confirm permitted distribution and public access despite source anonymization. Decide whether a release can use aggregates or separately approved demonstration data. |
| Cutoff table, aggregate evaluation reports, and figures | Tracked. Keep OULAD attribution, verify aggregate disclosure risks, and preserve metric, cutoff and population limitations. |
| `rag_chunks.jsonl` and `rag_embeddings.npy` | Tracked derivatives of textbooks and syllabi. Confirm rights for each indexed source, excerpt redistribution, derived embeddings and provider transmission. The chunks include source text. |
| Raw OULAD, original PDFs, CN bank/catalog, private review CSV and acceptance evidence | Local or ignored. Keep outside the release checkout and public static paths. Obtain academic sign-off and permission before hosting or uploading private CN files. |

Source attribution for OULAD is Kuzilek, Hlosta and Zdrahal, under CC BY 4.0. The license applies to the source dataset. Permissions and access decisions for the intended release still need to be documented. [OULAD dataset and license](https://archive.ics.uci.edu/dataset/349/open+university+learning+analytics+dataset) · [Dataset paper](https://doi.org/10.1038/sdata.2017.171)

### Local verification and workspace inventory

- **Targeted checkpoint acceptance** **14/14** security tests passed in **7.18 s**, **217/217** full pytest cases passed in **19.40 s**, and **41/41** Node tests and JavaScript syntax checking passed. The review found that a validation error could still echo an unexpected request key. Validation now suppresses that key while retaining the error category and parent field. Tests also cover a body larger than its declared length and release of a generation slot on error, timeout or cancellation. Each attempt still counts toward the rolling admission limit.
- **213/213 pytest** in **16.77 s**, exit **0**, with `python -B -m pytest -p no:cacheprovider tests -q --basetemp <task-temp>`. **41/41 Node tests** in **0.106 s**, exit **0**, and `node --check web/app.js` passed. The first Node run found an outdated assertion promising session availability on a failed restart. The regression now verifies displayed progress preservation and the explicit expiry message.
- **64/64 localhost integration checks** in **1.83 s**, exit **0** with the Chrome harness. They covered five diagnostic modules, plan and mastery invariance, active and stale practice, backup and failure responses, reference predictions, and timed expiry. Both AI transports were mocked. Practice retrieval used the existing local index. Actual scores for the three reference XGBoost/LSTM pairs were **18.6% / 46.6%**, **90.7% / 59.2%**, and **46.4% / 34.7%**.
- Headless Chrome completed the risk-to-learning workflow at **1440 × 1000**, **1920 × 1080**, and **390 × 844** in **6.77 s**, **6.48 s**, and **6.48 s**, respectively. It exercised diagnostic evidence, the study plan, correct and incorrect practice, graduated hints, answer revision, keyboard controls, long-text wrapping, missing model behavior, and expiry followed by explicit restart. No page-level horizontal overflow or automatic Textbook AI calls were observed. External browser URLs were blocked for this run.
- The original untracked files remain in place. Review `cn_module2_questions_import.json` as private instructional material. Review `find_semester_subjects.py`, `inspect_aiml_scheme.py`, `inspect_rag_text.py`, and `validate_rag_chunks.py` with their owner before retaining or retiring them as local utilities. Review `rag_final_test.txt`, `rag_final_test2.txt`, `rag_final_verified.txt`, `rag_raw_answer.txt`, and `rag_repaired_answer.txt` privately as working outputs before deciding their retention. No pre-existing working file was moved or removed.

### Supervised demonstration acceptance

- The documented Windows profile started on **127.0.0.1:8080** with one Uvicorn worker. **14/14** checks passed in **1.93 s**, including static assets, aggregate and model-evaluation responses, a reference enrolment, five CN modules, a mastery report, disabled AI, and unavailable private static paths. No provider credentials were needed.
- A separate mocked-provider run passed **71/71 localhost checks** in **4.42 s**. It tested all five CN modules, structured practice, backup and evidence-gap behavior, mastery and plan preservation, streamed request limits, expiry, capacity and recovery. It used real local models and the existing cached embedding model. No live provider calls were made.
- Chrome completed the faculty and learner walkthroughs at **1440 × 1000**, **1920 × 1080**, and **390 × 844** in **7.08 s**, **6.93 s**, and **6.82 s**. All viewports displayed four overview charts and five Pipeline Audit model rows. The learner answered an actual diagnostic, opened mastery and prerequisites, generated a plan, completed practice and guided feedback, and returned to the plan. Keyboard focus, long question wrapping, and no page-level overflow were verified. The provider transports were mocked.
- The same browser runs verified missing CN banks, AI disabled, mocked generation failure, session expiry, capacity refusal, one model unavailable, and cancelled replacement of an active diagnostic. The three real XGBoost/LSTM pairs matched the existing 2014J reference examples in both API and browser checks. The test commands exited **0** and the temporary listeners were closed.
- The runbook proposes a loopback faculty demo and a restricted public preview with enrolment and AI access disabled. It does not change or verify the existing Render service. Review the current hosted revision in the administrator dashboard before exposing any workflow. Until its revision is verified, treat it as lacking the new security protections. Do not probe individual records for this review.

## Remaining work checklist

Use this section as the release checklist for the [recovered faculty requirements and milestones](PROJECT_CONTEXT.md#recovered-faculty-requirements-and-milestones). **Completed** means verified at the scope stated here. **Partial** means the current evidence covers only part of the requirement. **Pending** entries need work or acceptance evidence. **Deferred** entries are outside this release checklist's core scope.

### Original faculty scope

| Requirement | Status | Evidence and next step |
|---|---|---|
| Sequential early-warning risk classification | Completed locally | Weekly LSTM and tabular XGBoost serve separate day-28 scores. Saved held-out metrics reproduced and all three enrolment examples verified. Use the documented OULAD and calibration limitations in the report and demonstration. |
| Concept Knowledge Tracing and prerequisite gaps | Partial | Sessions, mastery and prerequisites work across all five local CN modules. Faculty verification, approved hosted provisioning and the durable-progress decision remain open. |
| Syllabus-grounded Socratic coaching, micro-learning schedules and practice | Partial | The dated plan, editable Textbook AI handoff, and guided practice flow work locally. Live question quality, faculty acceptance, and adaptive tutoring remain open. |
| Student and faculty dashboards, GitHub repository and public deployment | Partial | Separate faculty and learner workflows passed technical acceptance on localhost. Approve the audience, permissions and released assets before verifying the hosted configuration. The current live revision remains unverified. |

### Core delivery and acceptance

| Work | Status | Acceptance evidence to record |
|---|---|---|
| Personalized micro-learning and study schedule generation | Completed locally | The dated CN plan uses the learner's study-time budget, current mastery and prerequisite evidence. The browser and API checks verified assessment-first guidance, regeneration and reinforcement. |
| Grounded diagnostic and practice-question generation | Partial | The CN practice flow validates question structure and evidence identity. Review genuine outputs against approved syllabus-aligned sources and keep them separate from curated diagnostic assessment. |
| Socratic hints and interactive guided learning | Implemented locally | Guided practice supports an initial prediction, graduated reasoning prompts, revision and reflection. Review question accuracy, hint usefulness, and learner interaction before release. |
| Risk-to-diagnostic-to-coaching flow | Completed locally | The faculty demonstration drawer and independent learner workspace are linked. The local flow covers diagnostics, mastery, personalized planning, and practice or guided learning. Faculty, student, and release acceptance remain open. |
| Student and faculty workflows | Completed locally | Separate localhost walkthroughs passed on desktop and mobile, including readiness and recovery states. Faculty and learner acceptance with an approved audience remains pending. |
| Assessment persistence and session expiry | Partial | Idle expiry, capacity, lease safety and restart recovery were verified for the in-memory prototype. Durable persistence is deferred from the supervised prototype, subject to project-owner and faculty acceptance. |
| RAG comparisons and evidence gaps | Partial | The 16 original cases and 10-case extension now measure complete evidence-group coverage. A named-side gap is reported for supported CN comparisons. Review the unresolved retrieval misses and abstention and citation support on an approved live sample. |
| Claim-level citation accuracy | Partial | Citation page metadata is checked. Review each material claim against its cited passage in a held-out answer set. |
| Genuine provider fallback | Pending | Local mocks verify response handling. Use the documented eight-prompt live acceptance protocol after approval to transmit passages and use providers. Verify a real fallback and review sanitized evidence. |
| Faculty verification of CN diagnostic content | Pending | Review item accuracy, difficulty, distractors, mappings, and prerequisites using the private 115-row review file. Obtain sign-off before labeling items verified. |
| Content redistribution and private bank provisioning | Pending | Establish rights for instructional content and textbook excerpts. Approve a private mechanism to provision both ignored CN files and verify it from a clean deployment. |
| Security and deployment readiness | Partial | Default exposure, shared generation limits, bounded state, and each local profile's relevant behavior were tested. Approve authentication and authorization for restricted views, review the existing public Render revision, and verify the authorized Linux build and settings. |
| Final integration testing and repository cleanup | Partial | Exercised both clean snapshot modes and separate demo workflows. Obtain faculty acceptance, compare hosted behavior when authorized, and resolve local files with their owner. |
| Report, PPT, architecture diagrams, demonstration and viva | Pending | Align academic claims with the verified metrics and serving criteria, document limitations and permissions, and rehearse the 18 December presentation and viva. |

### Planned extensions

| Extension | Status | Dependency |
|---|---|---|
| TOC diagnostics | Deferred from core release | Audit the BCS503 source by module and confirm academic scope. |
| IR diagnostics | Deferred from core release | Obtain adequate, permitted BAI515B sources beyond the indexed introduction. |
| Textbook figure and diagram retrieval | Deferred until after presentation | Establish reliable retrieval and attribution with approved sources. |
| Mathematical notation rendering | Deferred from core release | Verify notation fidelity and accessible rendering when prioritized. |

**Recommended next task** Conduct a supervised faculty acceptance rehearsal using the documented runbook. Record approval of the audience, displayed assets, draft CN questions and temporary assessment sessions before authorizing hosted or live-provider testing.

See [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) for source, model metrics, historical requirements, and scientific limitations.
