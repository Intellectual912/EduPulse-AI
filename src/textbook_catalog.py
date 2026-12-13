"""Public aggregate metadata for the existing textbook retrieval workspace."""

import json
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

import numpy as np

EMBEDDING_MODEL = "all-MiniLM-L6-v2"
SUBJECTS = {
    "Computer Networks": {
        "scope": "Indexed textbook material covers topics including layering, addressing and transport.",
        "example": "How does TCP flow control differ from congestion control?",
        "related_example": "What are the seven layers of the OSI reference model, in order?",
        "documents": {"Computer Networks Textbook.pdf": "Behrouz A. Forouzan · Data Communications and Networking · 5th edition"},
    },
    "Theory of Computation": {
        "scope": "Indexed textbook material includes automata, grammars and computability.",
        "example": "Why do nondeterministic finite automata recognize the same languages as deterministic finite automata?",
        "related_example": "What five components specify a deterministic finite automaton?",
        "documents": {"TOC Textbook.pdf": "Hopcroft, Motwani and Ullman · Introduction to Automata Theory, Languages, and Computation · 2nd edition"},
    },
    "Information Retrieval": {
        "scope": "The 1999 first-edition excerpt includes introductory material. The VTU syllabus lists the 2011 second edition. Later topics, including full coverage of evaluation and indexing algorithms, are unverified or outside this excerpt.",
        "example": "What is an information retrieval system, and what problem does it address?",
        "related_example": "Why is an index built before a query is processed in the introductory retrieval workflow?",
        "documents": {"Information Retrieval Textbook.pdf": "Baeza-Yates and Ribeiro-Neto · Modern Information Retrieval · 1999 first-edition excerpt"},
    },
    "AIML Scheme and Syllabus": {
        "scope": "VTU Semester V scheme and syllabus materials support questions about course structure and listed topics.",
        "example": "Which Computer Networks topics does the syllabus list for Module 3?",
        "related_example": "How many credits does the Semester V Computer Networks course BCS502 carry in the AIML scheme?",
        "documents": {
            "5th sem aiml scheme.pdf": "VTU · Semester V AIML scheme",
            "5th sem aiml syllabus.pdf": "VTU · Semester V AIML syllabus",
        },
    },
}


def textbook_catalog(data_dir):
    chunks = Path(data_dir) / "rag_chunks.jsonl"
    embeddings = Path(data_dir) / "rag_embeddings.npy"
    try:
        return _indexed_catalog(chunks, embeddings, chunks.stat().st_mtime_ns, embeddings.stat().st_mtime_ns)
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return _subjects(Counter(), {}), False


def _subjects(counts, pages):
    return [
        {
            "subject": subject, "scope": info["scope"], "example": info["example"],
            "related_example": info["related_example"],
            "documents": [{
                "source": filename, "title": title,
                "indexed_pages": len(pages.get((subject, filename), ())),
                "chunks": counts[subject, filename],
            } for filename, title in info["documents"].items()],
        }
        for subject, info in SUBJECTS.items()
    ]


@lru_cache(maxsize=1)
def _indexed_catalog(chunks, embeddings, chunks_modified, embeddings_modified):
    counts = Counter()
    pages = defaultdict(set)
    total = 0
    with chunks.open(encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            chunk = json.loads(line)
            key = (chunk["subject"], chunk["source"])
            if key[1] not in SUBJECTS.get(key[0], {}).get("documents", {}):
                raise ValueError("Uncatalogued textbook source")
            page = chunk["page"]
            if not isinstance(page, int) or page < 1:
                raise ValueError("Invalid PDF page")
            pages[key].add(page)
            counts[key] += 1
            total += 1
    vectors = np.load(embeddings, mmap_mode="r", allow_pickle=False)
    return _subjects(counts, pages), total > 0 and vectors.shape == (total, 384)
