"""Regenerate aggregate research evidence and labelled figures from local snapshots."""

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import torch

from src.preprocess import RawSource
from src.build_lstm_sequences import SEQUENCE_FEATURES


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "processed"
REPORTS = ROOT / "reports"
PALETTE = ("#275ca2", "#9b4358")
GROUPS = ("Pass / Distinction", "Fail / Withdrawn")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def feature_architecture():
    predictors = read_json(DATA / "feature_manifest.json")["feature_columns"]
    architectures = []
    for name in ("risk_classifier.joblib", "xgboost_comparison_model.joblib"):
        model = joblib.load(ROOT / "models" / name)
        if list(model.feature_names_in_) != predictors:
            raise ValueError(f"Predictor order differs for {name}")
        pipeline = model.named_steps["preprocessor"]
        transformers = [item for item in pipeline.transformers_ if item[0] != "remainder"]
        inputs = {
            stage.named_steps["imputer"].strategy: len(columns)
            for _, stage, columns in transformers
        }
        architectures.append({
            "artifact": name,
            "raw": len(predictors),
            "transformed": len(pipeline.get_feature_names_out()),
            "numeric": inputs["median"],
            "categorical": inputs["most_frequent"],
        })

    name = "lstm_risk_classifier.pt"
    checkpoint = torch.load(ROOT / "models" / name, map_location="cpu", weights_only=False)
    with np.load(DATA / "lstm_sequences.npz", allow_pickle=False) as sequences:
        _, weeks, numeric = sequences["X"].shape
        _, mask_weeks, masks = sequences["score_missing_mask"].shape
    # The checked-in sequence builder owns this order. Its emitted manifest is local-only.
    features = SEQUENCE_FEATURES
    if (weeks != mask_weeks or len(features) != numeric or checkpoint["input_size"] != numeric + masks
            or len(checkpoint["feature_mean"]) != numeric or len(checkpoint["feature_std"]) != numeric):
        raise ValueError("Sequence and model metadata differ")
    return {"tabular": architectures, "sequential": {
        "artifact": name, "steps": weeks, "inputs": checkpoint["input_size"],
        "numeric_features": features, "score_missing_indicators": masks,
    }}


def study_design(features, cutoff):
    serving = read_json(REPORTS / "risk_model_metrics.json")
    comparison = read_json(REPORTS / "xgboost_comparison_metrics.json")
    test = features.loc[features.code_presentation == comparison["test_presentation"]]
    test_ids = set(test.id_student)
    def partition(presentations):
        frame = features.loc[features.code_presentation.isin(presentations)]
        return {
            "presentations": presentations, "enrolments": len(frame),
            "test_id_overlap": len(test_ids.intersection(frame.id_student)),
        }
    split = cutoff.set_index("cutoff_day").loc[28]
    majority = int(test.target_at_risk.eq(0).sum())
    return {
        "original_enrolments": int(split.original_enrolments),
        "retained_enrolments": len(features),
        "withdrawal_exclusions": int(split.withdrawal_exclusions),
        "late_registration_exclusions": int(split.late_registration_exclusions),
        "overlapping_exclusions": int(split.overlapping_exclusions),
        "serving_training": partition(serving["training_presentations"]),
        "comparison_training": partition(comparison["training_presentations"]),
        "validation": partition([comparison["validation_presentation"]]),
        "test": {"presentation": comparison["test_presentation"],
                 "enrolments": len(test), "unique_students": len(test_ids)},
        "majority_reference": {"correct": majority, "accuracy": majority / len(test), "balanced_accuracy": 0.5},
    }


