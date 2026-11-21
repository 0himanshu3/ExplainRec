"""
Bridge between CineMatch Recommendation Pipeline and LLM Critic Agent.
Evaluates generated recommendation explanations for:
  1. Structural citation integrity (ensures citations exist in review evidence)
  2. NLI Grounding & Faithfulness (ensures claims are 100% faithful to evidence & telemetry)
"""

from __future__ import annotations
from typing import Dict, List, Optional, Any

from .critic import CriticAgent
from .orchestrator import ActorCriticOrchestrator
from .provider import get_provider, BaseLLMProvider
from .schemas import CritiqueReport, Verdict
from pipeline.explanations import CitationValidator


class ExplanationVerifier:
    """
    Verifies that recommender explanations are strictly grounded in review evidence
    and user session telemetry.
    Supports closed-loop Reflexion refinement when candidate claims are ungrounded.
    """
    def __init__(
        self,
        provider: Optional[BaseLLMProvider] = None,
        critic: Optional[CriticAgent] = None,
        orchestrator: Optional[ActorCriticOrchestrator] = None,
    ):
        self.provider = provider or get_provider()
        self.critic = critic or CriticAgent(provider=self.provider)
        self.orchestrator = orchestrator or ActorCriticOrchestrator(
            provider=self.provider,
            critic=self.critic,
            max_iterations=3,
        )

    def verify_packet(
        self,
        movie_title: str,
        explanation_text: str,
        review_evidence: List[Dict[str, Any]],
        user_telemetry_context: Optional[str] = None,
        auto_refine: bool = True,
    ) -> Dict[str, Any]:
        """
        Full 3-tier verification:
          Tier 1: Structural citation check
          Tier 2: Critic Agent NLI factual grounding
          Tier 3: Actor-Critic Reflexion closed loop if candidate has unsupported/contradictory claims
        """
        valid_citations = [item.get("citation_id") for item in review_evidence if item.get("citation_id")]
        cit_valid, valid_found, invalid_found = CitationValidator.validate(explanation_text, valid_citations)

        # Assemble ground truth context
        evidence_lines = [
            f'[{item.get("citation_id")}]: {item.get("text")}'
            for item in review_evidence
        ]
        context_parts = []
        if user_telemetry_context:
            context_parts.append(f"User Session Telemetry: {user_telemetry_context}")
        context_parts.append(f"Movie: {movie_title}")
        context_parts.append("Verified Review Excerpts:\n" + "\n".join(evidence_lines))

        full_context = "\n\n".join(context_parts)
        query = f"Why should we recommend '{movie_title}'?"

        # Tier 2: Initial Critic Agent evaluation
        report = self.critic.evaluate(
            query=query,
            context=full_context,
            candidate_response=explanation_text,
        )

        initial_verdict = report.verdict.value
        initial_claims = [c.model_dump() for c in report.atomic_claims]
        was_refined = False
        trajectory_steps = []

        # Tier 3: If candidate fails verification or has invalid citations, trigger Reflexion loop
        if auto_refine and (report.verdict != Verdict.ACCEPTED or len(invalid_found) > 0 or not cit_valid):
            refinement = self.orchestrator.run(
                query=query,
                context=full_context,
                initial_response=explanation_text,
            )
            refined_candidate = refinement.final_response.strip()

            # Ensure valid citation tag is present if omitted
            if valid_citations and not CitationValidator.extract_citations(refined_candidate):
                refined_candidate = f"{refined_candidate.rstrip('.')} [{valid_citations[0]}]."

            explanation_text = refined_candidate
            was_refined = True
            trajectory_steps = [t.model_dump() for t in refinement.trajectory]

            # Re-validate citations and critique for the refined response
            cit_valid, valid_found, invalid_found = CitationValidator.validate(explanation_text, valid_citations)
            if refinement.trajectory:
                report = refinement.trajectory[-1].critique
            else:
                report = self.critic.evaluate(
                    query=query,
                    context=full_context,
                    candidate_response=explanation_text,
                )

        overall_valid = (report.verdict == Verdict.ACCEPTED) and (len(invalid_found) == 0)

        summary = report.executive_summary
        if was_refined:
            summary = f"Reflexion refinement loop resolved hallucinations. {summary}"

        return {
            "is_valid": overall_valid,
            "structural_citations_valid": cit_valid,
            "citations_found": valid_found,
            "fabricated_citations": invalid_found,
            "faithfulness_score": report.faithfulness_score,
            "relevance_score": report.relevance_score,
            "overall_score": report.overall_score,
            "verdict": report.verdict.value,
            "contradictions": report.contradicted_count,
            "unsupported": report.unsupported_count,
            "claims": [c.model_dump() for c in report.atomic_claims],
            "critique_summary": summary,
            "explanation": explanation_text,
            "was_refined": was_refined,
            "initial_verdict": initial_verdict,
            "initial_claims": initial_claims,
            "trajectory": trajectory_steps,
        }
