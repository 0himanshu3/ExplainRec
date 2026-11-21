"""
CineMatch Stage 2 Aspect Extraction & Profiling.
Extracts aspect-level sentiment from user reviews and builds:
  1. Item Aspect Profiles (per-aspect polarity and mention count)
  2. User Aspect Profiles (per-aspect preference and discussion salience)
"""

from __future__ import annotations
import re
from typing import Dict, List, Optional, Tuple, Any
import numpy as np
import pandas as pd

DEFAULT_ASPECT_LEXICON: Dict[str, List[str]] = {
    "acting": ["acting", "actor", "actress", "cast", "performance", "performances", "lead", "role"],
    "plot": ["plot", "storyline", "story", "twist", "ending", "narrative", "premise", "script", "screenplay"],
    "cinematography": ["cinematography", "visuals", "camera", "shots", "filming", "lighting", "cgi", "visual effects"],
    "characters": ["character", "characters", "protagonist", "antagonist", "hero", "villain", "personality"],
    "pacing": ["pacing", "slow", "fast-paced", "dragged", "boring", "tempo", "run time", "length", "engaging"],
    "dialogue": ["dialogue", "lines", "conversations", "banter", "witty", "writing", "speech"],
    "music": ["soundtrack", "score", "music", "songs", "audio", "theme music"],
    "atmosphere": ["atmosphere", "mood", "tone", "ambiance", "vibes", "creepy", "dark", "uplifting", "tense"],
    "directing": ["directing", "director", "direction", "filmmaker", "vision", "directed"],
}

# Regex pattern mapping for fast sentence matching
_COMPILED_PATTERNS = {
    aspect: re.compile(r"\b(" + "|".join(re.escape(w) for w in words) + r")\b", re.IGNORECASE)
    for aspect, words in DEFAULT_ASPECT_LEXICON.items()
}


class AspectExtractor:
    """
    Extracts discussed aspects and sentiment polarity from text.
    Supports VADER sentiment analyzer when installed, or heuristic fallback.
    """
    def __init__(self, lexicon: Optional[Dict[str, List[str]]] = None):
        self.lexicon = lexicon or DEFAULT_ASPECT_LEXICON
        self.patterns = {
            aspect: re.compile(r"\b(" + "|".join(re.escape(w) for w in words) + r")\b", re.IGNORECASE)
            for aspect, words in self.lexicon.items()
        }
        self.vader = None
        try:
            from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
            self.vader = SentimentIntensityAnalyzer()
        except ImportError:
            pass

    def get_sentiment(self, text: str) -> float:
        """Returns compound sentiment polarity score between -1.0 and 1.0."""
        if self.vader:
            return float(self.vader.polarity_scores(text)["compound"])
        
        # Fast rule-based fallback
        positive_words = {"great", "good", "amazing", "love", "loved", "excellent", "superb", "brilliant", "fantastic"}
        negative_words = {"bad", "terrible", "awful", "hate", "hated", "boring", "worst", "poor", "dull"}
        tokens = set(re.findall(r"\b\w+\b", text.lower()))
        pos = len(tokens & positive_words)
        neg = len(tokens & negative_words)
        if pos == neg:
            return 0.0
        return float((pos - neg) / (pos + neg))

    def extract_from_sentence(self, sentence: str) -> List[Tuple[str, float]]:
        """
        Identify aspects mentioned in sentence and compute their sentiment polarity.
        Returns list of (aspect_name, polarity_score).
        """
        results = []
        clean = sentence.strip()
        if len(clean) < 8:
            return results

        polarity = self.get_sentiment(clean)
        for aspect, pattern in self.patterns.items():
            if pattern.search(clean):
                results.append((aspect, polarity))
        return results


class AspectProfiler:
    """
    Builds and aggregates aspect profiles for items and users.
    """
    @staticmethod
    def build_item_profiles(aspect_events: List[Dict[str, Any]]) -> pd.DataFrame:
        """
        Aggregate aspect events into an item profile matrix.
        Cols: [item_id, aspect, mean_polarity, mention_count, positive_ratio]
        """
        if not aspect_events:
            return pd.DataFrame(columns=["item_id", "aspect", "mean_polarity", "mention_count", "positive_ratio"])

        df = pd.DataFrame(aspect_events)
        grouped = df.groupby(["item_id", "aspect"]).agg(
            mean_polarity=("polarity", "mean"),
            mention_count=("polarity", "count"),
            positive_ratio=("polarity", lambda p: float((p > 0.05).mean())),
        ).reset_index()
        return grouped

    @staticmethod
    def build_user_profiles(aspect_events: List[Dict[str, Any]]) -> pd.DataFrame:
        """
        Aggregate user interaction reviews to calculate user aspect discussion salience.
        """
        if not aspect_events:
            return pd.DataFrame(columns=["user_id", "aspect", "salience", "mean_polarity"])

        df = pd.DataFrame(aspect_events)
        grouped = df.groupby(["user_id", "aspect"]).agg(
            salience=("polarity", "count"),
            mean_polarity=("polarity", "mean"),
        ).reset_index()
        return grouped
