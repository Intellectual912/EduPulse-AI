# EduPulse AI: Early-Warning Performance Risk Classifier & Socratic Coaching Platform

## Objectives and architecture

EduPulse AI identifies enrolments that may benefit from early intervention. Its academic objectives are tabular XGBoost risk classification, weekly LSTM sequence classification, concept diagnostics using Bayesian Knowledge Tracing (BKT), textbook-grounded assistance aligned with VTU resources, and coaching and learning recommendations. Keep the two model scores separate and label historical `Fail` or `Withdrawn` outcomes explicitly. Both models were built from OULAD and await validation with VTU students.

`server.py` exposes `server:app` and serves the same-origin vanilla frontend in `web/index.html`, `web/app.js`, and `web/style.css`. It loads the processed feature table and manifest on startup. Saved prediction artifacts load on first use. Diagnostic sessions are in memory. `src/` houses preprocessing, training, evaluation, and RAG ingestion scripts as well as runtime services. `reports/` and `notebooks/data_exploration.ipynb` hold offline evidence. Overview uses native HTML tables and bars. Marked, DOMPurify, and web fonts load from CDNs.

| Frontend section | Service and purpose |
|---|---|
| Overview | `GET /api/overview` for historical outcome counts, unique learners, cohort shares, and within-outcome means with per-measure denominators. |
| Student Cohort and detail drawer | `GET /api/students` for search, filters, stable sorting, and pagination. `GET /api/student/{id_student}` for recorded evidence and labelled rule-based review cues. `GET /api/model-predict/{id_student}` and `GET /api/lstm-predict/{id_student}` display separate model predictions. All three drawer requests use `module` and `presentation` to specify the full enrolment key. |
| Risk Simulator | `POST /api/simulate` returns an illustrative score, seven rule contributions, and general support suggestions for a hypothetical scenario. |
| Cutoff Window and Feature Catalog | `GET /api/cutoff-diagnostics` shows historical V1 and corrected V2. `GET /api/features` supplies the ordered manifest and supplemental architecture metadata inspected from the saved models. |
| Pipeline Audit | Preprocessing checks, reproducible descriptive figures served under `/figures`, and saved test and validation results from `GET /api/model-evaluation`. |
| Textbook AI | `POST /api/rag/ask` receives a standalone question for the selected subject, including edited study prompts explicitly submitted by the learner. |
| Knowledge Tracing | `GET /api/cn-knowledge-tracing/modules` reports available modules and their bank counts. `POST /api/cn-knowledge-tracing/sessions`, `POST /api/cn-knowledge-tracing/answer`, and `GET /api/cn-knowledge-tracing/sessions/{session_id}/mastery` power the diagnostic report and its coaching recommendations. `POST /api/cn-knowledge-tracing/sessions/{session_id}/study-plan` builds a dated plan from the same session evidence. `POST /api/knowledge-tracing/demo` is a standalone BKT API. |

`GET /api/health` reports dataset rows, feature count, and cutoff, along with file presence for the CN and cutoff inputs and whether the cutoff table loaded. It is an availability indicator for those resources. Inference, valid diagnostic content, and RAG operation require separate checks.

Detail and prediction requests with partial identities remain compatible when the supplied fields match one enrolment. Multiple matches return HTTP 409 and missing enrolments return HTTP 404. Both prediction responses also identify the resolved `code_module`.

The retained cohort represents 27,522 historical enrolments and 24,832 distinct anonymized learner IDs. Overview displays the historical Fail/Withdrawn share (12,143/27,522) and subgroup numerator and denominator pairs. Comparison bars share a scale only within each measure. Course submissions and scores show their available enrolment counts. Module mean score uses JSON `null` when no score is defined. The restricted cohort UI has no bulk download control. The drawer shows the two model scores first, their separate criteria, recorded academic evidence, and labelled review cues. Independent CN diagnostic navigation preserves an active session.

## OULAD and experimental design

