"""
Critic Agent implementation.
Evaluates candidate LLM responses against provided reference context.
Extracts atomic claims, checks NLI grounding, computes mathematical calibration, and generates actionable feedback.
"""

from __future__ import annotations
import logging
from typing import Optional

from .schemas import CritiqueReport, Verdict
from .prompts import CRITIC_SYSTEM_PROMPT, CRITIC_USER_TEMPLATE
from .provider import BaseLLMProvider, get_provider

logger = logging.getLogger("CriticAgent")


class CriticAgent:
    """
    Intelligent Critic Agent that judges LLM response correctness and faithfulness.
    """
    
    def __init__(self, provider: Optional[BaseLLMProvider] = None):
        self.provider = provider or get_provider()
    
    def evaluate(self, query: str, context: str, candidate_response: str) -> CritiqueReport:
        """
        Critique a candidate response against the reference context and user query.
        
        Args:
            query: The user's input question.
            context: Ground-truth reference text / retrieved RAG documents.
            candidate_response: The response to be audited.
            
        Returns:
            CritiqueReport: Structured evaluation with atomic claims, scores, and verdict.
        """
        user_prompt = CRITIC_USER_TEMPLATE.format(
            query=query.strip(),
            context=context.strip(),
            candidate_response=candidate_response.strip(),
        )
        
        # Invoke LLM with structured schema validation
        report: CritiqueReport = self.provider.generate_structured(
            prompt=user_prompt,
            schema=CritiqueReport,
            system_prompt=CRITIC_SYSTEM_PROMPT,
        )
        
        # Enforce mathematical integrity on returned scores
        report = self._recalibrate_report(report)
        return report
    
    def _recalibrate_report(self, report: CritiqueReport) -> CritiqueReport:
        """
        Ensure internal mathematical consistency between claim counts,
        proportions, faithfulness scores, and verdicts.
        """
        claims = report.atomic_claims
        total = len(claims)
        
        if total > 0:
            supp = sum(1 for c in claims if c.status.value == "SUPPORTED")
            contra = sum(1 for c in claims if c.status.value == "CONTRADICTED")
            unsupp = sum(1 for c in claims if c.status.value == "UNSUPPORTED")
            
            report.total_claims = total
            report.supported_count = supp
            report.contradicted_count = contra
            report.unsupported_count = unsupp
            
            # Recalculate deterministic faithfulness
            report.faithfulness_score = round(supp / total, 3)
            
            # Recalculate overall score with contradiction penalty
            base_score = (report.faithfulness_score * 0.7) + (report.relevance_score * 0.3)
            penalty = contra * 0.25
            report.overall_score = round(max(0.0, min(1.0, base_score - penalty)), 3)
            
            # Ensure verdict aligns with threshold logic
            if report.faithfulness_score >= 0.95 and contra == 0 and report.relevance_score >= 0.8:
                report.verdict = Verdict.ACCEPTED
            elif report.faithfulness_score < 0.35 or report.relevance_score < 0.35 or contra >= 2:
                report.verdict = Verdict.REJECTED
            else:
                report.verdict = Verdict.NEEDS_REVISION
        else:
            # Handle empty claim edge case (e.g., blank or filler response)
            report.total_claims = 0
            report.supported_count = 0
            report.contradicted_count = 0
            report.unsupported_count = 0
            report.faithfulness_score = 0.0
            report.overall_score = 0.0
            report.verdict = Verdict.REJECTED
            report.actionable_feedback.append("Response contained no verifiable factual statements.")
        
        return report
