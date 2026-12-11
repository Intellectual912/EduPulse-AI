# Research views and reproducibility

## Rebuild

The aggregate snapshot and four figures ship with the application. Startup does not need raw OULAD, Matplotlib, or the local emitted sequence manifest. For regeneration, provision the licensed OULAD archive in `data/raw/` as described in the README. From the repository root, run `python -B -m src.build_research_views` with the established Python environment and Matplotlib 3.10.9. The offline generator reads trusted saved models, the feature manifest, sequence arrays and the checked-in sequence builder's input order, the retained feature table, and the V2 cutoff CSV. It writes only `reports/research_views.json` and four `research_*.png` figures. It does not extract the archive, fit models, revise thresholds, or write row-level records.

The generator checks the ordered predictors against both fitted XGBoost pipelines and takes transformed dimensions from their fitted preprocessing. It checks LSTM arrays, masks and checkpoint dimensions. The majority-class reference uses the established negative majority of the training split and the count of negatives in the 2014J test cohort. Chronological split overlaps count distinct IDs. The saved model reports remain the source of the individual metrics and confusion cells served by the API.

| Figure | Inputs and interpretation |
|---|---|
| 02 | Stream `studentVle.csv` and sum clicks by floor(course-relative day / 7) across all 22 module-presentations. Days 0–6 are week 0. The boundary between weeks 3 and 4 is day 28. |
| 04 | Original `studentInfo.csv`, 32,593 enrolments. Counts of final outcomes and shares of Fail or Withdrawn by module-presentation, with enrolment denominators. |
| 05 | Corrected V2 eligible-cohort recorded-grade coverage. Eligible cohort membership changes with cutoff. The chart describes observed coverage and supplies no estimate of information gain or intervention effectiveness. The archived V1 chart uses the original population. |
| 07 | Retained day-28 enrolments split by historical label. Drop undefined values per field. Apply log1p to recorded clicks and active days and preserve zero. Retain scores on their original scale. VLE group sizes are 15,379 and 12,143, and score group sizes are 11,973 and 8,094. Boxplots suppress individual outlier markers. |

OULAD attribution and the V1/V2 denominator definitions are documented in [cutoff diagnostics methodology](cutoff_diagnostics_methodology.md). The original generating notebook and historical figure files are preserved. Its output does not need to be regenerated to build these views.

The published display rounds metrics to four decimals. Exact values are available from `/api/model-evaluation`. The response retains five held-out entries and exposes two validation entries separately. The 2014J results and previously examined validation sets remain historical evidence.
