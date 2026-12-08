# EduPulse AI: Early-Warning Performance Risk Classifier & Socratic Coaching Platform

## Objectives and architecture

EduPulse AI identifies enrolments that may benefit from early intervention. Its academic objectives are tabular XGBoost risk classification, weekly LSTM sequence classification, concept diagnostics using Bayesian Knowledge Tracing (BKT), textbook-grounded assistance aligned with VTU resources, and coaching and learning recommendations. Keep the two model scores separate and label historical `Fail` or `Withdrawn` outcomes explicitly. Both models were built from OULAD and await validation with VTU students.

`server.py` exposes `server:app` and serves the same-origin vanilla frontend in `web/index.html`, `web/app.js`, and `web/style.css`. It loads the processed feature table and manifest on startup. Saved prediction artifacts load on first use. Diagnostic sessions are in memory. `src/` houses preprocessing, training, evaluation, and RAG ingestion scripts as well as runtime services. `reports/` and `notebooks/data_exploration.ipynb` hold offline evidence. The browser uses Chart.js, Marked, DOMPurify, and Google Fonts through CDNs.

| Frontend section | Service and purpose |
|---|---|
| Overview | `GET /api/overview` for saved historical cohort and outcome statistics. |
| Student Cohort and detail drawer | `GET /api/students` for search, filters, and pagination. `GET /api/student/{id_student}` for the selected enrolment, rule-based risk factors, coaching prompt, and proposed intervention. `GET /api/model-predict/{id_student}` and `GET /api/lstm-predict/{id_student}` display separate model predictions. All three drawer requests use `module` and `presentation` to specify the full enrolment key. |
| Risk Simulator | `POST /api/simulate` returns an illustrative score and rule-based coaching advice from slider inputs. |
| Cutoff Window and Feature Catalog | `GET /api/cutoff-diagnostics` and `GET /api/features` show observation-window diagnostics and feature metadata. |
| Pipeline Audit | Static descriptions and EDA figures served under `/figures`. |
| Textbook AI | `POST /api/rag/ask` receives a standalone question for the selected subject, including edited study prompts explicitly submitted by the learner. |
| Knowledge Tracing | `GET /api/cn-knowledge-tracing/modules` reports available modules and their bank counts. `POST /api/cn-knowledge-tracing/sessions`, `POST /api/cn-knowledge-tracing/answer`, and `GET /api/cn-knowledge-tracing/sessions/{session_id}/mastery` power the CN diagnostic UI. The mastery response includes session-scoped coaching recommendations. `POST /api/knowledge-tracing/demo` is a standalone BKT API. |

`GET /api/health` reports dataset rows, feature count, and cutoff, along with file presence for the CN and cutoff inputs and whether the cutoff table loaded. It is an availability indicator for those resources. Inference, valid diagnostic content, and RAG operation require separate checks.

Detail and prediction requests with partial identities remain compatible when the supplied fields match one enrolment. Multiple matches return HTTP 409 and missing enrolments return HTTP 404. Both prediction responses also identify the resolved `code_module`.

## OULAD and experimental design

- The Open University Learning Analytics Dataset has seven raw tables spanning 32,593 enrolments and 22 module-presentations. The retained cohort is **27,522 enrolments** after excluding 5,055 withdrawals on or before the cutoff and 16 registrations after it. The table has **70 columns and 63 predictors**. Its grain is `(id_student, code_module, code_presentation, cutoff_day)`.
- Day 28 balances assessment coverage with time for intervention. The cutoff report records due assessments in **16/22 presentations** and **62.8% graded coverage across the original cohort**. The retained cohort has 20,067 enrolments with at least one recorded grade, or **72.91%**. These denominators answer different questions. Recorded scores are assumed available by the cutoff based on submission timing because OULAD lacks grade-release timestamps.
- Tabular features include enrolment attributes, registration timing, assessment progress/scores, and VLE engagement. Pre-course activity and day 28 are eligible. Assessment inputs require both due date and submission by the cutoff. Weekly LSTM sequences cover days 0–27 in four steps. Inputs include VLE clicks, TMA/CMA/Exam submissions, late submissions, mean scores, and three missing-score flags. Banked assessment events are excluded from the sequence builder.
- The target is eventual `Fail` or `Withdrawn` versus `Pass` or `Distinction`. The retained cohort has 12,143 positives. The comparison XGBoost and LSTM use 2013B/2013J (11,802) for training, 2014B (6,509) for validation, and 2014J (9,211) for held-out testing. Serving XGBoost instead trains on all 18,311 pre-2014J rows, including 2014B. Some student IDs recur across presentations. A temporal holdout does not establish performance for a completely new student population.

