import json
from collections import Counter
from graphlib import TopologicalSorter

import pytest

from src.cn_diagnostic_service import (
    CONCEPT_CATALOG_PATH,
    MINIMUM_ATTEMPTS,
    QUESTION_BANK_PATH,
    CNDiagnosticService,
)


@pytest.fixture(scope="module")
def coverage_files():
    concepts = json.loads(CONCEPT_CATALOG_PATH.read_text(encoding="utf-8-sig"))["concepts"]
    questions = json.loads(QUESTION_BANK_PATH.read_text(encoding="utf-8-sig"))["questions"]
    return concepts, questions


def test_service_loads_the_installed_questions_and_concepts(coverage_files):
    service = CNDiagnosticService()
    concepts, questions = coverage_files
    scope = {concept["concept_id"]: concept["module"] for concept in concepts}
    module_questions = Counter(scope[question["concept_id"]] for question in questions)
    module_concepts = Counter(scope.values())

    assert set(module_questions) == {1, 2, 3, 4, 5}
    assert len(service.get_questions()) == len(questions)
    assert len(service.get_mastery_report()) == len(concepts)
    assert service.get_module_inventory() == [
        {"module": module, "question_count": module_questions[module],
         "concept_count": module_concepts[module]}
        for module in sorted(module_questions)
    ]
    for module, count in module_questions.items():
        scoped = CNDiagnosticService(module=module)
        assert len(scoped.get_questions()) == count
        assert {row["module"] for row in scoped.get_mastery_report()} == {module}


def test_questions_do_not_reveal_correct_answers():
    service = CNDiagnosticService()

    for question in service.get_questions():
        assert {"correct_option", "explanation", "source_references"}.isdisjoint(question)


def test_correct_answer_increases_mastery():
    service = CNDiagnosticService()

    result = service.submit_answer("CN_Q001", "A")

    assert result["correct"] is True
    assert result["mastery_percentage"] == 60.0


def test_incorrect_answer_decreases_mastery():
    service = CNDiagnosticService()

    result = service.submit_answer("CN_Q001", "B")

    assert result["correct"] is False
    assert result["mastery_percentage"] < 20.0


def test_mastery_report_records_attempt():
    service = CNDiagnosticService()

    service.submit_answer("CN_Q001", "A")

    report = service.get_mastery_report()

    row = next(item for item in report if item["concept_id"] == "CN_M1_DATA_COMMUNICATION")
    assert row["questions_attempted"] == 1


def test_unknown_question_is_rejected():
    service = CNDiagnosticService()

    with pytest.raises(ValueError):
        service.submit_answer("INVALID_ID", "A")


def test_invalid_option_is_rejected():
    service = CNDiagnosticService()

    with pytest.raises(ValueError):
        service.submit_answer("CN_Q001", "Z")

def test_duplicate_question_attempt_is_rejected():
    service = CNDiagnosticService()

    service.submit_answer("CN_Q001", "A")

    with pytest.raises(ValueError, match="already been attempted"):
        service.submit_answer("CN_Q001", "B")

def test_module_2_preserves_all_original_items():
    service = CNDiagnosticService()
    question_ids = {question["question_id"] for question in service.get_questions(module=2)}
    assert {f"CN_Q{number:03}" for number in range(22, 54)} <= question_ids


def test_bank_ids_options_and_concept_coverage(coverage_files):
    concepts, questions = coverage_files
    concept_ids = {concept["concept_id"] for concept in concepts}
    question_ids = {question["question_id"] for question in questions}
    coverage = Counter(question["concept_id"] for question in questions)

    assert len(concept_ids) == len(concepts)
    assert len(question_ids) == len(questions)
    assert set(coverage) == concept_ids
    assert all(count >= MINIMUM_ATTEMPTS for count in coverage.values())
    for question in questions:
        options = question["options"]
        assert set(options) == {"A", "B", "C", "D"}
        assert len(set(options.values())) == len(options)
        assert all(value.strip() for value in options.values())
        assert question["correct_option"] in options
        assert question["question"].strip() and question["explanation"].strip()


def test_bank_prerequisites_reference_known_concepts_and_have_no_cycles(coverage_files):
    concepts, _ = coverage_files
    graph = {concept["concept_id"]: concept["prerequisite_concept_ids"] for concept in concepts}
    assert all(set(prerequisites) <= graph.keys() for prerequisites in graph.values())
    assert all(len(set(prerequisites)) == len(prerequisites) for prerequisites in graph.values())
    assert set(TopologicalSorter(graph).static_order()) == graph.keys()


def test_bank_marks_all_items_and_mappings_as_draft(coverage_files):
    concepts, questions = coverage_files
    assert all(item["verified_by_faculty"] is False for item in concepts + questions)


def test_packet_switching_foundations_and_network_layer_evidence_are_separate(coverage_files):
    concepts, questions = coverage_files
    catalog = {concept["concept_id"]: concept for concept in concepts}
    mapping = {question["question_id"]: question["concept_id"] for question in questions}
    assert mapping["CN_Q007"] == mapping["CN_Q020"] == "CN_M1_SWITCHING"
    assert mapping["CN_Q021"] == "CN_M3_PACKET_SWITCHING"
    assert catalog["CN_M1_SWITCHING"]["module"] == 1
    assert catalog["CN_M3_PACKET_SWITCHING"]["module"] == 3
    assert "CN_M1_SWITCHING" in catalog["CN_M3_PACKET_SWITCHING"]["prerequisite_concept_ids"]

