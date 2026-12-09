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

## Final offline comparison

The baseline is the ranker at `f104bbcdf0728dc2c1d9b752e8c92accaba1d7f5`. The original 16 questions and judgments are unchanged. The [separate 10-case extension](rag_retrieval_extension.json) was written before changing the ranker. It has seven answerable queries and three judged gaps, with independently framed questions for comparisons, protocol details, and official course scope. It is a small local evaluation, with no independent academic review. CN and VTU evidence was checked directly in the available PDFs. For the IR gap, page 25 was checked with local OCR and the index was searched. The OCR did not independently confirm the system name recorded on that page by the index. The indexed IR excerpt has no BM25 match. The TOC negative was checked against the prior source audit and indexed DNS terms.

Use the reproduction command above for the original set. For the extension, add `--benchmark reports/rag_retrieval_extension.json`. Both runs used the same cached CPU MiniLM snapshot and unchanged saved index. One-based page groups preserve the original scoring. Where a specific passage matters, the extension also checks supplied chunk IDs. For example, the IPv4 offset and last-fragment fields occur in a single judged chunk on PDF page 608. DNS groups distinguish evidence about each resolution mode on page 956. No source passages are reproduced here.

| Set and measure | Hit at 1 before → after | Hit at 3 before → after | Hit at 5 before → after |
|---|---:|---:|---:|
| Original, any judged evidence | 5/13 → 6/13 | 10/13 → 12/13 | 12/13 → 13/13 |
| Original, every judged group | 5/13 → 5/13 | 9/13 → 11/13 | 10/13 → 12/13 |
| Extension, any judged evidence | 2/7 → 3/7 | 2/7 → 5/7 | 3/7 → 5/7 |
| Extension, every judged group | 1/7 → 1/7 | 2/7 → 4/7 | 2/7 → 4/7 |

A term-only comparison rerank worsened the original hit-at-five to 11/13 because it promoted incidental mentions. The retained version searches the two named sides of supported CN comparisons within verified sections of the indexed edition. It keeps each side's strongest pooled result if one was already in range and interleaves section-ranked passages. For explicit scheme requests within the scheme-and-syllabus subject, only scheme files supply candidates. Mixed requests keep both source types. The practice workflow's explicit candidate scope bypasses comparison balancing.

### Original comparison cases

| Case | Before, top five | After, top five | Group ranks before → after |
|---|---|---|---|
| `cn-switching` | CN 56, CN 269, CN 246, CN 248, CN 251 | CN 248, CN 252, CN 251, CN 261, CN 56 | miss, miss → 2, 2 |
| `cn-rip-ospf` | CN 634, CN 657, CN 657, CN 662, CN 650 | CN 657, CN 652, CN 657, CN 634, CN 662 | miss, 2 → 2, 1 |
| `cn-transport` | CN 870, CN 783, CN 866, CN 778, CN 780 | CN 783, CN 778, CN 816, CN 780, CN 870 | 4, miss → 2, miss |

Legacy switching groups overlap on page 252. Its metric can count one page for both groups. The extension separately requires a circuit reservation passage and still misses that group. TCP/UDP remains missing the original TCP judgment despite returning related TCP material. The original scheme credit query retained page 1 at rank 1. Other original cases returned the same ordered chunks.

### Extension cases