- The Open University Learning Analytics Dataset has seven raw tables spanning 32,593 enrolments and 22 module-presentations. The retained cohort is **27,522 enrolments** after excluding 5,055 withdrawals on or before the cutoff and 16 registrations after it. The table has **70 columns and 63 predictors**. Its grain is `(id_student, code_module, code_presentation, cutoff_day)`.
- Day 28 was selected using descriptive data availability and scheduled time remaining. **16/22** presentations have due work. The legacy **62.8%** was **20,480/32,593** across the original enrolments. The eligible-cohort figure is **20,067/27,522 (72.91%)**. At day 28, the equally weighted presentation-level median scheduled time remaining is **233.5 days** (range **206–241**). Predictive superiority across cutoffs and intervention effectiveness have not been measured. The retrospective VLE denominator uses the entire recorded log once and is outside the trained features. [Cutoff methodology and field definitions](../reports/cutoff_diagnostics_methodology.md)
- Tabular features include 9 enrolment attributes, 6 registration and course-timing predictors, 22 assessment predictors, and 26 VLE predictors. Scheduled days remaining is a predictor, while the raw scheduled length is metadata only. Cumulative VLE includes negative days and day 28. Four complete week totals cover days 0–27. VLE records do not establish attendance, logins, study duration or verified learning. Assessment inputs require both due date and submission by day 28. Eligible banked scores enter score features but are excluded from late/timing metrics based on submission delay. Grade release is unobserved, so the recorded score on an eligible submission is assumed available.
- Weekly LSTM sequences cover days 0–27 in four steps. Each step has VLE clicks, three TMA/CMA/Exam submission counts, three corresponding late counts, three mean scores, and three missing-score flags. The seven count inputs use a nonnegative `log1p` transform. All ten numeric inputs use checkpoint training means and standard deviations before appending the three masks. Banked assessment events are excluded from the sequence builder.
- The target is eventual `Fail` or `Withdrawn` versus `Pass` or `Distinction`. The retained cohort has 12,143 positives. The comparison XGBoost and LSTM use 2013B (4,122) and 2013J (7,680) for training, 2014B (6,509) for validation, and 2014J (9,211) for held-out testing. Serving XGBoost trains on all 18,311 pre-2014J enrolments, including 2014B, with no separate validation partition in its training script. The holdout has 5,456 negatives and 3,755 positives across 8,862 unique students. Of those student IDs, 1,257 also appear in the serving training data, 764 in the comparison training data, and 551 in the validation data. The evaluation is a chronological enrolment holdout with repeated students across presentations.

Sources include [the feature manifest](../data/processed/feature_manifest.json), [the data-quality report](../reports/data_quality_report.md), `src/preprocess.py`, and `src/build_lstm_sequences.py`.

## Model artifacts and saved results

| Artifact | Role and serving behavior |
|---|---|
| `models/risk_classifier.joblib` | Serving XGBoost pipeline. Median imputation for 57 numeric inputs and most-frequent imputation plus one-hot encoding for 6 categorical inputs produce 92 transformed columns. The binary logistic booster has 300 trees, with maximum depth 4. The API rounds the percentage to one decimal before tiering. Boundaries are below 25% Low, 25% to below 45% Moderate, 45% to below 70% Elevated, and 70% or above Critical. |
| `models/xgboost_comparison_model.joblib` | Offline comparison pipeline with the same 63 input columns and 92 transformed columns. Early stopping on 2014B used 20 rounds of patience. The artifact stores 154 trees and predicts through the best iteration, index 133, for 134 boosting rounds. It supplies both offline XGBoost test rows. |
| `models/lstm_risk_classifier.pt` | Serving and offline Weekly LSTM checkpoint from epoch 16. Four steps by 13 inputs, 32 hidden units, dropout 0.2, linear logit followed by sigmoid. Serving uses the unrounded score and classifies at **0.50**. The validation-selected **0.45** cutoff applies to the final offline report. |

The SHA-256 digests of the artifacts used for local reproduction, in table order, are `583db4c2cc44e4a0c019bf2bfc2f4aa723e2dfe4da73a56559c6ad49ab45448d`, `617b5e8d48a188806249188c74d4cdc688c84ed9b72a272261c12c6a4ccdbfee`, and `467ed3a04943c55092880c5082b4d28cb75c1e2d7f1d2fa3722f9cdb85ebd8bd`.

The table gives the exact saved aggregate metrics. Independent local inference on the existing artifacts reproduced every value and confusion cell in the seven rows and all 14 saved validation threshold-sweep rows. The tabular and sequential data matched on every enrolment key and target. Precision, recall, and F1 use the positive class `Fail` or `Withdrawn`. Test rows use the 2014J holdout. The offline final thresholds were selected from the 2014B sweep. Accuracy evaluates the stated cutoff, ROC AUC measures rank discrimination, and average precision summarizes the precision–recall curve.

| Artifact and split | Threshold | Accuracy | Balanced accuracy | Precision | Recall | F1 | ROC AUC | Average precision |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Serving XGBoost, test | 0.50 | 0.6947128433394854 | 0.679118409081147 | 0.6338347998864604 | 0.5946737683089215 | 0.6136301181643309 | 0.7536954393164929 | 0.6989423932678974 |
| Comparison XGBoost, validation | 0.50 | 0.7119373175603011 | 0.7104743346352571 | 0.7194912341010656 | 0.6640228426395939 | 0.6906451080679756 | 0.7826597559611026 | 0.788625354884662 |
| Comparison XGBoost, test | 0.50 | 0.6968841602431874 | 0.6812003350371547 | 0.6369843527738265 | 0.596271637816245 | 0.6159559834938102 | 0.7570671655778609 | 0.7069015279357826 |
| Weekly LSTM, validation | 0.50 | 0.6655400215086803 | 0.6677120049173709 | 0.6328699918233851 | 0.7366751269035533 | 0.6808385867174901 | 0.7306899723889321 | 0.7146584850764026 |
| Weekly LSTM, test | 0.50 | 0.6532406904787754 | 0.6573123909079195 | 0.561770535124422 | 0.6793608521970705 | 0.6149951783992286 | 0.6987689190561168 | 0.5841656512017014 |
| Comparison XGBoost, final test | 0.40 | 0.67354250352839 | 0.6819634426824839 | 0.5793044953350297 | 0.7275632490013315 | 0.6450242002124896 | 0.7570671655778609 | 0.7069015279357826 |
| Weekly LSTM, final test | 0.45 | 0.6381500379980458 | 0.6540392135998532 | 0.5410825545171339 | 0.7400798934753662 | 0.6251265324485434 | 0.6987689190561168 | 0.5841656512017014 |

