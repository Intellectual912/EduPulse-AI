"""Diagnostic question service for VTU BCS502 Computer Networks."""

import json
import os
from collections import Counter
from pathlib import Path
from threading import Lock
from uuid import uuid4
from dataclasses import asdict, dataclass

from src.cn_knowledge_tracing import ConceptMasteryTracker


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.environ.get("EDUPULSE_CN_RESOURCES_DIR") or PROJECT_ROOT / "data" / "processed")
CONCEPT_CATALOG_PATH = DATA_DIR / "cn_concept_catalog.json"
QUESTION_BANK_PATH = DATA_DIR / "cn_diagnostic_questions.json"
MINIMUM_ATTEMPTS = 2
MASTERY_THRESHOLD = 0.70
MAX_COACHING_STEPS = 5
STUDY_ACTIVITY_MINUTES = {"study": 15, "assessment": 10, "reinforcement": 10, "review": 10}


class PracticeConceptNotFound(LookupError):
    pass


class PracticeConflict(ValueError):
    pass


class PracticeBusy(PracticeConflict):
    pass


@dataclass
class GuidedProgress:
    initial_option: str | None = None
    reasoning: str = ""
    revision: int = 0
    hints_used: int = 0


REASONING_HINTS = (
    "Identify the condition or relationship the question asks about. Name the principle you would use before comparing the choices.",
    "Compare your first choice with the strongest alternative. Try a small example where they predict different outcomes. Which outcome fits the question's conditions?",
)


