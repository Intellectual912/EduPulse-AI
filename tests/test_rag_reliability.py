import io
import json
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient

import server
from src import rag_gemini


@pytest.fixture
def providers(monkeypatch):
    chunks = [
        {"source": "Networking Notes.pdf", "page": 42, "subject": "Computer Networks",
         "text": "TCP uses a congestion window."},
        {"source": "Networking Notes.pdf", "page": 99, "subject": "Computer Networks",
         "text": "A different page outside the retrieved context."},
    ]
    monkeypatch.setattr(rag_gemini, "load_resources", lambda: (chunks, None, None, None))
    monkeypatch.setattr(rag_gemini, "retrieve_chunks", lambda *args: [
        {"index": 0, "semantic_score": 0.7, "keyword_score": 1.2, "fusion_score": 0.03},
    ])
    monkeypatch.setenv("GROQ_API_KEY", "mock-groq")
    monkeypatch.setenv("OPENROUTER_API_KEY", "mock-openrouter")
    monkeypatch.delenv("GROQ_MODEL", raising=False)
    monkeypatch.delenv("OPENROUTER_MODEL", raising=False)
    calls = []

    def configure(primary, backup, *, check_prompt=None):
        def generate(**kwargs):
            assert "response_format" not in kwargs
            calls.append(("groq", kwargs["model"]))
            if check_prompt:
                check_prompt(kwargs["messages"][1]["content"])
            if isinstance(primary, Exception):
                raise primary
            return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=primary))])

        def urlopen(request, timeout):
            assert request.full_url == "https://openrouter.ai/api/v1/chat/completions"
            assert request.get_method() == "POST"
            assert timeout == 60
            data = json.loads(request.data)
            assert "response_format" not in data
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
    assert result["citation_validation"] == {"status": "missing", "matched": [], "unmatched": []}
    assert result["grounding_status"] == "unverified"
    assert calls == [("groq", "openai/gpt-oss-120b")]


def test_citations_match_only_supplied_metadata_and_deduplicate(providers):
    citation = "[Source: Networking Notes.pdf, PDF page: 42]"
    providers(f"First claim. {citation}\n\nSecond claim. {citation}", None)

    result = ask()

    assert result["citation_validation"] == {
        "status": "matched", "matched": [{"source": "Networking Notes.pdf", "page": 42}], "unmatched": [],
    }
    assert result["grounding_status"] == "unverified"


@pytest.mark.parametrize(("reference", "reason"), [
    ("[Source: Unknown Book.pdf, PDF page: 42]", "unknown_source"),
    ("[Source: Networking Notes.pdf, PDF page: 99]", "page_not_supplied"),
    ("[Source: Networking Notes.pdf, PDF page: 40–42]", "invalid_page"),
    ("[Source: Networking Notes.pdf, PDF page: 0]", "invalid_page"),
    ("[Source: Networking Notes.pdf, p. 42]", "invalid_format"),
])
def test_unsupported_citations_remain_visible_and_are_flagged(providers, reference, reason):
    valid = "[Source: Networking Notes.pdf, PDF page: 42]"
    answer = f"First claim. {valid} Another claim. {reference}"
    providers("", answer)

    result = ask()

    assert result["generation_mode"] == "backup"
    assert result["answer"] == answer
    assert result["citation_validation"] == {
        "status": "unmatched",
        "matched": [{"source": "Networking Notes.pdf", "page": 42}],
        "unmatched": [{"reference": reference, "reason": reason}],
    }
    assert [item["page"] for item in result["sources"]] == [42]


def test_provider_can_report_insufficient_evidence_without_a_citation(providers):
    def check_prompt(prompt):
        assert 'begin with "Insufficient source evidence."' in prompt
        assert "Technical explanations and" in prompt and "require substantive passages" in prompt
        assert "PDF page: 42" in prompt and "PDF page: 99" not in prompt

    calls = providers("## Insufficient source evidence.\n\nThe passage does not cover the query.",
                      None, check_prompt=check_prompt)

    result = ask()

    assert result["generation_mode"] == "primary"
    assert result["grounding_status"] == "insufficient_sources"
    assert result["citation_validation"]["status"] == "not_applicable"
    assert len(calls) == 1


def test_no_usable_passages_skips_both_providers(providers, monkeypatch):
    calls = providers("Unused primary", "Unused backup")
    monkeypatch.setattr(rag_gemini, "retrieve_chunks", lambda *args: [])

    result = ask()

    assert result["sources"] == []
    assert result["generation_mode"] == "retrieval_only"
    assert result["grounding_status"] == "insufficient_sources"
    assert result["citation_validation"]["status"] == "not_applicable"
    assert calls == []


def test_subject_filter_never_returns_a_stronger_out_of_subject_passage():
    chunks = [
        {"subject": "Computer Networks", "text": "TCP congestion control"},
        {"subject": "Theory of Computation", "text": "A finite automaton has states."},
        {"subject": "Theory of Computation", "text": " \t"},
    ]
    model = SimpleNamespace(encode=lambda *_args, **_kw: np.array([1.0, 0.0]))
    embeddings = np.array([[1.0, 0.0], [0.0, 1.0], [1.0, 0.0]])

    results = rag_gemini.retrieve_chunks("TCP congestion control", chunks, embeddings, model,
                                       subject="Theory of Computation")

    assert [result["index"] for result in results] == [1]


def test_an_empty_subject_does_not_require_a_query_embedding():
    chunks = [{"subject": "Information Retrieval", "text": ""}]
    assert rag_gemini.retrieve_chunks("What is indexing?", chunks, None, None,
                                     subject="Information Retrieval") == []


