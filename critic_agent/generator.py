"""
Generator Agent (Actor) implementation.
Handles both initial context-grounded response synthesis and targeted revision based on Critic feedback.
"""

from __future__ import annotations
from typing import Optional

from .schemas import CritiqueReport
from .prompts import (
    GENERATOR_INITIAL_SYSTEM_PROMPT,
    GENERATOR_INITIAL_USER_TEMPLATE,
    REFINER_SYSTEM_PROMPT,
    REFINER_USER_TEMPLATE,
)
from .provider import BaseLLMProvider, get_provider


class GeneratorAgent:
    """
    Generator (Actor) that produces answers and iteratively refines them
    using targeted critique feedback.
    """
    
    def __init__(self, provider: Optional[BaseLLMProvider] = None):
        self.provider = provider or get_provider()
    
    def generate(self, query: str, context: str) -> str:
        """Synthesize an initial answer grounded in the reference context."""
        prompt = GENERATOR_INITIAL_USER_TEMPLATE.format(
            query=query.strip(),
            context=context.strip(),
        )
        return self.provider.generate_text(
            prompt=prompt,
            system_prompt=GENERATOR_INITIAL_SYSTEM_PROMPT,
        )
    
    def refine(
        self, 
        query: str, 
        context: str, 
        previous_response: str, 
        critique: CritiqueReport
    ) -> str:
        """
        Produce a revised, corrected response based on the Critic's diagnosis.
        """
        # Format problematic claims for generator guidance
        problematic_items = []
        for c in critique.atomic_claims:
            if c.status.value in ("CONTRADICTED", "UNSUPPORTED"):
                quote_part = f" (Context Quote: '{c.evidence_quote}')" if c.evidence_quote else ""
                problematic_items.append(
                    f"- [{c.status.value}] Claim #{c.claim_id}: \"{c.statement}\"\n"
                    f"  Reason: {c.reasoning}{quote_part}\n"
                    f"  Instruction: {c.suggested_fix or 'Remove this claim.'}"
                )
        
        problematic_str = "\n".join(problematic_items) if problematic_items else "None specified."
        feedback_str = "\n".join(f"{i+1}. {fb}" for i, fb in enumerate(critique.actionable_feedback))
        
        prompt = REFINER_USER_TEMPLATE.format(
            query=query.strip(),
            context=context.strip(),
            previous_response=previous_response.strip(),
            summary=critique.executive_summary,
            score=critique.overall_score,
            faithfulness=critique.faithfulness_score,
            contradictions=critique.contradicted_count,
            problematic_claims=problematic_str,
            feedback=feedback_str,
        )
        
        return self.provider.generate_text(
            prompt=prompt,
            system_prompt=REFINER_SYSTEM_PROMPT,
        )
