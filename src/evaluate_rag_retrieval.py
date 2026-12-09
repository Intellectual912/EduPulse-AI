"""Run the small local page-relevance benchmark without providers or downloads."""

import argparse
import json
import os
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BENCHMARK = ROOT / "reports" / "rag_retrieval_benchmark.json"
RANKS = (1, 3, 5)


def evaluate_cases(cases, chunks, embeddings, model, retrieve):
    report = []
    for case in cases:
        hits = retrieve(case["question"], chunks, embeddings, model,
                        subject=case["subject"], top_k=max(RANKS))
        ranked = [
            {
                "source": chunks[hit["index"]]["source"],
                "page": chunks[hit["index"]]["page"],
                "subject": chunks[hit["index"]]["subject"],
                "chunk_id": chunks[hit["index"]]["chunk_id"],
                "semantic_score": round(hit["semantic_score"], 5),
                "keyword_score": round(hit["keyword_score"], 5),
            }
            for hit in hits
        ]
        if any(item["subject"] != case["subject"] for item in ranked):
            raise ValueError(f"Subject leakage for {case['id']}")
        group_ranks = [
            next((position for position, item in enumerate(ranked, 1)
                  if item["source"] == group["source"] and item["page"] in group["pages"]
                  and ("chunk_ids" not in group or item["chunk_id"] in group["chunk_ids"])), None)
            for group in case["evidence"]
        ]
        report.append({"id": case["id"], "kind": case["kind"], "group_first_ranks": group_ranks, "results": ranked})
    return report


def summarize(report):
    answerable = [row["group_first_ranks"] for row in report if row["group_first_ranks"]]
    return {
        "answerable_cases": len(answerable),
        "any_evidence_hits": {
            k: sum(any(rank is not None and rank <= k for rank in ranks) for ranks in answerable)
            for k in RANKS
        },
        "all_evidence_groups_hit": {
            k: sum(all(rank is not None and rank <= k for rank in ranks) for ranks in answerable)
            for k in RANKS
        },
        "negative_cases_with_results": sum(
            not row["group_first_ranks"] and bool(row["results"]) for row in report
        ),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model-dir", required=True, type=Path,
                        help="Existing local snapshot of all-MiniLM-L6-v2")
    parser.add_argument("--benchmark", type=Path, default=BENCHMARK, help="Local judgment file")
    args = parser.parse_args()
    if not (args.model_dir / "modules.json").is_file():
        parser.error("--model-dir must point to an existing SentenceTransformer snapshot")

    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    import numpy as np
    from sentence_transformers import SentenceTransformer
    from src.rag_gemini import CHUNKS_PATH, EMBEDDINGS_PATH, retrieve_chunks

    with CHUNKS_PATH.open(encoding="utf-8") as file:
        chunks = [json.loads(line) for line in file if line.strip()]
    embeddings = np.load(EMBEDDINGS_PATH, allow_pickle=False)
    if embeddings.ndim != 2 or embeddings.shape[0] != len(chunks):
        raise ValueError("RAG chunks and embeddings do not match.")
    cases = json.loads(args.benchmark.read_text(encoding="utf-8"))
    model = SentenceTransformer(str(args.model_dir.resolve()), local_files_only=True, device="cpu")
    rows = evaluate_cases(cases, chunks, embeddings, model, retrieve_chunks)
    print(json.dumps({"summary": summarize(rows), "queries": rows}, indent=2))


if __name__ == "__main__":
    main()