def test_unicode_only_query_can_use_semantic_ranking_without_keyword_scores():
    chunks = [{"subject": "Theory of Computation", "text": "An alphabet is denoted Σ."}]
    model = SimpleNamespace(encode=lambda *_args, **_kw: np.array([1.0]))
    results = rag_gemini.retrieve_chunks("Σ", chunks, np.array([[1.0]]), model,
                                       subject="Theory of Computation")
    assert results[0]["index"] == 0
    assert results[0]["keyword_score"] == 0.0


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
    assert result["citation_validation"]["status"] == "not_applicable"
    assert result["grounding_status"] == "retrieved_passages"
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
    monkeypatch.setenv("EDUPULSE_ENABLE_AI", "1")
    class TemporarilyUnavailable(Exception):
        code = 503

    def unavailable(**kwargs):
        assert kwargs["provider_timeout"] == 12
        raise TemporarilyUnavailable("mock upstream outage")

    monkeypatch.setattr(rag_gemini, "ask_question", unavailable)
    with TestClient(server.app) as client:
        response = client.post("/api/rag/ask", json={"question": "What is TCP?"})

    assert response.status_code == 503
    assert response.json() == {"detail": "Textbook AI is temporarily unavailable. Please try again shortly."}


def test_comparison_reserves_each_textbook_section_but_keeps_practice_scope():
    chunks = [
        {"source": rag_gemini.CN_COMPARISON_SOURCE, "page": page, "subject": "Computer Networks", "text": text}
        for page, text in [
            (56, "TCP and UDP setup comparison"),
            (777, "The user datagram header fields"),
            (778, "Each UDP exchange is connectionless."),
            (790, "TCP establishes a connection before sending."),
        ]
    ]
    model = SimpleNamespace(encode=lambda *args, **kwargs: np.array([1.0]))
    embeddings = np.array([[1.0], [0.1], [0.3], [0.4]])
    query = "Compare TCP and UDP connection setup."
    balanced = rag_gemini.retrieve_chunks(query, chunks, embeddings, model, "Computer Networks", 2)
    assert {chunks[row["index"]]["page"] for row in balanced} == {778, 790}
    practice = rag_gemini.retrieve_chunks(query, chunks, embeddings, model, "Computer Networks", 2, candidate_indices=[0, 1])
    assert {row["index"] for row in practice} == {0, 1}


def test_explicit_scheme_request_excludes_syllabus_but_mixed_request_does_not():
    chunks = [
        {"source": "local syllabus.pdf", "subject": "AIML Scheme and Syllabus", "text": "Semester V scheme and syllabus"},
        {"source": "local scheme.pdf", "subject": "AIML Scheme and Syllabus", "text": "Official course list"},
        {"source": "other scheme.pdf", "subject": "Computer Networks", "text": "Official course list"},
    ]
    model = SimpleNamespace(encode=lambda *args, **kwargs: np.array([1.0]))
    embeddings = np.array([[1.0], [0.1], [1.0]])
    subject = "AIML Scheme and Syllabus"
    hits = rag_gemini.retrieve_chunks("Which subjects does the scheme list?", chunks, embeddings, model, subject)
    assert [row["index"] for row in hits] == [1]
    hits = rag_gemini.retrieve_chunks("Compare the scheme and syllabus", chunks, embeddings, model, subject)
    assert {row["index"] for row in hits} == {0, 1}


def test_one_sided_comparison_keeps_references_and_skips_generation(providers):
    calls = providers("Unsupported full comparison.", None)
    result = rag_gemini.ask_question("Compare TCP and UDP connection setup.", "Computer Networks")
    assert not calls
    assert result["grounding_status"] == "insufficient_sources"
    assert "UDP" in result["answer"]
    assert result["sources"][0]["page"] == 42
    assert result["citation_validation"]["status"] == "not_applicable"


def test_shared_section_boundary_does_not_supply_both_comparison_sides(monkeypatch, providers):
    # Page 252 spans the end of one section and the start of the other.
    chunks = [{"source": rag_gemini.CN_COMPARISON_SOURCE, "page": 252, "subject": "Computer Networks",
               "text": "Packet switching can share a link among multiple senders."}]
    monkeypatch.setattr(rag_gemini, "load_resources", lambda: (chunks, None, None, None))
    calls = providers("Unsupported full comparison.", None)

    result = rag_gemini.ask_question("Compare circuit switching and packet switching.", "Computer Networks")

    assert not calls
    assert result["grounding_status"] == "insufficient_sources"
    assert "circuit switching" in result["answer"]
    assert result["sources"][0]["page"] == 252


def test_genuine_citation_does_not_establish_a_false_claim(providers):
    providers("TCP has no congestion window. [Source: Networking Notes.pdf, PDF page: 42]", None)
    result = ask()
    assert result["citation_validation"]["status"] == "matched"
    assert result["grounding_status"] == "unverified"


def test_syllabus_scope_is_not_substantive_evidence(monkeypatch, providers):
    chunks = [{"source": "Course syllabus.pdf", "page": 5, "subject": "AIML Scheme and Syllabus",
               "text": "Module topics include IP packet fragmentation."}]
    monkeypatch.setattr(rag_gemini, "load_resources", lambda: (chunks, None, None, None))

    def check_prompt(prompt):
        assert "formulas require substantive passages." in prompt
        assert "Course syllabus.pdf" in prompt

    providers("Insufficient source evidence. The course list has no worked calculation.", None,
              check_prompt=check_prompt)
    result = rag_gemini.ask_question("Calculate the offsets of these IP fragments.", "AIML Scheme and Syllabus")
    assert result["grounding_status"] == "insufficient_sources"
    assert result["sources"][0]["page"] == 5