In the table's row order, the independently reproduced confusion counts `(TN, FP, FN, TP)` are `(4166, 1290, 1522, 2233)`, `(2541, 816, 1059, 2093)`, `(4180, 1276, 1516, 2239)`, `(2010, 1347, 830, 2322)`, `(3466, 1990, 1204, 2551)`, `(3472, 1984, 1023, 2732)`, and `(3099, 2357, 976, 2779)`. [Serving XGBoost](../reports/risk_model_metrics.json) · [Comparison XGBoost](../reports/xgboost_comparison_metrics.json) · [Weekly LSTM](../reports/lstm_model_metrics.json) · [Validation sweep](../reports/model_threshold_analysis.csv) · [Final held-out results](../reports/final_test_evaluation.json).

The baseline using the training majority class predicts Pass/Distinction for every 2014J enrolment. It has 5,456 correct out of 9,211, or **59.2335% accuracy** and **50% balanced accuracy**. The **12,143/27,522** retained Fail/Withdrawn outcomes measure historical prevalence only. The Phase 1 audit independently reproduced the seven rows above using the saved artifacts and confirmed that the chronological holdout is not student-disjoint. [Research refinement register](RESEARCH_REFINEMENT_REGISTER.md)

Pipeline Audit displays the five test rows separately from the two validation rows. Figures and supplemental architecture and split metadata are reproducible from existing local artifacts without fitting. The examined 2014J holdout describes the existing evaluation and cannot serve as a fresh independent test for future tuning. [Research views methodology](../reports/research_views_methodology.md)

The two trained scores are displayed as percentages with their own criteria. Independent probability calibration, subgroup validity, and external validation on VTU students remain unestablished. The historical outcome and day-28 heuristic cues are identified separately.

### Simulator scoring and interpretation

The seven hypothetical inputs adjust a fixed illustrative log-odds intercept of −0.237. The logistic transform maps the sum to a score out of 100, rounded to one decimal. Rule bands use boundaries 25, 45, and 70. These values do not establish calibration, intervention effects or prediction sufficiency for either trained model. The legacy `studied_credits` input remains accepted and inert. The API retains `risk_probability` for compatibility, identifies the method as `illustrative_rule_based`, and returns the intercept, total, and per-input contributions.

| Input | Adjustment applied by the backend |
|---|---|
| VLE clicks | +1.35 below 80, +0.65 from 80 through 249, −0.25 from 250 through 600, −0.95 above 600 |
| VLE-active days | +0.85 below 5, −0.70 above 14, zero otherwise. The simulator's 0–28 range is a simplified scenario control. |
| Days since last record | +1.10 above 14, −0.50 at or below 2, zero otherwise |
| Share of due work submitted | +1.40 below 50%, −0.80 at 100%, zero otherwise |
| Mean recorded score | +1.20 below 40, +0.50 from 40 to below 55, −0.90 at or above 75, zero otherwise |
| Share of non-banked qualifying submissions late | +0.75 multiplied by the share on a 0–1 scale |
| Prior attempts | +0.45 per attempt |

Unavailable recency and assessment inputs are skipped. A recorded zero still goes through its rule. Invalid ranges or combinations return HTTP 422, including clicks below the stated active-day count and a supplied grade or late share without a qualifying submission. Recommendations are static support suggestions, with an explicit route into the independent CN diagnostic and guided-learning workflow.

## Knowledge tracing and coaching

`src/knowledge_tracing.py` uses initial mastery **0.20**, learning **0.15**, guess **0.20**, and slip **0.10**. It computes the Bayesian posterior from the answer and then applies learning. `src/cn_knowledge_tracing.py` keeps independent, four-decimal concept scores. `src/cn_diagnostic_service.py` uses two minimum attempts and mastery of **0.70** for each prerequisite to be considered ready. Feedback includes the correct option and explanation after submission.

Each session fixed at creation serves and grades questions from its authorized module. An omitted or null `module` starts an all-module API session over the installed bank. Both reports use the same session snapshot. Out-of-scope, unknown, invalid-option, and repeat submissions return HTTP 400 without an extra attempt or mastery change. An integer module with no questions returns HTTP 400. Invalid JSON field types return HTTP 422. Session state is process-local and resets on restart. Attempts are independent across sessions.

