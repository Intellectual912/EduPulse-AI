# Local RAG retrieval benchmark

This is a small project-level evaluation. The [16 query cases and evidence notes](rag_retrieval_benchmark.json) cover 13 answerable questions and three evidence gaps. Reference pages were scoped to the selected subject and checked against the indexed text. Targeted source PDF verification used native text extraction for CN and VTU pages and local Tesseract OCR for scanned TOC and IR pages. No providers were invoked.

## Reproduce offline

Run from the repository root using the verified Python interpreter and an existing `all-MiniLM-L6-v2` snapshot. This evaluator reads the saved embeddings and chunk index. It uses CPU, offline Hugging Face settings, and `local_files_only=True`, and bypasses the production provider resource loader.

```powershell
& $eduPulsePython -B -m src.evaluate_rag_retrieval --model-dir $cachedMiniLMSnapshot
```

The measured snapshot was `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`. The initial ranker was from local commit `74911e1`. The final ranker returned the same ordered chunk IDs on all 16 cases. Retrieval-only and generated answer checks are separate from this benchmark.

| Scoring rule | Top 1 before and after | Top 3 before and after | Top 5 before and after |
|---|---:|---:|---:|
| At least one locally judged evidence page | 5/13 | 10/13 | 12/13 |
| At least one page from every evidence group | 5/13 | 9/13 | 10/13 |

The denominator excludes the three evidence-gap cases. An evidence group holds alternative relevant pages for one part of a question. Multiple chunks from a page could rank separately. Page hits can include only part of the needed evidence and cannot establish that the exact chunk supports every claim. The relevance judgments are local and non-exhaustive.

## Ranked pages and evidence

CN, TOC, and IR denote their respective textbooks. Scheme denotes `5th sem aiml scheme.pdf`. Syllabus denotes `5th sem aiml syllabus.pdf`. Page numbers are one-based PDF indices. Evidence ranks are ordered by the evidence groups in the benchmark data.

| Case | Top five retrieved pages | First evidence rank per group |
|---|---|---|
| `cn-osi` | CN 466, CN 83, CN 86, CN 84, CN 84 | 2 |
| `cn-tcpip` | CN 70, CN 74, CN 75, CN 552, CN 76 | 3 |
| `cn-switching` | CN 56, CN 269, CN 246, CN 248, CN 251 | miss, miss |
| `cn-hdlc` | CN 344, CN 347, CN 344, CN 346, CN 359 | 2 |
| `cn-forwarding` | CN 715, CN 560, CN 586, CN 540, CN 553 | 5 |
| `cn-rip-ospf` | CN 634, CN 657, CN 657, CN 662, CN 650 | miss, 2 |
| `cn-transport` | CN 870, CN 783, CN 866, CN 778, CN 780 | 4, miss |
| `toc-dfa` | TOC 61, TOC 62, TOC 235, TOC 53, TOC 10 | 2 |
| `toc-pumping` | TOC 143, TOC 290, TOC 142, TOC 181, TOC 145 | 1 |
| `ir-retrieval-vs-data` | IR 20, IR 20, IR 33, IR 26, IR 7 | 1 |
| `ir-process` | IR 27, IR 27, IR 22, IR 19, IR 27 | 1 |
| `scheme-cn-credits` | Scheme 1, Syllabus 4, Syllabus 1, Scheme 2, Syllabus 5 | 1 |
| `syllabus-ir-indexing` | Syllabus 20, Syllabus 20, Syllabus 19, Syllabus 19, Syllabus 19 | 1 |
| `gap-ir-bm25` | IR 12, IR 9, IR 10, IR 31, IR 23 | n/a |
| `scope-toc-dns` | TOC 493, TOC 167, TOC 391, TOC 391, TOC 206 | n/a |
| `scope-cn-syllabus` | CN 31, CN 37, CN 220, CN 170, CN 1109 | n/a |

All 80 ranked chunks matched the selected subject tags. All three evidence-gap queries returned five same-subject candidates. The IR excerpt mentions Okapi, but the queried BM25 formula was absent. The DNS and VTU module-list examples were outside their selected subject's source coverage. Candidate retrieval alone leaves answerability unresolved.

The circuit-versus-packet allocation question missed its judged pages within five results. The RIP/OSPF and TCP/UDP questions each missed one judged evidence group. This sample did not justify a general relevance cutoff or a comparison-specific ranking change. The confirmed tokenless lexical query fix preserves semantic retrieval, and the no-candidate branch returns an explicit no-source result.

## Source inventory

| Subject | Local PDF scope | Indexed |
|---|---|---:|
| Computer Networks | Forouzan, *Data Communications and Networking*, 5th ed. Broad textbook coverage in a 1,269-page PDF. | 3,586 chunks across 1,245 pages |
| Theory of Computation | Hopcroft, Motwani, and Ullman, *Introduction to Automata Theory, Languages, and Computation*, 2nd ed. Broad coverage of automata, grammars, and computability in a 537-page PDF. The local BCS503 syllabus lists the same edition. | 1,489 chunks across 525 pages |
| Information Retrieval | Baeza-Yates and Ribeiro-Neto, *Modern Information Retrieval*, 1999 first-edition excerpt with front matter, the introductory chapter, and its references. The local BAI515B syllabus names the 2011 second edition. | 107 chunks across 38 pages |
| AIML Scheme and Syllabus | VTU Semester V scheme on two pages and course syllabi on 33 pages. Suitable for official scope and scheme metadata. | 105 chunks across 35 pages |

A TOC diagnostic draft can begin after a module-to-page syllabus audit and faculty review. The IR excerpt supports introductory material and leaves advanced retrieval models, evaluation, and indexing algorithms without enough chapter-level source coverage for a full diagnostic bank. Confirm source permissions before wider distribution.
