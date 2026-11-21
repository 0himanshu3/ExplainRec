"""
CineMatch Stage 4 Review Evidence Store.
Stores verbatim review excerpts with unique structural citation IDs (e.g., [part-0001.parquet:42]),
and retrieves evidence quotes matching specific items, aspects, and polarities.
"""

from __future__ import annotations
import re
from typing import Dict, List, Optional, Any
import pandas as pd


class ReviewEvidenceStore:
    """
    In-memory / Parquet review evidence repository.
    Enables instant retrieval of verbatim review quotes with provenance citations.
    """
    def __init__(self, evidence_df: Optional[pd.DataFrame] = None):
        self.evidence_df = evidence_df if evidence_df is not None else pd.DataFrame(
            columns=["item_id", "aspect", "polarity", "text", "citation_id"]
        )

    @classmethod
    def from_parquet(cls, parquet_path: str) -> "ReviewEvidenceStore":
        df = pd.read_parquet(parquet_path)
        return cls(df)

    def add_evidence(
        self,
        item_id: int,
        aspect: str,
        polarity: float,
        text: str,
        citation_id: str,
    ):
        """Add a single evidence record."""
        record = {
            "item_id": item_id,
            "aspect": aspect,
            "polarity": polarity,
            "text": text.strip(),
            "citation_id": citation_id,
        }
        self.evidence_df = pd.concat([self.evidence_df, pd.DataFrame([record])], ignore_index=True)

    def retrieve(
        self,
        item_id: int,
        aspect: Optional[str] = None,
        polarity_min: Optional[float] = None,
        polarity_max: Optional[float] = None,
        limit: int = 3,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve evidence quotes matching constraints.
        
        Returns:
            List of dicts: {"text": str, "citation_id": str, "aspect": str, "polarity": float}
        """
        if self.evidence_df.empty:
            return []

        sub = self.evidence_df[self.evidence_df["item_id"] == item_id]
        if aspect:
            sub = sub[sub["aspect"] == aspect]
        if polarity_min is not None:
            sub = sub[sub["polarity"] >= polarity_min]
        if polarity_max is not None:
            sub = sub[sub["polarity"] <= polarity_max]

        # Prioritize stronger polarities
        sub = sub.sort_values(by="polarity", key=abs, ascending=False).head(limit)
        return sub.to_dict(orient="records")
