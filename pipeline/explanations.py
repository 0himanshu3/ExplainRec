"""
CineMatch Stage 4C Grounded Explanation Generation & Structural Citation Verification.
Formats RAG prompts with verbatim review quotes and parses generated explanations,
guaranteeing structural citation validity (e.g., [part-0001.parquet:42]).
"""

from __future__ import annotations
import re
from typing import Dict, List, Optional, Tuple, Any

CITATION_REGEX = re.compile(r"\[([a-zA-Z0-9_\-\.]+\.parquet:\d+)\]")


class CitationValidator:
    """
    Checks that every citation in generated text corresponds to an authentic,
    provided review evidence snippet. Eliminates fabricated citations.
    """
    @staticmethod
    def extract_citations(text: str) -> List[str]:
        """Extract all citations in format [file.parquet:123]."""
        return CITATION_REGEX.findall(text)

    @staticmethod
    def validate(text: str, valid_citations: List[str]) -> Tuple[bool, List[str], List[str]]:
        """
        Validate extracted citations against ground-truth evidence list.
        
        Returns:
            (is_valid, found_valid_citations, invalid_fabricated_citations)
        """
        extracted = CitationValidator.extract_citations(text)
        if not extracted:
            return False, [], []

        valid_set = set(valid_citations)
        valid_found = []
        invalid_found = []

        for cit in extracted:
            if cit in valid_set:
                valid_found.append(cit)
            else:
                invalid_found.append(cit)

        is_valid = (len(valid_found) > 0) and (len(invalid_found) == 0)
        return is_valid, valid_found, invalid_found


class GroundedExplanationGenerator:
    """
    Builds structured RAG prompts for models (Qwen, Gemini, OpenAI) and formats
    conservative, grounded explanation packets.
    """
    @staticmethod
    def build_prompt(
        movie_title: str,
        user_aspects: List[str],
        evidence_snippets: List[Dict[str, Any]],
    ) -> str:
        """
        Construct a strict, citation-enforced prompt for the LLM.
        """
        evidence_lines = []
        for snip in evidence_snippets:
            cit = snip.get("citation_id", "cit:0")
            aspect = snip.get("aspect", "general")
            text = snip.get("text", "")
            evidence_lines.append(f"- [{cit}] ({aspect.upper()}): \"{text}\"")

        aspect_str = ", ".join(user_aspects) if user_aspects else "cinematography and story"

        prompt = f"""You are an explainable recommendation assistant for CineMatch.
The user is interested in aspects: {aspect_str}.
We are recommending the movie "{movie_title}".

REVIEW EVIDENCE:
{chr(10).join(evidence_lines)}

INSTRUCTIONS:
1. Explain why this movie matches the user's interests in 2-3 concise sentences.
2. Every factual claim MUST cite the exact review snippet using the format [citation_id].
3. DO NOT fabricate facts or cite review IDs not listed above.
4. If evidence is insufficient, provide a conservative summary without speculation.
"""
        return prompt

    @staticmethod
    def build_template_fallback(
        movie_title: str,
        matched_aspects: List[str],
        evidence_snippets: List[Dict[str, Any]],
    ) -> str:
        """
        Deterministic, 100% grounded explanation fallback when no LLM is running.
        """
        if not evidence_snippets:
            aspect_mention = f" strong {', '.join(matched_aspects)}" if matched_aspects else ""
            return f'"{movie_title}" is recommended based on{aspect_mention} in your viewing history.'

        first = evidence_snippets[0]
        cit = first.get("citation_id", "")
        text = first.get("text", "")
        aspect = first.get("aspect", "story")

        return f'Recommended for its praised {aspect}: "{text}" [{cit}].'
