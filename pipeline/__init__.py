"""
CineMatch Research Pipeline Package.
Reproducible Python implementation of Stages 1 through 5 from the research notebook:
  - Multi-model candidate generation (ALS, EASE, ItemKNN)
  - Reciprocal Rank Fusion (RRF) candidate merging
  - Aspect extraction and sentiment profiling (VADER & Transformer ABSA)
  - Review evidence store & citation retrieval
  - Grounded LLM explanation generation & structural citation verification
"""

from .models import ALSModel, EASEModel, ItemKNNModel, ReciprocalRankFusion, evaluate_ranking
from .aspects import AspectExtractor, AspectProfiler, DEFAULT_ASPECT_LEXICON
from .evidence import ReviewEvidenceStore
from .explanations import GroundedExplanationGenerator, CitationValidator

__all__ = [
    "ALSModel",
    "EASEModel",
    "ItemKNNModel",
    "ReciprocalRankFusion",
    "evaluate_ranking",
    "AspectExtractor",
    "AspectProfiler",
    "DEFAULT_ASPECT_LEXICON",
    "ReviewEvidenceStore",
    "GroundedExplanationGenerator",
    "CitationValidator",
]
