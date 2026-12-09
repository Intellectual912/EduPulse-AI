# EduPulse AI supervised demonstration

This runbook describes proposed operating profiles. Local technical acceptance is complete within the tested scope. Project-owner and faculty approval of the audience, assets, and live AI use remain pending.

## Operating profiles

| Profile | Audience and capabilities | Configuration and private resources | Expected limitations |
|---|---|---|---|
| Local development | Project maintainers on their own computer. Start with aggregate dashboards, model evaluation and simulations. Exercise individual records, CN and AI features only as needed for development. | Bind to loopback. Leave `EDUPULSE_ENABLE_ENROLMENTS` and `EDUPULSE_ENABLE_AI` unset or set them to `0`. Use the ignored CN concept catalog and question bank only for diagnostic work. Use mocked provider transports for automated tests. | Individual and AI requests return HTTP 503 while disabled. CN inventory and session creation return HTTP 503 if the banks are unavailable. The standard session limits apply and app reloads can lose the browser's session handle. |
| Supervised faculty demo | A presenter operates the app from a trusted machine for an approved faculty audience. Uses aggregate analytics and agreed OULAD reference examples, followed by an independent CN learner exercise and study plan. | Bind to `127.0.0.1` with one worker and no request log. Opt in to individual demonstration records with `EDUPULSE_ENABLE_ENROLMENTS=1`. Point `EDUPULSE_CN_RESOURCES_DIR` at the private bank and catalog. Start with `EDUPULSE_ENABLE_AI=0`. | A mock exercise must be labeled as such. For the standard offline startup, demonstrate the diagnostic and study plan live and explain why AI actions are unavailable. Session progress is temporary. Keep the page open, and leave enough time to restart the exercise if necessary. |
| Restricted public preview | A proposed public audience sees only approved aggregate dashboards, evaluation and simulation outputs. | Keep both opt-ins at `0`. Leave the CN banks outside the deployed package and omit provider credentials. Review the actual published package, static resources, aggregate access and source permissions before deployment. | Individual records, predictions, CN assessment and generated answers are unavailable. There is no diagnostic state to persist in this profile. A hosted build and configuration review are required before exposure. |

The environment flags control whole-instance capabilities. They do not authenticate users. Same-origin behavior and opaque session IDs leave authorization unresolved. Keep restricted features off on shared or publicly reachable instances until the access policy is implemented.

Session state and generation limits are process-local. A single worker maintains one session store with up to 64 sessions by default and 30 minutes of idle time. Active requests keep their sessions leased. The app retains one current practice item per session, rejects new sessions at capacity, and requires the learner to explicitly restart an expired session. A process restart loses all in-memory progress. Multiple workers would each have an independent capacity and rate budget, and a request routed to a different worker could receive an unknown-session response. Durable assessment persistence is deferred for this prototype, subject to project-owner and faculty acceptance.

## Start the supervised profile on Windows

From the repository root, use the verified Windows Store Python 3.12.10 x64 interpreter and the existing installed requirements. Provision the approved CN files in an access-restricted local directory. The tested command uses the repository's existing ignored `data\processed` directory. Change the path for an approved alternative directory containing `cn_concept_catalog.json` and `cn_diagnostic_questions.json`.

```powershell
$eduPulsePython = 'C:\Program Files\WindowsApps\PythonSoftwareFoundation.Python.3.12_3.12.2800.0_x64__qbz5n2kfra8p0\python3.12.exe'
$env:EDUPULSE_ENABLE_ENROLMENTS = '1'
$env:EDUPULSE_ENABLE_AI = '0'
$env:EDUPULSE_CN_RESOURCES_DIR = (Resolve-Path -LiteralPath 'data\processed').Path
$env:EDUPULSE_CN_MAX_SESSIONS = '64'
$env:EDUPULSE_CN_IDLE_TTL_SECONDS = '1800'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
& $eduPulsePython -B -m uvicorn server:app --host 127.0.0.1 --port 8080 --workers 1 --no-access-log
```

Open `http://127.0.0.1:8080/`. Use a different unused loopback port if 8080 is occupied. Check `/api/health` for 27,522 dataset rows, 63 features, both CN file flags, enrolment access enabled, and generation disabled. Check `/api/cn-knowledge-tracing/modules` for five modules and 115 questions in total. File presence alone does not establish resource readiness. Stop the server you started with Ctrl+C, then close the terminal so the temporary process environment is discarded.

For a **mocked rehearsal**, use test-only stubs for both Groq and OpenRouter, and label their output before showing it. The browser acceptance run used a temporary mock Uvicorn harness and the existing offline embedding cache. The committed tests in `tests/test_cn_practice.py`, `tests/test_cn_diagnostic_sessions.py`, and `tests/test_rag_reliability.py` reproduce the mocked backend behaviors. The production launch command above uses no mock transport.

**Genuine generation** requires separate authorization, permission to transmit the retrieved source material, the existing embedding model cache, and approved Groq and OpenRouter credentials provisioned outside Git. Use `EDUPULSE_ENABLE_AI=1` only for an approved, controlled run. No live requests were made for this checkpoint. Provider availability, semantic correctness and citation support require their own acceptance review. Keep credentials out of command lines, examples and screenshots.

## Walkthrough for the presenter

1. Open **Overview**, review historical cohort data, then locate an approved reference enrolment. Compare the two day-28 estimates using their separate criteria. Open **Pipeline Audit** and show the held-out evaluation. Explain that the models use OULAD and that CN mastery belongs to a separate learner session.
2. From the drawer, open **Explore learning support**. Start a CN diagnostic, answer questions, open the mastery and prerequisite reports, and generate a personalized plan. In a clearly labeled mock rehearsal, generate a practice question, make a guided prediction, use hints, revise, reveal the answer, and return to the preserved plan.
3. Rehearse the expected failure states. Missing banks leave the start control disabled with a resource message. A disabled AI feature reports that status. Provider failure offers an explicit retry. An invalid or expired session requires an explicit restart. Capacity exhaustion retains displayed progress. A missing model leaves the available model and learning support accessible. Cancel the replacement prompt to keep the current session.

Use an administrator's deployment dashboard to review the existing public Render service before approving any public demonstration. This work did not inspect its revision or individual records. Treat that service as lacking this security checkpoint until its deployed revision is verified. Review GitHub's tracked baseline assets, provider-transmission permissions, hosted Linux performance, and Render configuration before using a public URL. [Authoritative release checklist and verification](PROJECT_STATUS.md)