Sources include [the feature manifest](../data/processed/feature_manifest.json), [the data-quality report](../reports/data_quality_report.md), `src/preprocess.py`, and `src/build_lstm_sequences.py`.

## Model artifacts and saved results

| Artifact | Role and serving behavior |
|---|---|
| `models/risk_classifier.joblib` | Serving XGBoost pipeline. Median and most-frequent imputation, one-hot encoding, and a 300-tree binary logistic model with maximum depth 4. The API reports a percentage and uses tier boundaries of 25%, 45%, and 70%. |
| `models/xgboost_comparison_model.joblib` | Offline comparison pipeline with early stopping on 2014B. The saved report records 134 boosting rounds. This artifact supplies the XGBoost row of the final held-out evaluation. |
| `models/lstm_risk_classifier.pt` | Serving and offline Weekly LSTM checkpoint. Four steps by 13 inputs, 32 hidden units, dropout 0.2, linear logit followed by sigmoid. Training statistics and score masks are applied before inference. Serving classifies at **0.50**. |

The table gives the exact saved aggregate metrics. Precision, recall, and F1 use the positive class `Fail` or `Withdrawn`. Test rows use the 2014J holdout. The final thresholds were selected from the 2014B threshold sweep.

| Artifact and split | Threshold | Accuracy | Balanced accuracy | Precision | Recall | F1 | ROC AUC | Average precision |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Serving XGBoost, test | 0.50 | 0.6947128433394854 | 0.679118409081147 | 0.6338347998864604 | 0.5946737683089215 | 0.6136301181643309 | 0.7536954393164929 | 0.6989423932678974 |
| Comparison XGBoost, validation | 0.50 | 0.7119373175603011 | 0.7104743346352571 | 0.7194912341010656 | 0.6640228426395939 | 0.6906451080679756 | 0.7826597559611026 | 0.788625354884662 |
| Comparison XGBoost, test | 0.50 | 0.6968841602431874 | 0.6812003350371547 | 0.6369843527738265 | 0.596271637816245 | 0.6159559834938102 | 0.7570671655778609 | 0.7069015279357826 |
| Weekly LSTM, validation | 0.50 | 0.6655400215086803 | 0.6677120049173709 | 0.6328699918233851 | 0.7366751269035533 | 0.6808385867174901 | 0.7306899723889321 | 0.7146584850764026 |
| Weekly LSTM, test | 0.50 | 0.6532406904787754 | 0.6573123909079195 | 0.561770535124422 | 0.6793608521970705 | 0.6149951783992286 | 0.6987689190561168 | 0.5841656512017014 |
| Comparison XGBoost, final test | 0.40 | 0.67354250352839 | 0.6819634426824839 | 0.5793044953350297 | 0.7275632490013315 | 0.6450242002124896 | 0.7570671655778609 | 0.7069015279357826 |
| Weekly LSTM, final test | 0.45 | 0.6381500379980458 | 0.6540392135998532 | 0.5410825545171339 | 0.7400798934753662 | 0.6251265324485434 | 0.6987689190561168 | 0.5841656512017014 |

