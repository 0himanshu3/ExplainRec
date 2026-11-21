"""
Pydantic Schemas for the Critic Agent and Actor-Critic Refinement System.
Defines atomic claim verification, critique reports, trajectory steps, and verdicts.
"""

from __future__ import annotations
from enum import Enum
from typing import List, Optional
from pydantic import BaseModel, Field


class ClaimStatus(str, Enum):
    """Evaluation status for an atomic claim."""
    SUPPORTED = "SUPPORTED"          # Fully substantiated by the reference context
    CONTRADICTED = "CONTRADICTED"    # Directly conflicts with the reference context
    UNSUPPORTED = "UNSUPPORTED"      # Extrinsic hallucination (not mentioned or verifiable in context)


class SeverityLevel(str, Enum):
    """Impact severity of an inaccurate claim."""
    CRITICAL = "CRITICAL"            # Major factual error, safety risk, or direct numerical inversion
    MODERATE = "MODERATE"            # Unverified claim that alters nuance or minor facts
    MINOR = "MINOR"                  # Incidental fluff or harmless extrapolations


class Verdict(str, Enum):
    """Overall verdict of the critic for the candidate response."""
    ACCEPTED = "ACCEPTED"            # Response passes criteria; safe to return to user
    NEEDS_REVISION = "NEEDS_REVISION"# Response has errors/hallucinations that can be corrected
    REJECTED = "REJECTED"            # Unrecoverable hallucination or irrelevant response


class AtomicClaim(BaseModel):
    """A single atomic, verifiable factual proposition extracted from the LLM response."""
    claim_id: int = Field(..., description="Unique index of the claim (1-based)")
    statement: str = Field(..., description="Exact self-contained atomic proposition extracted from response")
    status: ClaimStatus = Field(..., description="Grounding status against the reference context")
    evidence_quote: Optional[str] = Field(
        None, 
        description="Verbatim excerpt from the reference context supporting or contradicting the claim. None if UNSUPPORTED."
    )
    reasoning: str = Field(..., description="Explanation of why this status was assigned")
    severity: SeverityLevel = Field(
        SeverityLevel.MODERATE, 
        description="Severity level if the claim is CONTRADICTED or UNSUPPORTED"
    )
    suggested_fix: Optional[str] = Field(
        None, 
        description="Actionable instruction on how to fix or rewrite this specific claim"
    )


class CritiqueReport(BaseModel):
    """Comprehensive evaluation report produced by the Critic Agent."""
    atomic_claims: List[AtomicClaim] = Field(
        default_factory=list, 
        description="List of verified atomic claims extracted from the candidate response"
    )
    total_claims: int = Field(0, description="Total number of atomic claims extracted")
    supported_count: int = Field(0, description="Count of SUPPORTED claims")
    contradicted_count: int = Field(0, description="Count of CONTRADICTED claims")
    unsupported_count: int = Field(0, description="Count of UNSUPPORTED claims")
    
    faithfulness_score: float = Field(
        ..., 
        ge=0.0, 
        le=1.0, 
        description="Ratio of supported claims to total claims: Supported / Total (0.0 to 1.0)"
    )
    relevance_score: float = Field(
        ..., 
        ge=0.0, 
        le=1.0, 
        description="How well the candidate response addresses the user query (0.0 to 1.0)"
    )
    overall_score: float = Field(
        ..., 
        ge=0.0, 
        le=1.0, 
        description="Composite score balancing faithfulness, relevance, and contradiction penalty"
    )
    verdict: Verdict = Field(..., description="Actionable verdict for downstream orchestrator")
    executive_summary: str = Field(..., description="High-level evaluation commentary and diagnosis")
    actionable_feedback: List[str] = Field(
        default_factory=list, 
        description="List of concrete, prioritized revision instructions for the generator"
    )


class TrajectoryStep(BaseModel):
    """Records one turn in the Actor-Critic refinement loop."""
    iteration: int = Field(..., description="Iteration index (starting at 1)")
    candidate_response: str = Field(..., description="The response produced by the generator in this turn")
    critique: CritiqueReport = Field(..., description="The critique report produced by the critic")
    was_revised: bool = Field(False, description="Whether this response led to a subsequent revision")


class RefinementResult(BaseModel):
    """Final output produced by the Actor-Critic Orchestrator."""
    query: str = Field(..., description="Original user query")
    context: str = Field(..., description="Provided reference context / source documents")
    initial_response: str = Field(..., description="Initial draft produced by the generator")
    final_response: str = Field(..., description="Final response after critique and refinement")
    trajectory: List[TrajectoryStep] = Field(
        default_factory=list, 
        description="Full audit trail of iterations, drafts, and critiques"
    )
    total_iterations: int = Field(..., description="Total refinement iterations executed")
    converged: bool = Field(..., description="Whether the response achieved ACCEPTED status")
    final_score: float = Field(..., description="Final overall score from the last critique")