Prerequisite reports distinguish no prerequisites, ready, insufficient evidence, and needs attention. An estimate can count toward readiness after at least two distinct attempted items and meets the demonstration threshold at 70%. With fewer attempts, the recommendation identifies where to gather evidence or explains that the bank has too few items. Cross-module readiness uses evidence from the same all-module session. A single-module report names the prerequisite's module and identifies evidence outside the current scope. The UI labels zero-attempt concepts as not assessed and hides prerequisite percentages when evidence is insufficient.

### Local diagnostic coverage

The coverage design follows the BCS502 entry on one-based PDF pages 4–5. The chapter and section numbers below are the syllabus assignments for Forouzan's *Data Communications and Networking*, 5th edition. [Official VTU syllabus](https://vtu.ac.in/pdf/2022_3to8/3cseaimlsyll.pdf#page=4).

| Module | Concepts and evidence targeted in the bank | Assigned Forouzan sections |
|---|---|---|
| 1 | Communication and network types, layering, TCP/IP, OSI, guided and wireless media, introductory packet switching and its service types. | 1.1–1.3, 2.1–2.3, 7.1–7.3, 8.3 |
| 2 | Block coding and detection, CRC, checksum, framing, flow and error control, link services, HDLC and PPP, random and controlled medium access. | 10.1–10.4, 11.1–11.4, 12.1–12.2 |
| 3 | Network-layer delivery and forwarding, datagram and virtual-circuit operation, IPv4 addressing and prefix selection, IPv4/IPv6 datagrams, distance-vector/link-state/path-vector algorithms, RIP/OSPF/BGP and MOSPF. | 18.1, 18.2, 18.4, 22.2, 20.1–20.3, 21.3.2 |
| 4 | Process-to-process service and ports, UDP service and format, TCP establishment and close, TCP sequence/acknowledgment, recovery, flow control, and congestion control. | 23.1–23.2, 24.1–24.3.4, 24.3.6–24.3.9 |
| 5 | Client/server sockets and service patterns, HTTP, FTP, email transfer/access, DNS, TELNET remote-terminal behaviour, and SSH confidentiality and authentication. | 25.1–25.2, 26.1–26.6 |

Module 1 treats packet switching as a communication method and compares packet service types. Module 3 follows packets through network-layer forwarding tables, connection state, and queueing. This distinction keeps both syllabus appearances and avoids treating introductory questions as evidence for router behaviour.

The two ignored local inputs are `data/processed/cn_diagnostic_questions.json` and `data/processed/cn_concept_catalog.json`. All **115 questions and 34 concepts** have `verified_by_faculty: false`. Counts use the module on each question's mapped concept. The obsolete top-level module marker was removed. The module picker enables modules with installed questions and displays the actual item count. The browser and API support local Modules 1–5.

| CN module | Concepts | Questions | Questions per concept |
|---|---:|---:|---|
| 1 | 7 | 22 | Data Communication 3, Computer Networks and Network Types 3, Protocol Layering 3, TCP/IP Protocol Suite 3, OSI Reference Model 3, Transmission Media 4, Packet Switching Fundamentals 3 |
| 2 | 8 | 37 | Error Detection and Block Coding 10, Cyclic Codes and CRC 8, Checksum 3, Data-Link Framing 3, Flow and Error Control 2, Data-Link Control Services 2, HDLC and PPP 3, Medium Access Control 6 |
| 3 | 7 | 21 | Packet Switching and Forwarding 3, Network Layer Addressing and Routing 3, IPv4 Addressing and Prefix Matching 3, IPv4 and IPv6 Datagrams 4, Routing Algorithms 3, Unicast Routing Protocols 3, Multicast Routing and MOSPF 2 |
| 4 | 5 | 15 | Transport-Layer Delivery 3, UDP Service and Datagram Format 3, TCP Connection Lifecycle 3, TCP Reliability and Flow Control 3, TCP Congestion Control 3 |
| 5 | 7 | 20 | Client-Server Programming 3, Web and HTTP 3, File Transfer Protocol 3, Electronic Mail 3, Domain Name System 3, TELNET and Remote Terminals 2, Secure Shell 3 |

The expansion retains all original IDs and adds 62 questions and 17 concepts. `CN_Q007` and `CN_Q020` now count toward introductory packet switching in Module 1. `CN_Q021` still measures datagram behaviour in Module 3. `CN_Q016` now distinguishes forwarding from route calculation and `CN_Q017` distinguishes transport service from protocol-specific reliability. These corrections follow the local Forouzan PDF's forwarding discussion on pages 553 and 556 and its transport and UDP discussions on pages 732 and 776. New and changed items carry references to the one-based PDF pages inspected through the local textbook extract and the VTU syllabus pages for scope. [Official syllabus](https://vtu.ac.in/pdf/2022_3to8/3cseaimlsyll.pdf#page=4).

