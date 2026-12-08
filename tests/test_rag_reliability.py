import io
import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

import server
from src import rag_gemini


@pytest.fixture
def providers(monkeypatch):
    chunks = [{"source": "Networking Notes.pdf", "page": 42, "subject": "Computer Networks",
               "text": "TCP uses a congestion window."}]
    monkeypatch.setattr(rag_gemini, "load_resources", lambda: (chunks, None, None, None))
    monkeypatch.setattr(rag_gemini, "retrieve_chunks", lambda *args: [
        {"index": 0, "semantic_score": 0.7, "keyword_score": 1.2, "fusion_score": 0.03},
    ])
    monkeypatch.setenv("GROQ_API_KEY", "mock-groq")
    monkeypatch.setenv("OPENROUTER_API_KEY", "mock-openrouter")
    monkeypatch.delenv("GROQ_MODEL", raising=False)
    monkeypatch.delenv("OPENROUTER_MODEL", raising=False)
    calls = []

    def configure(primary, backup):
        def generate(**kwargs):
            calls.append(("groq", kwargs["model"]))
            if isinstance(primary, Exception):
                raise primary
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=primary))])

        def urlopen(request, timeout):
            assert request.full_url == "https://openrouter.ai/api/v1/chat/completions"
            assert request.get_method() == "POST"
            assert timeout == 60
            data = json.loads(request.data)
            calls.append(("openrouter", data["model"]))
            if isinstance(backup, Exception):
                raise backup
            return io.BytesIO(json.dumps({"choices": [{"message": {"content": backup}}]}).encode())

        monkeypatch.setattr(rag_gemini, "Groq", lambda **kwargs: SimpleNamespace(
            chat=SimpleNamespace(completions=SimpleNamespace(create=generate))
        ))
        monkeypatch.setattr(rag_gemini.urllib.request, "urlopen", urlopen)
        return calls

    return configure


def ask():
    return rag_gemini.ask_question("How does TCP manage congestion?", "Computer Networks")


def test_groq_answer_keeps_primary_mode_and_retrieved_sources(providers):
    calls = providers("  A primary answer.  ", "Unused backup.")

    result = ask()

    assert result["answer"] == "A primary answer."
    assert (result["generation_mode"], result["provider"], result["fallback"]) == ("primary", "Groq", False)
    assert [(item["source"], item["page"]) for item in result["sources"]] == [("Networking Notes.pdf", 42)]
    assert calls == [("groq", "openai/gpt-oss-120b")]


@pytest.mark.parametrize("primary", [RuntimeError("mock failure"), " \t\n ", None, {"unexpected": "content"}])
def test_openrouter_runs_when_primary_cannot_supply_text(providers, primary):
    calls = providers(primary, "  A backup answer.  ")

    result = ask()

    assert result["answer"] == "A backup answer."
    assert (result["generation_mode"], result["provider"], result["fallback"]) == (
        "backup", "OpenRouter (Backup)", True
    )
    assert calls == [("groq", "openai/gpt-oss-120b"), ("openrouter", "openrouter/free")]


@pytest.mark.parametrize("backup", ["\n  ", 17, RuntimeError("mock failure")])
def test_retrieval_only_uses_real_paragraph_breaks(providers, backup):
    calls = providers(" ", backup)

    result = ask()

    assert (result["generation_mode"], result["provider"], result["fallback"]) == (
        "retrieval_only", "Textbook Retrieval Only", True
    )
    assert "\n\nSource: Networking Notes.pdf\nPDF page: 42" in result["answer"]
    assert "\\n\\n" not in result["answer"]
    assert len(calls) == 2


def test_saved_mojibake_patterns_repaired_without_reencoding_valid_unicode(providers):
    malformed = (
        "\u00e2\u0080\u0091 \u00e2\u0080\u0093 \u00e2\u0080\u0094 \u00e2\u0080\u0099 "
        "\u00e2\u0080\u009c \u00e2\u0080\u009d \u00e2\u0080\u00af"
    )
    pieces = "\u2011 \u2013 \u2014 \u2019 \u201c \u201d \u202f"
    valid = "déjà vu — “∑ x² ≤ λ” · गणित"
    providers(malformed + "\n\n" + valid, None)

    assert ask()["answer"] == pieces + "\n\n" + valid


def test_rag_503_does_not_misidentify_the_provider(monkeypatch):
    class TemporarilyUnavailable(Exception):
        code = 503

    def unavailable(**kwargs):
        raise TemporarilyUnavailable("mock upstream outage")

    monkeypatch.setattr(rag_gemini, "ask_question", unavailable)
    with TestClient(server.app) as client:
        response = client.post("/api/rag/ask", json={"question": "What is TCP?"})

    assert response.status_code == 503
    assert response.json() == {"detail": "Textbook AI is temporarily unavailable. Please try again shortly."}
