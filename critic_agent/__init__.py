"""
LLM Critic Agent Package.
A production-ready verification and refinement system for LLM responses.
"""

from .schemas import (
    AtomicClaim,
    ClaimStatus,
    SeverityLevel,
    Verdict,
    CritiqueReport,
    TrajectoryStep,
    RefinementResult,
)
from .critic import CriticAgent
from .generator import GeneratorAgent
from .orchestrator import ActorCriticOrchestrator
from .pipeline_bridge import ExplanationVerifier
from .provider import (
    BaseLLMProvider,
    GeminiProvider,
    OpenAIProvider,
    MockProvider,
    get_provider,
)

__all__ = [
    "AtomicClaim",
    "ClaimStatus",
    "SeverityLevel",
    "Verdict",
    "CritiqueReport",
    "TrajectoryStep",
    "RefinementResult",
    "CriticAgent",
    "GeneratorAgent",
    "ActorCriticOrchestrator",
    "ExplanationVerifier",
    "BaseLLMProvider",
    "GeminiProvider",
    "OpenAIProvider",
    "MockProvider",
    "get_provider",
]