class CNDiagnosticService:
    """Connect Computer Networks diagnostic questions with BKT tracking."""

    def __init__(self, module=None):
        with CONCEPT_CATALOG_PATH.open(encoding="utf-8-sig") as file:
            concept_data = json.load(file)

        with QUESTION_BANK_PATH.open(encoding="utf-8-sig") as file:
            question_data = json.load(file)

        self.concepts = {
            item["concept_id"]: item
            for item in concept_data["concepts"]
        }

        questions = question_data["questions"]
        self._questions = {question["question_id"]: question for question in questions}

        if len(self._questions) != len(questions):
            raise ValueError("Duplicate question IDs found.")

        for question in questions:
            if question["concept_id"] not in self.concepts:
                raise ValueError(
                    f"Unknown concept: {question['concept_id']}"
                )

            if question["correct_option"] not in question["options"]:
                raise ValueError(
                    f"Invalid answer key: {question['question_id']}"
                )

        self._concept_scope = {
            concept_id for concept_id, concept in self.concepts.items()
            if module is None or concept["module"] == module
        }
        self._session_questions = {
            question_id: question for question_id, question in self._questions.items()
            if question["concept_id"] in self._concept_scope
        }
        self._available_questions = Counter(question["concept_id"] for question in questions)
        self._attempted_questions = set()
        self._answer_retries = {}
        self._tracker = ConceptMasteryTracker()
        self._lock = Lock()
        self._practice_lock = Lock()
        self._practice_item = None

    def get_questions(self, module=None):
        """Return questions without revealing their correct answers."""

        results = []

        for question in self._session_questions.values():
            concept = self.concepts[question["concept_id"]]

            if module is not None and concept["module"] != module:
                continue

            results.append({
                "question_id": question["question_id"],
                "concept_id": question["concept_id"],
                "concept_name": concept["concept_name"],
                "question": question["question"],
                "options": question["options"],
            })

        return results

    def get_module_inventory(self):
        """Count the assessed concepts and available questions by module."""
        concepts = Counter()
        questions = Counter()
        for concept_id in self._concept_scope:
            count = self._available_questions[concept_id]
            if count:
                module = self.concepts[concept_id]["module"]
                concepts[module] += 1
                questions[module] += count

        return [
            {"module": module, "concept_count": concepts[module], "question_count": questions[module]}
            for module in sorted(questions)
        ]

    def submit_answer(self, question_id, selected_option, *, retry_token=None):
        """Evaluate an answer and update the associated concept mastery."""

        if question_id not in self._questions:
            raise ValueError("Question ID not found.")

        question = self._session_questions.get(question_id)
        if question is None:
            raise ValueError("Question is outside this diagnostic session's scope.")

        if selected_option not in question["options"]:
            raise ValueError("Invalid answer option.")

        correct = selected_option == question["correct_option"]
        concept_id = question["concept_id"]

        with self._lock:
            if question_id in self._attempted_questions:
                cached = self._answer_retries.get(question_id)
                if retry_token is not None and cached and cached[:2] == (retry_token, selected_option):
                    return cached[2].copy()
                raise ValueError("Question has already been attempted.")
            mastery = self._tracker.update(concept_id, correct)
            self._attempted_questions.add(question_id)
            result = {
                "question_id": question_id,
                "concept_id": concept_id,
                "correct": correct,
                "correct_option": question["correct_option"],
                "explanation": question["explanation"],
                "mastery": mastery,
                "mastery_percentage": round(mastery * 100, 2),
                "evidence_revision": len(self._attempted_questions),
            }
            if retry_token is not None:
                self._answer_retries[question_id] = (retry_token, selected_option, result)
            return result.copy()

    def _concept_progress(self):
        """Take a consistent snapshot, including prerequisite concepts in other modules."""
        with self._lock:
            attempts = Counter(
                self._questions[question_id]["concept_id"]
                for question_id in self._attempted_questions
            )
            mastery = {
                concept_id: self._tracker.get_mastery(concept_id)
                for concept_id in self.concepts
            }

        return {
            concept_id: {
                "concept_id": concept_id,
                "concept_name": concept["concept_name"],
                "module": concept["module"],
                "mastery": mastery[concept_id],
                "mastery_percentage": round(mastery[concept_id] * 100, 2),
                "questions_attempted": attempts[concept_id],
                "remaining_questions": self._available_questions[concept_id] - attempts[concept_id],
            }
            for concept_id, concept in self.concepts.items()
        }

    def _mastery_report(self, progress):
        return [row for concept_id, row in progress.items() if concept_id in self._concept_scope]

    def get_mastery_report(self):
        """Return the current mastery estimate for each in-scope concept."""
        return self._mastery_report(self._concept_progress())

    def get_prerequisite_report(self):
        """Assess prerequisite readiness and recommend learning actions."""
        return self._prerequisite_report(self._concept_progress())

    def get_reports(self):
        """Return mastery, readiness, and coaching from the same observations."""
        progress = self._concept_progress()
        mastery = self._mastery_report(progress)
        prerequisites = self._prerequisite_report(progress)
        return {
            "mastery_report": mastery,
            "prerequisite_report": prerequisites,
            "coaching_recommendations": self._coaching_recommendations(progress, mastery, prerequisites),
            "evidence_revision": sum(concept["questions_attempted"] for concept in mastery),
            "criteria": {"minimum_attempts": MINIMUM_ATTEMPTS, "mastery_threshold": MASTERY_THRESHOLD},
            "bkt_parameters": asdict(self._tracker.parameters),
        }

    @staticmethod
    def _evidence_status(concept):
        if concept["questions_attempted"] < MINIMUM_ATTEMPTS:
            return "Insufficient evidence"
        if concept["mastery"] < MASTERY_THRESHOLD:
            return "Needs attention"
        return "Ready"

    def _assessment_recommendation(self, prerequisite, in_scope):
        name = prerequisite["concept_name"]
        remaining = prerequisite["remaining_questions"]
        limitation = (" The current question bank has too few items to establish readiness."
                      if remaining + prerequisite["questions_attempted"] < MINIMUM_ATTEMPTS else "")
        if in_scope:
            if not remaining:
                return f"No unused diagnostic questions on {name} remain in this session."
            return f"Answer an unused diagnostic question on {name} in this session." + limitation

        module = prerequisite["module"]
        return (
            f"Assess {name} in a Module {module} diagnostic. "
            "Answers in another session do not update this session. "
            "A combined readiness estimate requires an all-module session." + limitation
        )

    def _prerequisite_report(self, progress, scope=None):
        report = []
        if scope is None:
            scope = self._concept_scope

        for concept_id, concept in self.concepts.items():
            if concept_id not in scope:
                continue

            prerequisite_results = []
            missing_evidence = []
            needs_review = []

            for prerequisite_id in concept["prerequisite_concept_ids"]:
                prerequisite = progress[prerequisite_id]
                name = prerequisite["concept_name"]
                in_scope = prerequisite_id in self._concept_scope
                status = self._evidence_status(prerequisite)
                if status == "Insufficient evidence":
                    missing_evidence.append(self._assessment_recommendation(prerequisite, in_scope))
                elif status == "Needs attention":
                    needs_review.append(name)

                prerequisite_results.append({
                    "concept_id": prerequisite_id,
                    "concept_name": name,
                    "module": prerequisite["module"],
                    "in_session_scope": in_scope,
                    "mastery_percentage": prerequisite["mastery_percentage"],
                    "questions_attempted": prerequisite["questions_attempted"],
                    "status": status,
                })

            if not prerequisite_results:
                readiness = "No prerequisites"
                recommendation = "Start learning this concept."
            elif missing_evidence or needs_review:
                readiness = "Insufficient evidence" if missing_evidence else "Needs attention"
                actions = missing_evidence
                if needs_review:
                    actions.append(
                        "Review these prerequisite concepts: " + ", ".join(needs_review) + "."
                    )
                recommendation = " ".join(actions)
            else:
                readiness = "Ready"
                recommendation = (
                    "Prerequisites meet the demonstration readiness "
                    "criteria. Proceed to this concept."
                )

            report.append({
                "concept_id": concept_id,
                "concept_name": concept["concept_name"],
                "readiness": readiness,
                "prerequisites": prerequisite_results,
                "recommendation": recommendation,
            })

        return report

    def _coaching_recommendations(self, progress, mastery, prerequisite_report):
        ready = {row["concept_id"] for row in prerequisite_report if row["readiness"] in {"Ready", "No prerequisites"}}
        steps = [step for step in self._ranked_coaching_steps(progress, mastery, prerequisite_report)
                 if step["kind"] == "assessment" or step["concept_id"] in ready]
        # The compact coaching report includes at most one reinforcement suggestion.
        practice = next((step for step in steps if step["kind"] == "reinforcement"), None)
        recommendations = [step for step in steps if step["kind"] != "reinforcement"]
        if practice is not None:
            recommendations.append(practice)
        return recommendations[:MAX_COACHING_STEPS]

    def _ranked_coaching_steps(self, progress, mastery, prerequisite_report):
        prerequisite_review = {}
        prerequisite_assessment = {}
        concept_review = {}
        concept_assessment = {}
        reinforcement = {}
        readiness = {row["concept_id"]: row["readiness"] for row in prerequisite_report}

        for row in prerequisite_report:
            for prerequisite in row["prerequisites"]:
                concept = progress[prerequisite["concept_id"]]
                concept_id = concept["concept_id"]
                dependent = row["concept_name"]
                if prerequisite["status"] == "Needs attention" and concept_id not in prerequisite_review:
                    prerequisite_review[concept_id] = self._coaching_step(concept, "study", dependent)
                elif (prerequisite["status"] == "Insufficient evidence" and concept["remaining_questions"]
                      and concept_id not in prerequisite_assessment):
                    prerequisite_assessment[concept_id] = self._coaching_step(concept, "assessment", dependent)

        for concept in mastery:
            concept_id = concept["concept_id"]
            status = self._evidence_status(concept)
            if status == "Needs attention":
                concept_review[concept_id] = self._coaching_step(concept, "study")
            elif status == "Insufficient evidence":
                if concept["remaining_questions"]:
                    concept_assessment[concept_id] = self._coaching_step(concept, "assessment")
                else:
                    concept_review[concept_id] = self._coaching_step(concept, "review")
            elif readiness[concept_id] in {"No prerequisites", "Ready"}:
                reinforcement[concept_id] = self._coaching_step(concept, "reinforcement")

        # Set each target only once so its highest-priority rationale is retained.
        ranked = {}
        for group in (prerequisite_review, prerequisite_assessment, concept_review,
                      concept_assessment, reinforcement):
            for concept_id, step in group.items():
                ranked.setdefault(concept_id, step)
        # One-item concepts can yield provisional evidence. Reserve these lower-value
        # activities until work capable of establishing readiness has been considered.
        return sorted(ranked.values(), key=lambda step: (
            step["kind"] == "assessment" and self._available_questions[step["concept_id"]] < MINIMUM_ATTEMPTS
        ))

    def get_study_plan(self, study_date, available_minutes):
        """Allocate ranked activities against one read-only evidence snapshot."""
        progress = self._concept_progress()
        mastery = self._mastery_report(progress)
        planning_scope = set(self._concept_scope)
        pending = list(planning_scope)
        while pending:
            for prerequisite in self.concepts[pending.pop()]["prerequisite_concept_ids"]:
                if prerequisite not in planning_scope and self._evidence_status(progress[prerequisite]) != "Ready":
                    planning_scope.add(prerequisite)
                    pending.append(prerequisite)

        prerequisites = self._prerequisite_report(progress, planning_scope)
        blockers = {
            row["concept_id"]: [item for item in row["prerequisites"] if item["status"] != "Ready"]
            for row in prerequisites
        }
        remaining = available_minutes
        activities = []
        deferred = []
        for step in self._ranked_coaching_steps(progress, mastery, prerequisites):
            concept_id = step["concept_id"]
            kind = step["kind"]
            in_scope = concept_id in self._concept_scope
            blocked_by = blockers[concept_id]
            if kind == "assessment" and not in_scope:
                reason_code = "different_session"
                reason = step["action"]
            elif kind != "assessment" and blocked_by:
                reason_code = "prerequisites"
                needs = ", ".join(
                    f"{item['concept_name']} (Module {item['module']}: {item['status'].lower()})"
                    for item in blocked_by
                )
                reason = f"Wait for prerequisite evidence to meet the readiness criteria: {needs}."
            else:
                minutes = STUDY_ACTIVITY_MINUTES[kind]
                if minutes <= remaining:
                    activities.append({**step, "minutes": minutes, "in_session_scope": in_scope})
                    remaining -= minutes
                    continue
                reason_code = "time_budget"
                reason = f"This {minutes}-minute activity did not fit the remaining {remaining}-minute budget at its priority."

            details = {key: step[key] for key in ("concept_id", "concept_name", "module", "kind")}
            deferred.append({**details, "reason": reason, "reason_code": reason_code})

        return {
            "study_date": study_date,
            "available_minutes": available_minutes,
            "allocated_minutes": available_minutes - remaining,
            "remaining_minutes": remaining,
            "evidence_revision": sum(concept["questions_attempted"] for concept in mastery),
            "activities": activities,
            "deferred": deferred,
        }

    def create_practice(self, concept_id, module, *, guided=False):
        concept = self.concepts.get(concept_id)
        if concept_id not in self._concept_scope or concept["module"] != module:
            raise PracticeConceptNotFound("This concept is not in the diagnostic session's scope.")

        if not self._practice_lock.acquire(blocking=False):
            raise PracticeBusy("A practice request is already in progress.")
        try:
            from src.cn_practice import generate_practice

            result = generate_practice(concept)
            if result["status"] != "ready":
                return result

            public = {key: result[key] for key in ("status", "question", "options", "verification_status")}
            public.update(item_id=uuid4(), concept_id=concept_id, concept_name=concept["concept_name"], module=module)
            progress = GuidedProgress() if guided else None
            if progress is not None:
                public.update(mode="guided", stage="predict", revision=progress.revision)
            self._practice_item = (public["item_id"], result, progress)
            return public
        finally:
            self._practice_lock.release()

    def check_practice_answer(self, item_id, selected_option):
        if not self._practice_lock.acquire(blocking=False):
            raise PracticeBusy("A practice request is already in progress.")
        try:
            item, progress = self._active_practice(item_id)
            if progress is not None:
                raise PracticeConflict("Use the guided actions to complete this exercise.")
            self._practice_item = None
            return self._practice_feedback(item_id, item, selected_option)
        finally:
            self._practice_lock.release()

    def _active_practice(self, item_id):
        if self._practice_item is None or self._practice_item[0] != item_id:
            raise PracticeConflict("This practice question was already checked or is no longer active.")
        return self._practice_item[1:]

    @staticmethod
    def _practice_feedback(item_id, item, selected_option):
        return {
            "item_id": item_id,
            "correct": selected_option == item["correct_option"],
            "correct_option": item["correct_option"],
            "explanation": item["explanation"],
            "learning_objective": item["learning_objective"],
            "sources": item["sources"],
            "verification_status": item["verification_status"],
        }

    def advance_guided_practice(self, item_id, action, revision, *, selected_option=None, reasoning=""):
        if not self._practice_lock.acquire(blocking=False):
            raise PracticeBusy("A practice request is already in progress.")
        try:
            item, progress = self._active_practice(item_id)
            if progress is None or revision != progress.revision:
                raise PracticeConflict("This guided exercise or step is no longer active.")
            next_state = {"item_id": item_id, "stage": "reconsider", "revision": revision + 1}
            if action == "predict" and progress.initial_option is None:
                progress.initial_option = selected_option
                progress.reasoning = reasoning
            elif action == "hint" and progress.initial_option is not None and progress.hints_used < len(REASONING_HINTS):
                hint = REASONING_HINTS[progress.hints_used]
                progress.hints_used += 1
                next_state["hint"] = {"text": hint, "kind": "general_reasoning", "level": progress.hints_used}
            elif action == "reveal" and progress.initial_option is not None:
                self._practice_item = None
                return {
                    **next_state,
                    **self._practice_feedback(item_id, item, selected_option),
                    "stage": "complete",
                    "initial_option": progress.initial_option,
                    "selected_option": selected_option,
                    "hints_used": progress.hints_used,
                    "reasoning": reasoning,
                    "initial_reasoning": progress.reasoning,
                }
            else:
                raise PracticeConflict("This action is not available at the current guided step.")
            progress.revision += 1
            next_state["hints_remaining"] = len(REASONING_HINTS) - progress.hints_used
            return next_state
        finally:
            self._practice_lock.release()

    def _coaching_step(self, concept, kind, dependent=None):
        concept_id = concept["concept_id"]
        name = concept["concept_name"]
        attempts = concept["questions_attempted"]
        estimate = concept["mastery_percentage"]
        threshold = MASTERY_THRESHOLD * 100
        step = {
            "concept_id": concept_id,
            "concept_name": name,
            "module": concept["module"],
            "kind": kind,
            "in_session_scope": concept_id in self._concept_scope,
        }
        if kind == "assessment":
            attempt_label = "attempt" if attempts == 1 else "attempts"
            step["reason"] = (
                f"{attempts} {attempt_label} in this session. "
                f"At least {MINIMUM_ATTEMPTS} are needed for an assessment-based recommendation."
            )
            step["action"] = self._assessment_recommendation(concept, concept_id in self._concept_scope)
            step["remaining_questions"] = concept["remaining_questions"]
        elif kind == "study":
            topic = f"{name} as a prerequisite for {dependent}" if dependent else name
            step["reason"] = (
                f"{estimate:g}% estimated mastery after {attempts} attempts, "
                f"below the {threshold:g}% study threshold."
            )
            step["prompt"] = (
                f"Guide me through {topic} in Computer Networks. Start with a question that "
                "asks me to make a prediction, then use one short worked example. Finish with "
                "a new self-check question and leave its solution for me to attempt."
            )
        elif kind == "review":
            step["reason"] = "No unused diagnostic items remain for this concept. The current evidence still falls short of the readiness criterion."
            step["prompt"] = (
                f"Review {name} in Computer Networks using one worked example and a self-check. "
                "Ask me to explain my reasoning before revealing the self-check solution."
            )
        else:
            step["reason"] = (
                f"{estimate:g}% estimated mastery after {attempts} attempts meets the "
                f"{threshold:g}% threshold. Try applying the concept in a new situation."
            )
            step["prompt"] = (
                f"Give me one Computer Networks self-check question about {name} using a new "
                "example. Ask me to justify my reasoning, offer one short hint, and leave "
                "the solution for me to attempt."
            )
        if dependent:
            step["reason"] = f"Prerequisite for {dependent}. " + step["reason"]
        return step