| Case | Before, top five | After, top five | Group ranks before → after |
|---|---|---|---|
| `ext-capacity` | CN 248, CN 412, CN 55, CN 252, CN 555 | CN 248, CN 252, CN 251, CN 253, CN 412 | miss, 4 → miss, 2 |
| `ext-datagram-vc` | CN 271, CN 253, CN 256, CN 255, CN 596 | CN 555, CN 558, CN 556, CN 556, CN 271 | miss, miss → 1, 2 |
| `ext-ipv4-fragments` | CN 608, CN 609, CN 609, CN 610, CN 610 | CN 608, CN 609, CN 609, CN 610, CN 610 | 1 → 1 |
| `ext-dns-resolution` | CN 956, CN 956, CN 956, CN 955, CN 957 | CN 956, CN 956, CN 956, CN 955, CN 957 | 2, 1 → 2, 1 |
| `ext-collision` | CN 477, CN 408, CN 419, CN 482, CN 410 | CN 477, CN 408, CN 419, CN 482, CN 410 | miss → miss |
| `ext-scheme-list` | Scheme 2, Syllabus 14, Syllabus 24, Syllabus 10, Syllabus 20 | Scheme 2, Scheme 2, Scheme 1, Scheme 2, Scheme 2 | miss → 3 |
| `ext-syllabus-dns` | Syllabus 4, Syllabus 26, Syllabus 3, Syllabus 9, Syllabus 10 | Syllabus 4, Syllabus 26, Syllabus 3, Syllabus 9, Syllabus 10 | miss → miss |
| `ext-syllabus-only` | Syllabus 4, Syllabus 5, Syllabus 4, Syllabus 28, Syllabus 5 | Syllabus 4, Syllabus 5, Syllabus 4, Syllabus 28, Syllabus 5 | gap → gap |
| `ext-toc-dns` | TOC 72, TOC 168, TOC 61, TOC 56, TOC 73 | TOC 72, TOC 168, TOC 61, TOC 56, TOC 73 | gap → gap |
| `ext-ir-bm25` | IR 31, IR 23, IR 12, IR 23, IR 24 | IR 31, IR 23, IR 12, IR 23, IR 24 | gap → gap |

The IPv4 fragmentation and DNS comparison questions as phrased here already reached their judged passages. That does not resolve the earlier IPv4 practice evidence gap. The Ethernet collision question and the DNS syllabus module lookup still miss their judged pages. The subject-list improvement confirms page retrieval, with complete list extraction still unverified.

Both before and after, **6/6** gap cases returned same-subject candidates. No score threshold or general unsupported-query classifier was added. A zero-candidate result or a recognized CN comparison missing a named side can now give an explicit evidence-gap response, retaining available references for the comparison without calling a provider. For other cases, generation still depends on following instructions to distinguish course scope from substantive explanation, and to address only the evidenced parts of comparisons. Mocked tests separately cover abstention, malformed outputs, and a factually incorrect claim with matching citation metadata. Citation matching and verified practice-quotation identity establish provenance. Semantic correctness and genuine provider output remain open.

### Regression evidence

- The 10 December 2026 freeze rerun evaluated both rankers on both sets in **7.14 s**. It exactly reproduced the reported ranks and chunk IDs. The acceptance review tightened one generation guard. An overlapping section boundary now needs an explicit mention for a side to count on that page. This prevented a one-sided boundary-page fixture from calling the provider. The ranking logic and original judgments are unchanged by this guard.
- Final freeze verification passed **223/223 pytest** in **17.37 s**, **42/42 Node** in **0.104 s**, JavaScript syntax checking and **67/67 localhost checks** in **1.91 s**. Mocked-provider Chrome checks passed at **1440 × 1000** and **390 × 844**, in **7.33 s** and **6.81 s**. They covered evidence-gap messaging, reference visibility and the existing guided learning flow. All commands exited **0**. No live providers were used.

Earlier offline review runs recorded the following.

- **222/222 pytest** in **16.96 s** and **42/42 Node tests** in **0.103 s**, exit **0**. JavaScript syntax passed.
- **66/66 localhost API checks** in **1.95 s** used the real local index and mocked provider transports. The checks covered the one-sided comparison, scheme-only retrieval, ordinary citation mismatch handling, all five CN diagnostic modules, study plans, practice and guided learning. All three established model pairs matched.
- Chrome at **1440 × 1000** and **390 × 844** verified the partial-source notice and reference card, unmatched citation warning, and the existing guided workflow. No page-level horizontal overflow was observed. Browser runs took **7.37 s** and **6.94 s**, respectively, and exited **0**.