[Serving XGBoost](../reports/risk_model_metrics.json), [comparison XGBoost](../reports/xgboost_comparison_metrics.json), [LSTM](../reports/lstm_model_metrics.json), [validation threshold sweep](../reports/model_threshold_analysis.csv), and [final held-out results](../reports/final_test_evaluation.json) include the underlying metrics and confusion matrices. The verified local 6516 / AAA / 2014J example produced **18.6% Low Risk** for serving XGBoost and **46.6% On Track** for LSTM. The repository has no saved VTU validation, subgroup performance audit, or calibration study.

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

## RAG and faculty feedback

- `src/extract_rag_pdfs.py` uses PyMuPDF and Tesseract for native extraction and OCR. `src/chunk_rag_documents.py` slices text within each PDF page into 1,000-character chunks with 150 characters of overlap. `src/embed_rag_chunks.py` produces normalized `all-MiniLM-L6-v2` embeddings. The verified local index has **5,287 chunks** with **384-dimensional** embeddings.
- `src/rag_gemini.py` combines semantic scores with BM25 using Reciprocal Rank Fusion and a circuit-switching query adjustment. Subject-filtered retrieval remains semantic when there are no BM25 tokens. An empty usable result gives a no-source response before provider calls. With context available, the chain is **Groq**, then **OpenRouter**, then **retrieved passages only**. Gemini belongs to earlier experiments. Live provider behavior is unverified by the grounding tests.
- The prompt requests GitHub-Flavored Markdown and citations in the form `[Source: filename, PDF page: number]`. The API matches explicit citation markers to the passages actually supplied as context. It flags missing or unmatched markers and preserves the original answer. `citation_validation` describes metadata matching, and `grounding_status` can report an empty usable result or a provider-declared evidence gap. Claim support, unsupported claims with matching page metadata, and unstated evidence gaps require separate review. The frontend keeps retrieved page cards distinct from citation notices, parses Markdown with Marked, sanitizes with DOMPurify, and uses plain text if either library is unavailable. The backend retains its seven mojibake repairs.
- The index contains broad CN and TOC textbooks, an IR introduction excerpt, and VTU scheme and syllabus PDFs. TOC uses the second edition listed for BCS503 and supports a module-level source audit for diagnostic development. The 38-page 1999 IR excerpt supports introductory topics. BAI515B specifies the 2011 second edition, and advanced-topic coverage requires approved chapter-level sources. Scheme and syllabus excerpts establish official academic scope. The [offline retrieval report](../reports/rag_retrieval_evaluation.md) provides counts, source checks, and top-five results. It measured a judged evidence page at top five for 12 of 13 answerable cases. The circuit-versus-packet comparison and incomplete comparison evidence remain limitations.
- Faculty reported that the dark-purple theme and generated answers were difficult to read. The local redesign gives Textbook AI a light reading workspace with high-contrast typography and preserves the shared navigation. A mobile Sections control exposes all eight sections. Browser evidence and remaining acceptance work are recorded in [project status](PROJECT_STATUS.md).

## Deployment, governance, and historical scope

The repository is `Intellectual912/EduPulse-AI` on GitHub. The user identifies Render Free as the current deployment platform. The source supports Uvicorn through `server:app`, and `python server.py` honors Render's `PORT`. The repository has no checked-in Render blueprint or verified build configuration. The local packaging checkpoint includes the aggregate cutoff CSV. The deployed revision and provisioning method for ignored CN assets remain unverified. The runtime dependency file records Python 3.12.10 as the development environment, while the Milestone 1 README records preprocessing under 3.13.16.

The tracked deployment bundle includes student-level OULAD features, LSTM metadata, and textbook excerpts. Review public data exposure, access controls, and redistribution permissions before a broader release. Use permitted textbook and syllabus sources and retain dataset attribution. Reassess score availability, fairness, and generalization before real interventions.

Historical requirements include CN Modules 3–5 and Theory of Computation and Information Retrieval diagnostics, subject to final scope confirmation. The faculty demonstration target is **18 December 2026**. This document records decisions supplied for this checkpoint and evidence available in the repository. Earlier conversation history and live deployment settings may contain additional decisions.
