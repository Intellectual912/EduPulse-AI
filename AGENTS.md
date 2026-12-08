# EduPulse AI repository guide

Read [project context](docs/PROJECT_CONTEXT.md) and [project status](docs/PROJECT_STATUS.md) before changing the project. Inspect the relevant implementation, tests, and saved reports before making claims or editing code. Update project status after significant work.

- `server.py` exposes `server:app` through FastAPI and serves `web/index.html`, `web/app.js`, and `web/style.css`. Preserve the FastAPI and vanilla JavaScript architecture, existing behavior, and API compatibility where possible.
- The stack includes Uvicorn, Pydantic, pandas, NumPy, scikit-learn, XGBoost, PyTorch, joblib, Sentence Transformers, and provider clients declared in `requirements.txt`. `src/` contains the offline OULAD and RAG pipelines and the runtime diagnostic services. `reports/` records model and data evidence.
- Prefer incremental edits to the relevant layers. Preserve unrelated working-tree changes and select files explicitly if staging is authorized. Obtain explicit authorization before committing, pushing, or deploying. Keep API keys and credentials private and unchanged.
- After significant edits, run relevant automated and integration checks. Distinguish implemented, tested, incomplete, and unverified behavior. Use the actual run and named artifact when reporting tests, metrics, or validation.

## Verified Windows commands

The verified interpreter is Windows Store Python 3.12.10 x64. In the Codex sandbox, use narrowly scoped execution approval for this interpreter.

```powershell
$eduPulsePython = 'C:\Program Files\WindowsApps\PythonSoftwareFoundation.Python.3.12_3.12.2800.0_x64__qbz5n2kfra8p0\python3.12.exe'
$env:PYTHONDONTWRITEBYTECODE = '1'
& $eduPulsePython -B -m pytest -p no:cacheprovider tests -q
node --check web/app.js
node --test tests/enrolment_identity.test.cjs
& $eduPulsePython -B -m uvicorn server:app --host 127.0.0.1 --port 8080 --workers 1
```

Run these commands from the repository root. Use an available loopback port and stop the process you start. The leakage regression writes fixture outputs to pytest's temporary directory. Keep that directory outside the repository and create any explicitly configured temporary parent before pytest starts.