The prerequisite graph has 27 edges. Its four cross-module dependencies are Module 3 Packet Switching and Forwarding on Module 1 switching fundamentals, Module 3 network-layer services and Module 4 transport services on Module 1 TCP/IP, and Module 5 client/server programming on Module 4 transport services. The bank samples BCS502 theory topics and leaves practical lab assessment and proficiency validation open. Faculty review of item accuracy, difficulty, distractors, prerequisite choices, and prospective piloting remains pending. Source permissions and a private provisioning route are required before deployment. [VTU BCS502 syllabus and practical outcomes](https://vtu.ac.in/pdf/2022_3to8/3cseaimlsyll.pdf#page=5).

### Session-guided coaching

The mastery endpoint adds `coaching_recommendations` from the same session snapshot as the mastery and prerequisite reports. The report is available through **View progress** and at completion. It shows up to five next steps with one entry per concept. The order is assessed prerequisites below 70%, prerequisites needing assessment, assessed concepts below 70%, concepts needing assessment, and up to one reinforcement step for a concept that meets the threshold and whose prerequisites are ready or absent. The threshold is used only after at least two distinct attempts. Missing cross-module evidence is shown as assessment guidance for the named module, with the existing all-module requirement for combined evidence.

**Study with Textbook AI** switches to the Computer Networks composer, prepares a concept or prerequisite prompt, and focuses the text for review. Study prompts ask for reasoning, an example, and a self-check. Reinforcement prompts ask the learner to try a new situation. The existing **Ask Textbook AI** action submits the edited question. The prepared text contains academic concept names and teaching instructions. Session IDs, enrolment data, risk scores, and diagnostic mastery values stay out of the prompt and the request. Starting a new diagnostic clears its predecessor's recommendations and dismisses an unedited study draft. A previous direct question can also be restored by cancelling the study draft.

Coaching is deterministic and tied to the current in-memory diagnostic. Textbook AI answers remain standalone. Faculty validation, assessment calibration, and persistent adaptive tutoring remain open. The drawer and simulator continue to use their own rule-based prompts and actions. OULAD has assessment-level records, and item-level concept mappings for OULAD are unverified.

### Personalized Study Plan

The mastery report contains a date input initialized to the learner's local day and a 15, 30, 45, or 60 minute budget, defaulting to 30. The API accepts `study_date` in `YYYY-MM-DD` format and optional `available_minutes`. It returns the session ID, evidence revision, date, available, allocated, and unallocated minutes, ordered activities, and deferred activities with reasons. The evidence revision is the accepted-answer count for the snapshot. Each plan is deterministic for the same session snapshot and preferences.

The schedule reuses coaching priority and thresholds. Assessed prerequisites below 70% precede prerequisites needing evidence, assessed concepts needing study, concepts needing evidence, and reinforcement for eligible concepts. At least two attempts are required to interpret a mastery estimate. Fixed blocks are 15 minutes for study and 10 for assessment or reinforcement. The planner takes each eligible activity in ranked order if it fits and schedules at most one activity per concept. Dependent work waits when a prerequisite has insufficient evidence or remains below the criterion. The planner checks prerequisite chains and can point to another module for the earliest relevant assessment. Activities with too few diagnostic items are deferred. The remaining budget is reported as unallocated time.

Assessment in another session does not transfer evidence. Planning and opening a study activity leave all mastery and attempts unchanged. Study and reinforcement activities can open editable Computer Networks prompts in Textbook AI. Explicit submission is required to fetch Textbook AI content. Future evidence, preference changes, and session or module changes invalidate the displayed plan. Plans are calculated on request, and mastery and plans are session-scoped. Review history, scheduling across days, and interactive multi-turn coaching remain open.

### Textbook-grounded concept practice

**Practice this concept** opens an inline question panel from study and reinforcement steps in the study plan or coaching report. It preserves the plan and any Textbook AI draft. **Generate question** explicitly requests one multiple-choice item through `POST /api/cn-knowledge-tracing/sessions/{session_id}/practice`. The server resolves the concept name and scope from the session catalog and checks its module. Learner identifiers, mastery, risk scores, and curated diagnostic items stay out of provider messages.

The practice service reuses hybrid CN retrieval and the Groq-primary, OpenRouter-backup order. It restricts candidates to the indexed CN textbook's Parts I–VI (PDF pages 40–1089), with a matching topic phrase or acronym. Known terminology differences use book section ranges verified from the local PDF. The existing ranker selects up to five eligible passages without a semantic score cutoff. No eligible results produce an evidence gap before generation. Practice transport has a 12-second asynchronous deadline per provider. The Groq practice client has retries disabled, and the backup response body is capped at 64 KiB. The deadline excludes retrieval and is not a total endpoint SLA. The ordinary Textbook AI path keeps its existing transports and citation behavior. A valid evidence-gap response, total outage, and exhausted validation have distinct outcomes. Retrieved passages alone cannot become a generated question.

Practice validation requires strict JSON, four distinct options, one answer label, and one supplied passage ID, filename, and one-based PDF page. It rejects explicit answer cues in the stem or options, selected instruction markers, and deceptive invisible formatting. Matching instruction markers are also excluded from candidate passages. The supporting quotation must match the named passage after whitespace normalization and carry a topic anchor. The learner receives the passage identity after answering. Valid provenance can still accompany a false key, ambiguous options, or an unsupported explanation. Faculty review must judge those properties. Topic matching can miss valid paraphrases or provide evidence for only part of a catalog concept.

Each in-memory CN session holds at most one unanswered item. A successful replacement supersedes it, and a failed generation leaves it available. The answer key, explanation, and objective are withheld until `POST /api/cn-knowledge-tracing/sessions/{session_id}/practice/{item_id}/answer`. A successful check consumes the item. A busy 409 allows retry with the same selection, and stale or already-checked responses require a new item. Closing the panel or changing diagnostic context discards late client responses. Work accepted by the server can continue until its deadline. Restarting clears all existing sessions and practice state. Generated items are labeled AI-generated, pending faculty verification. Practice leaves the curated bank, mastery, diagnostic attempts, prerequisite evidence, and predictions intact.

For an authorized live acceptance run, first establish permission for the specific passages and providers. Use a private run of eight prompts and at most 16 provider attempts, including fallback. Cover one source-supported example per CN module, two evidence-gap scenarios, and one controlled primary timeout. Record model, routing outcome, duration, status, and passage IDs. Have a reviewer verify the stem, one defensible answer, explanation and quotation, distractors, objective, and syllabus fit against the source. Require appropriate abstention on both gap cases and a valid backed-up item on the timeout case. Reject any unsupported or answer-revealing item. Keep review records private and exclude learner data. Live provider quality remains unverified.

### Interactive Socratic coaching

**Learn with hints** opens guided learning from the study plan or coaching report. An explicit generation request uses the same grounded question pipeline and adds `mode: guided`. The existing practice state holds the initial prediction, optional initial reasoning, hint count, and revision. `POST /api/cn-knowledge-tracing/sessions/{session_id}/practice/{item_id}/guide` accepts `predict`, `hint`, or `reveal` with the latest revision. The learner saves an initial choice, can request up to two hints and revise the choice, then explicitly reveals feedback. The ordinary answer endpoint rejects guided items.

Hints are labeled general reasoning prompts. The first asks the learner to identify the question's relevant condition or principle. The next asks them to compare their choice with an alternative in a small example. These prompts use no answer key and assert no textbook facts. Question generation supplies the draft item and its validated provenance. The hint, prediction, revision, and reveal actions make no provider calls.

Optional reasoning is bounded to 600 characters, rendered as plain text, and compared with the final academic explanation for reflection. The application records initial versus final selections and hint use. It does not score or semantically interpret written explanations. Guided state lives in the existing one-item practice slot, uses the same session lock, and expires when the item is revealed, replaced, or the server restarts. Guiding and revealing leave BKT data and study plans intact. Faculty verification, semantic answer review, live providers, durable learning history, and adaptive conversational tutoring remain open.

### Risk-to-learning pathway

The cohort drawer is the faculty-facing OULAD demonstration view. It fetches the enrolment and both model results using the student, module, and presentation key. XGBoost and Weekly LSTM retain their own risk scores and criteria. The support note describes differences and missing results and suggests general check-ins or a review of coursework, activity, and access barriers. It does not use demographics or the historical outcome to choose an intervention. The existing rule-based faculty note and copy-only outreach draft remain available in the same section.

**Explore learning support** closes the drawer and opens the separate VTU Computer Networks learner workspace. The navigation carries no enrolment key, scores, demographics, or OULAD outcomes. It makes no API or provider request and can be used at every risk level. Existing learner state remains available through **Resume**. The module picker is for the next diagnostic, and replacing an existing session requires confirmation and a successful start response. Learner recommendations use the learner's diagnostic answers and prerequisite evidence. The learner can continue from the mastery report to a personalized study plan, grounded practice, or guided learning. These activities do not revise cohort scores or establish an intervention outcome.

## RAG and faculty feedback

- `src/extract_rag_pdfs.py` uses PyMuPDF and Tesseract for native extraction and OCR. `src/chunk_rag_documents.py` slices text within each PDF page into 1,000-character chunks with 150 characters of overlap. `src/embed_rag_chunks.py` produces normalized `all-MiniLM-L6-v2` embeddings. The verified local index has **5,287 chunks** with **384-dimensional** embeddings.
- `src/rag_gemini.py` combines semantic scores with BM25 using Reciprocal Rank Fusion and a circuit-switching query adjustment. Subject-filtered retrieval remains semantic when there are no BM25 tokens. An empty usable result gives a no-source response before provider calls. With context available, the chain is **Groq**, then **OpenRouter**, then **retrieved passages only**. Gemini belongs to earlier experiments. Live provider behavior is unverified by the grounding tests.
- The prompt requests GitHub-Flavored Markdown and citations in the form `[Source: filename, PDF page: number]`. The API matches explicit citation markers to the passages actually supplied as context. It flags missing or unmatched markers and preserves the original answer. `citation_validation` describes metadata matching, and `grounding_status` can report an empty usable result or a provider-declared evidence gap. Claim support, unsupported claims with matching page metadata, and unstated evidence gaps require separate review. The frontend keeps retrieved page cards distinct from citation notices, parses Markdown with Marked, sanitizes with DOMPurify, and uses plain text if either library is unavailable. The backend retains its seven mojibake repairs.
- The index contains broad CN and TOC textbooks, an IR introduction excerpt, and VTU scheme and syllabus PDFs. TOC uses the second edition listed for BCS503 and supports a module-level source audit for diagnostic development. The 38-page 1999 IR excerpt supports introductory topics. BAI515B specifies the 2011 second edition, and advanced-topic coverage requires approved chapter-level sources. Scheme and syllabus excerpts establish official academic scope. The [offline retrieval report](../reports/rag_retrieval_evaluation.md) provides counts, source checks, and top-five results. It measured a judged evidence page at top five for 12 of 13 answerable cases. The circuit-versus-packet comparison and incomplete comparison evidence remain limitations.
- Faculty reported that the dark-purple theme and generated answers were difficult to read. The local redesign gives Textbook AI a light reading workspace with high-contrast typography and preserves the shared navigation. A mobile Sections control exposes all eight sections. Browser evidence and remaining acceptance work are recorded in [project status](PROJECT_STATUS.md).

The final offline retrieval review keeps the original judgments and adds a separate 10-query extension. Explicit CN comparisons of two recognized topics retrieve from each topic's section of the indexed edition. Scheme-only requests stay within scheme files in the selected subject. The system reports a gap when a recognized comparison lacks even a named side in the retrieved passages. This guard and citation metadata checks do not establish substantive support. The ordinary text-generation and practice-validation paths keep their evidence and citation boundaries. [Before-and-after results and remaining retrieval gaps](../reports/rag_retrieval_evaluation.md#final-offline-comparison)

### Phase 4 learner experience

Textbook AI reads `GET /api/rag/capabilities` for configuration and aggregate index metadata. The endpoint inspects the existing JSONL and embedding array dimensions without loading the encoder or calling a provider. Subject guidance includes the known bibliographic scope and the Information Retrieval edition mismatch. Configured generation, an available index, and a working provider are distinct conditions. Suggested and planned questions are editable drafts. A new subject or explicit **Stop waiting** aborts browser waiting and ignores late answers. Accepted server work can continue to its existing deadline. Sanitized Markdown and plain-text Unicode are supported. PDF indices, retrieved references, citation metadata, and independently checked claim support have separate meanings.

The browser keeps the current question, radio selection, answer feedback and practice DOM mounted while opening the separate read-only **Learning progress** view. The server session remains authoritative for BKT, prerequisites, plan and practice evidence. The module selector exposes a combined diagnostic when all five modules are available from the inventory. It does not merge separate sessions. Readiness uses the existing response count and configured threshold, with unassessed and insufficient evidence labelled separately. An optional retry token recovers the original feedback for the same question and choice after a lost response without adding an attempt. An expired session requires a deliberate restart.

Coaching can recommend assessment while prerequisite evidence is incomplete. Instruction and reinforcement recommendations wait for prerequisite readiness. The planner still prioritizes prerequisite work and reports blocked, insufficient-item and time-budget omissions. Study and practice return to the current learning context. Grounded or guided practice remains separate from assessed evidence. Its reasoning prompts are fixed, choice revision is learner-driven, and written reasoning is neither evaluated semantically nor transmitted to providers. These are temporary single-worker processes.

The 11 December 2026 owner walkthrough accepted Phase 4 for preservation with external generation disabled. It established the locally observed diagnostic and study-plan workflow, including a completed Module 1 session. Generated-answer quality, faculty verification, and institutional readiness require separate evidence. [Owner acceptance details](PROJECT_STATUS.md#owner-checkpoint-acceptance--11-december-2026)

### Phase 5 integrated acceptance

Diagnostic evidence collection can proceed before prerequisites are measured. The session's concept and unanswered-item inventory governs assessment eligibility. Coaching and plans share ranking priorities. They reserve dependent instruction and review until prerequisite evidence meets the configured criterion. Out-of-session assessments are guidance and do not consume this session's plan. A one-item concept can yield provisional evidence but is prioritized behind work that can establish readiness. Exhausted concepts with insufficient evidence can receive non-diagnostic review when prerequisites permit. Estimated durations are planning blocks. An activity does not have to fill all available time.

The browser opens an unused item for the selected concept from the current session, preserving the ordinary question and draft choice. On continuation it restores the ordered cursor and skips accepted items. The backend retains the authoritative scope, accepted question IDs, evidence revision and receipt replay rules. Targeted navigation changes exposure order and should be recorded separately in future empirical assessment protocols. A provisional estimate follows an actual response. The configured prior is never presented as observed mastery. Completion retains the evidence snapshot and opens learning activities. Reassessment of learning effects would require independent, academically verified items.

A Textbook AI study draft keeps its concept and purpose on screen during edits and suppresses unrelated general examples. The submitted provider payload retains standalone question text, subject, and the retrieval limit. Returning to learning retains the current session and plan. Source-supported extra examples are drawn from the existing offline benchmark judgments. They illustrate scope, while genuine answer quality remains pending.

The owner accepted Phase 5 on 13 December 2026 after verifying assessment-first allocation, targeted evidence collection and return to a preserved draft, provisional mastery, and regeneration with updated evidence. The owner walkthrough and the implementation team's broader verification are recorded separately. [Phase 5 acceptance evidence](PROJECT_STATUS.md#phase-5-owner-checkpoint-acceptance)

## Deployment, governance, and historical scope

The repository is `Intellectual912/EduPulse-AI` on GitHub. Render Free is the user-reported deployment platform. The application entry point is `server:app`. Direct `python server.py` honors `PORT`, binds to loopback, and disables access logging. An approved Render web service would use Uvicorn with an explicit `0.0.0.0` bind and the platform-assigned port. The repository has no checked-in Render blueprint, and the live revision and settings remain unverified. Runtime and clean-checkout checks used Windows Python 3.12.10 and the pinned dependencies. [Render web service port binding](https://render.com/docs/web-services#port-binding)

### Runtime access and diagnostic lifecycle

The frontend and API use the same origin. The individual enrolment list, drawer data, and both prediction routes require `EDUPULSE_ENABLE_ENROLMENTS=1`. Textbook AI and generation of ordinary or guided practice require `EDUPULSE_ENABLE_AI=1`. Both controls default to disabled. Passive practice interactions, such as checking an answer and requesting a prepared reasoning hint, make no new provider call. These deployment settings do not implement identity, authentication, or per-learner access control.

The process keeps up to 64 diagnostic sessions with a 30-minute idle timeout by default. Set positive integers in `EDUPULSE_CN_MAX_SESSIONS` and `EDUPULSE_CN_IDLE_TTL_SECONDS` to configure a controlled demo. Each API operation holds a lease until completion, including active generation. Idle expiry runs on session access or creation, and capacity is reserved before loading a new session. At capacity, the server rejects a new session and keeps current ones. Each session retains one current practice item. Unknown or expired sessions return HTTP 404. The browser shows an explicit restart message and does not silently reset progress. A page reload loses the in-page session handle, and a process restart loses all diagnostic state.

Usage and state limits are process-local. Run a single worker for a controlled demonstration. A shared budget permits two simultaneous answer/practice generation requests and 12 admitted starts per rolling minute. HTTP 429 signals that generation is busy. Both providers use an individual 12-second deadline on these API paths. That deadline excludes index loading and retrieval. API bodies are capped at 16 KiB and API responses are marked non-cacheable. The status endpoint reports configured access and file presence. It does not certify successful model inference, CN parsing, embedding initialization, or provider operation.

For a supervised prototype, in-memory state avoids storing learner answers or free-text reasoning after the session. Durable progress would enable resumption and longitudinal review. Before adding it, define authorized identities and roles, learner consent, necessary fields, retention/deletion and access policies, audit logging, and backup and recovery. Keep such records independent of OULAD IDs and real risk assessment pending institutional approval.

The tracked deployment bundle includes student-level OULAD features, LSTM metadata, and textbook excerpts. Runtime access flags do not change what a Git checkout contains. Public release also requires an approved data and content inventory, access controls for restricted views, and permission to transmit relevant passages to external providers. Preserve OULAD attribution and reassess score availability, fairness, and generalization before real interventions. [Release audit and inventory](PROJECT_STATUS.md#release-audit)

The [demonstration runbook](DEMO_PROFILE.md) defines the proposed local development, supervised faculty demo, and restricted public preview configurations. It records the tested one-worker startup with generation disabled and distinguishes the mocked practice rehearsal from genuine provider use.

## Recovered faculty requirements and milestones

These requirements come from the October and November discussion summary supplied for this checkpoint and the repository record. Earlier conversations may contain additional decisions. [Current completion and release checklist](PROJECT_STATUS.md#remaining-work-checklist).

1. Sequential early-warning risk classification.
2. Concept-level Knowledge Tracing that identifies prerequisite gaps.
3. Syllabus-grounded Socratic coaching, customized micro-learning schedules, and diagnostic practice questions.
4. Interactive student and faculty dashboards, a GitHub repository, and a public deployment.

| Original 2026 milestone | Scope |
|---|---|
| 20 October | Dataset and features |
| 10 November | Risk classifier |
| 1 December | Personalized guidance |
| 18 December | Dashboards, repository, and deployment. This is also the faculty demonstration target. |

### Planned extensions

- Theory of Computation diagnostics are a planned extension. The indexed BCS503 textbook provides a starting point for a module-level audit.
- Information Retrieval diagnostics are a planned extension contingent on adequate, permitted academic sources. The indexed introduction is insufficient for the full BAI515B scope.
- Textbook figure and diagram retrieval was explicitly deferred until after the presentation. Proceed only if the feasibility review demonstrates reliable retrieval and attribution from permitted sources.
- Mathematical notation rendering improvements are a planned extension.