def build_figures(source, features, cutoffs, out):
    import matplotlib
    matplotlib.use("Agg")
    from matplotlib import pyplot as plt
    from matplotlib.ticker import FuncFormatter, PercentFormatter

    plt.rcParams.update({
        "font.size": 11, "text.color": "#132843", "axes.labelcolor": "#243d56",
        "axes.titleweight": "bold", "axes.spines.top": False, "axes.spines.right": False,
        "axes.axisbelow": True, "grid.alpha": .23, "figure.dpi": 150,
    })

    def save(fig, filename):
        fig.savefig(out / filename, facecolor="white")
        plt.close(fig)

    weekly = pd.Series(dtype="int64")
    with source.open("studentVle.csv") as handle:
        for chunk in pd.read_csv(handle, usecols=["date", "sum_click"], chunksize=500_000):
            counts = chunk.groupby(chunk.date // 7).sum_click.sum()
            weekly = weekly.add(counts, fill_value=0)
    weekly = weekly.sort_index()
    fig, ax = plt.subplots(figsize=(9, 4), layout="constrained")
    ax.bar(weekly.index, weekly.values, color=np.where(weekly.index < 0, PALETTE[1], PALETTE[0]))
    ax.axvline(3.5, color="#293c50", linestyle="--", label="Day 28 begins week 4")
    ax.set(title="Total recorded VLE clicks across 22 module-presentations",
           xlabel="Course-relative week (week 0 = days 0–6)", ylabel="Recorded clicks (millions)")
    ax.yaxis.set_major_formatter(FuncFormatter(lambda ticks, _: f"{ticks / 1e6:g}"))
    ax.grid(axis="y")
    ax.legend(frameon=False)
    save(fig, "research_02_weekly_clicks.png")

    with source.open("studentInfo.csv") as handle:
        enrolments = pd.read_csv(handle, usecols=["code_module", "code_presentation", "final_result"])
    results = enrolments.final_result.value_counts().reindex(["Pass", "Distinction", "Fail", "Withdrawn"])
    by_presentation = (enrolments.assign(positive=enrolments.final_result.isin(["Fail", "Withdrawn"]))
                       .groupby(["code_module", "code_presentation"]).positive
                       .agg(["mean", "size"]).sort_values("mean"))
    fig, axes = plt.subplots(1, 2, figsize=(11, 6.5), layout="constrained")
    ax, by = axes
    bars = ax.barh(results.index, results.values, color=[PALETTE[0]] * 2 + [PALETTE[1]] * 2)
    ax.bar_label(bars, [f"{count:,}" for count in results], padding=4)
    ax.set(xlabel="Historical enrolments", title="Final recorded outcomes", xlim=(0, results.max() * 1.28))
    ax.invert_yaxis()
    labels = [f"{module} / {term}  (n={count:,})"
              for (module, term), count in by_presentation["size"].items()]
    by.barh(labels, by_presentation["mean"], color=PALETTE[1])
    by.tick_params(axis="y", labelsize=9)
    by.xaxis.set_major_formatter(PercentFormatter(1.0))
    by.set(xlim=(0, 1), title="Fail / Withdrawn by module-presentation")
    by.grid(axis="x")
    fig.suptitle(f"Original OULAD population · {len(enrolments):,} enrolments", fontweight="bold")
    save(fig, "research_04_original_outcomes.png")

    fig, ax = plt.subplots(figsize=(8, 4.5), layout="constrained")
    ax.plot(cutoffs.cutoff_day, cutoffs.pct_eligible_with_recorded_grade, "o-", color=PALETTE[0])
    for row in cutoffs.itertuples():
        ax.annotate(f"{row.pct_eligible_with_recorded_grade:.2f}%",
                    (row.cutoff_day, row.pct_eligible_with_recorded_grade),
                    xytext=(0, 10), textcoords="offset points", ha="center", fontsize=9)
    ax.set(title="V2 assessment availability across eligible cohorts", xlabel="Course day",
           ylabel="Eligible enrolments with a recorded grade", ylim=(0, 100), xticks=cutoffs.cutoff_day)
    ax.yaxis.set_major_formatter(PercentFormatter())
    ax.grid(axis="y")
    save(fig, "research_05_cutoff_v2.png")

    measures = [("vle_clicks_total", "log1p(recorded clicks)"),
                ("vle_active_days", "log1p(recorded VLE days)"),
                ("mean_score", "Mean recorded score / 100")]
    fig, axes = plt.subplots(1, 3, figsize=(11, 4.5), layout="constrained")
    samples = {}
    for ax, (column, label) in zip(axes, measures):
        values = [features.loc[features.target_at_risk == group, column].dropna() for group in (0, 1)]
        samples[column] = [len(group) for group in values]
        transformed = [np.log1p(group) for group in values] if column.startswith("vle") else values
        boxes = ax.boxplot(transformed, showfliers=False, patch_artist=True)
        for box, color in zip(boxes["boxes"], PALETTE):
            box.set(facecolor=color, alpha=.55)
        ax.set_xticks([1, 2], [f"{name}\nn = {len(group):,}" for name, group in zip(GROUPS, values)])
        ax.tick_params(axis="x", labelsize=9)
        ax.set_title(label, fontsize=11)
        ax.grid(axis="y")
    fig.suptitle("Retained day-28 enrolments by eventual historical outcome", fontweight="bold")
    save(fig, "research_07_outcome_distributions.png")
    return samples


def main():
    features = pd.read_csv(DATA / "student_features.csv", usecols=[
        "code_presentation", "id_student", "target_at_risk", "vle_clicks_total", "vle_active_days", "mean_score",
    ])
    cutoffs = pd.read_csv(DATA / "cutoff_diagnostics_v2.csv")
    result = {"architecture": feature_architecture(), "design": study_design(features, cutoffs)}
    with RawSource(ROOT / "data" / "raw") as source:
        result["figure_07_samples"] = build_figures(source, features, cutoffs, REPORTS / "figures")
    (REPORTS / "research_views.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
