"""
Actor-Critic Orchestrator.
Manages the closed-loop refinement cycle: Generator (Actor) <-> Critic.
Monitors stopping criteria, tracks trajectory history, and guarantees verified output.
"""

from __future__ import annotations
import logging
from typing import Optional, Callable

from .schemas import (
    CritiqueReport,
    TrajectoryStep,
    RefinementResult,
    Verdict,
)
from .critic import CriticAgent
from .generator import GeneratorAgent
from .provider import BaseLLMProvider, get_provider

logger = logging.getLogger("ActorCriticOrchestrator")


class ActorCriticOrchestrator:
    """
    Coordinates the iterative loop between Generator (Actor) and Critic.
    """
    
    def __init__(
        self,
        provider: Optional[BaseLLMProvider] = None,
        critic: Optional[CriticAgent] = None,
        generator: Optional[GeneratorAgent] = None,
        max_iterations: int = 3,
        faithfulness_threshold: float = 0.95,
        stop_on_accept: bool = True,
    ):
        self.provider = provider or get_provider()
        self.critic = critic or CriticAgent(provider=self.provider)
        self.generator = generator or GeneratorAgent(provider=self.provider)
        self.max_iterations = max_iterations
        self.faithfulness_threshold = faithfulness_threshold
        self.stop_on_accept = stop_on_accept
    
    def run(
        self,
        query: str,
        context: str,
        initial_response: Optional[str] = None,
        on_step_callback: Optional[Callable[[TrajectoryStep], None]] = None,
    ) -> RefinementResult:
        """
        Execute the Actor-Critic refinement loop.
        
        Args:
            query: User's question.
            context: Ground-truth reference context.
            initial_response: Optional pre-existing response to judge and refine.
                              If None, the Generator will produce the initial draft.
            on_step_callback: Optional callback invoked after each iteration step.
            
        Returns:
            RefinementResult containing full trajectory, final text, scores, and status.
        """
        # Step 1: Initial Response
        if initial_response and initial_response.strip():
            candidate = initial_response.strip()
            first_response = candidate
        else:
            candidate = self.generator.generate(query=query, context=context)
            first_response = candidate
        
        trajectory = []
        converged = False
        final_critique: Optional[CritiqueReport] = None
        
        for iteration in range(1, self.max_iterations + 1):
            # Step 2: Critic evaluation
            critique = self.critic.evaluate(
                query=query,
                context=context,
                candidate_response=candidate,
            )
            final_critique = critique
            
            # Step 3: Check convergence criteria
            is_accepted = (critique.verdict == Verdict.ACCEPTED) or (
                critique.faithfulness_score >= self.faithfulness_threshold
                and critique.contradicted_count == 0
                and critique.relevance_score >= 0.80
            )
            
            step = TrajectoryStep(
                iteration=iteration,
                candidate_response=candidate,
                critique=critique,
                was_revised=not is_accepted and (iteration < self.max_iterations),
            )
            trajectory.append(step)
            
            if on_step_callback:
                on_step_callback(step)
            
            if is_accepted and self.stop_on_accept:
                converged = True
                break
            
            # Step 4: Refine if not converged and within max_iterations
            if iteration < self.max_iterations:
                candidate = self.generator.refine(
                    query=query,
                    context=context,
                    previous_response=candidate,
                    critique=critique,
                )
        
        return RefinementResult(
            query=query,
            context=context,
            initial_response=first_response,
            final_response=candidate,
            trajectory=trajectory,
            total_iterations=len(trajectory),
            converged=converged,
            final_score=final_critique.overall_score if final_critique else 0.0,
        )
