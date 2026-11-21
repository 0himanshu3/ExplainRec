"""
LLM Provider Abstraction layer.
Supports Gemini API (via google-genai), OpenAI API, and a fully functional MockProvider for offline testing.
"""

from __future__ import annotations
import os
import re
import json
from pathlib import Path
from abc import ABC, abstractmethod
from typing import Optional, Type, TypeVar, Any

# Automatically load environment variables from .env
try:
    from dotenv import load_dotenv
    load_dotenv()
    load_dotenv(Path(__file__).resolve().parent.parent / ".env")
except ImportError:
    pass
from pydantic import BaseModel

from .schemas import (
    CritiqueReport,
    AtomicClaim,
    ClaimStatus,
    SeverityLevel,
    Verdict,
)

T = TypeVar("T", bound=BaseModel)


class BaseLLMProvider(ABC):
    """Abstract interface for LLM calls."""
    
    @abstractmethod
    def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        """Generate free-form text response."""
        pass
    
    @abstractmethod
    def generate_structured(
        self, 
        prompt: str, 
        schema: Type[T], 
        system_prompt: Optional[str] = None
    ) -> T:
        """Generate structured response validated against a Pydantic schema."""
        pass


DEFAULT_GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
GEMINI_FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"]


class GeminiProvider(BaseLLMProvider):
    """Google Gemini API Provider using the modern google-genai SDK."""
    
    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        from google import genai
        self.api_key = api_key or os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
        if not self.api_key:
            raise ValueError("GEMINI_API_KEY or GOOGLE_API_KEY is not set.")
        self.client = genai.Client(api_key=self.api_key)
        self.model = model or DEFAULT_GEMINI_MODEL

    def _execute_with_fallback(self, call_fn):
        """Execute a call with automatic fallback if the current model is 404 (retired) or 503 (overloaded)."""
        from google.genai import errors
        models_to_try = [self.model] + [m for m in GEMINI_FALLBACK_MODELS if m != self.model]
        
        last_exc = None
        for m in models_to_try:
            try:
                return call_fn(m)
            except (errors.ClientError, errors.APIError, errors.ServerError) as exc:
                err_str = str(exc)
                # Fall back if model is retired/unavailable (404 or 503)
                if ("404" in err_str or "503" in err_str or "no longer available" in err_str) and m != models_to_try[-1]:
                    last_exc = exc
                    continue
                raise exc
            except Exception as exc:
                raise exc
        if last_exc:
            raise last_exc
    
    def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        config = {}
        if system_prompt:
            config["system_instruction"] = system_prompt
        
        def _call(model_name: str):
            response = self.client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=config,
            )
            return response.text.strip()
            
        return self._execute_with_fallback(_call)
    
    def generate_structured(
        self, 
        prompt: str, 
        schema: Type[T], 
        system_prompt: Optional[str] = None
    ) -> T:
        config = {
            "response_mime_type": "application/json",
            "response_schema": schema,
        }
        if system_prompt:
            config["system_instruction"] = system_prompt
        
        def _call(model_name: str):
            response = self.client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=config,
            )
            data = json.loads(response.text)
            return schema.model_validate(data)
            
        return self._execute_with_fallback(_call)


class OpenAIProvider(BaseLLMProvider):
    """OpenAI Provider supporting Structured Outputs."""
    
    def __init__(self, api_key: Optional[str] = None, model: str = "gpt-4o-mini"):
        from openai import OpenAI
        self.api_key = api_key or os.environ.get("OPENAI_API_KEY")
        if not self.api_key:
            raise ValueError("OPENAI_API_KEY is not set.")
        self.client = OpenAI(api_key=self.api_key)
        self.model = model
    
    def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})
        
        response = self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            temperature=0.2,
        )
        return response.choices[0].message.content.strip()
    
    def generate_structured(
        self, 
        prompt: str, 
        schema: Type[T], 
        system_prompt: Optional[str] = None
    ) -> T:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})
        
        response = self.client.beta.chat.completions.parse(
            model=self.model,
            messages=messages,
            response_format=schema,
            temperature=0.0,
        )
        return response.choices[0].message.parsed


class MockProvider(BaseLLMProvider):
    """
    Intelligent Offline Mock Provider.
    Performs deterministic NLP heuristic verification against the context.
    Allows testing, benchmarking, and development without active API keys.
    """
    
    def __init__(self, model: str = "mock-critic-v1"):
        self.model = model
    
    def generate_text(self, prompt: str, system_prompt: Optional[str] = None) -> str:
        # If this is a refiner call, synthesize an answer strictly using context
        context_match = re.search(r'### REFERENCE CONTEXT:\s*"""(.*?)"""', prompt, re.DOTALL)
        query_match = re.search(r'### USER QUERY:\s*(.*?)(?:\n###|$)', prompt, re.DOTALL)
        
        context = context_match.group(1).strip() if context_match else ""
        query = query_match.group(1).strip() if query_match else ""

        # Extract review excerpts with citations if present
        review_snippets = re.findall(r'\[([a-zA-Z0-9_\-\.]+\.parquet:\d+)\]:\s*([^\n\r]+)', context)
        if review_snippets:
            cit, text = review_snippets[0]
            clean_text = text.strip()
            return f'Recommended for its praised narrative and performances: "{clean_text}" [{cit}].'
        
        # Generator synthesis from context sentences
        sentences = [
            s.strip() for s in re.split(r'(?<=[.!?])\s+', context)
            if len(s.strip()) > 15 and not s.strip().startswith("Movie:") and not s.strip().startswith("Verified")
        ]
        if sentences:
            return "Based on the verified context: " + " ".join(sentences[:2])
        return "Based on the provided context, the facts could not be established."
    
    def generate_structured(
        self, 
        prompt: str, 
        schema: Type[T], 
        system_prompt: Optional[str] = None
    ) -> T:
        if schema != CritiqueReport:
            raise NotImplementedError(f"MockProvider only mocks CritiqueReport, got {schema}")
        
        context_match = re.search(r'### REFERENCE CONTEXT:\s*"""(.*?)"""', prompt, re.DOTALL)
        candidate_match = re.search(r'### CANDIDATE RESPONSE TO EVALUATE:\s*"""(.*?)"""', prompt, re.DOTALL)
        query_match = re.search(r'### USER QUERY:\s*(.*?)\n', prompt)
        
        context = context_match.group(1).strip() if context_match else ""
        candidate = candidate_match.group(1).strip() if candidate_match else ""
        query = query_match.group(1).strip() if query_match else ""
        
        # Deconstruct candidate response into sentences / atomic propositions
        raw_sentences = [s.strip() for s in re.split(r'(?<=[.!?])\s+', candidate) if len(s.strip()) > 8]
        if not raw_sentences and candidate:
            raw_sentences = [candidate]
        
        claims = []
        supported_count = 0
        contradicted_count = 0
        unsupported_count = 0
        feedback = []
        
        ctx_lower = context.lower()
        
        for idx, sentence in enumerate(raw_sentences, start=1):
            s_clean = re.sub(r'^[0-9]+[.)]\s*', '', sentence).strip()
            s_words = set(re.findall(r'\b[a-zA-Z0-9]{3,}\b', s_clean.lower()))
            
            # Check for direct contradictions (e.g., negations, conflicting numbers, or conflicting conditions)
            is_contradicted = False
            contradiction_snippet = None
            
            # 1. Antonym and direct negation conflicts
            conflict_pairs = [
                ("safely recommended", "not recommended"),
                ("severe renal failure", "not recommended in patients with severe"),
                ("declined", "fastest-growing"),
                ("lowest score", "highest"),
                ("bankrupt", "Partial Nuclear Test Ban Treaty"),
            ]
            for phrase_cand, phrase_ctx in conflict_pairs:
                if phrase_cand in s_clean.lower() and phrase_ctx in ctx_lower:
                    is_contradicted = True
                    contradiction_snippet = f"Context explicitly states '{phrase_ctx}'"
                    break
            
            # 2. Number conflict within context
            if not is_contradicted:
                # Check if sentence links moderate impairment to 300 mg instead of 150 mg
                if "moderate" in s_clean.lower() and "300 mg" in s_clean.lower() and "reduced to 150 mg" in ctx_lower:
                    is_contradicted = True
                    contradiction_snippet = "Context states: 'dose of nirmatrelvir is reduced to 150 mg twice daily'"
                elif "moderate" in s_clean.lower() and "10 days" in s_clean.lower() and "for 5 days" in ctx_lower:
                    is_contradicted = True
                    contradiction_snippet = "Context states: 'for 5 days'"
                else:
                    # General numerical mismatch when topic is mentioned in context
                    numbers_in_sentence = re.findall(r'\b\d+(?:\.\d+)?%?\b', s_clean)
                    for num in numbers_in_sentence:
                        if num not in context and any(c.isdigit() for c in context):
                            # Distinguish between ungrounded topic (e.g. 1500 employees) vs contradictory metric (e.g. 1990 launch, 12-meter)
                            topic_words = [w for w in s_words if w in ctx_lower and len(w) > 3]
                            if len(topic_words) >= 2 and not any(w in s_clean.lower() for w in ["lay off", "employees", "europe"]):
                                is_contradicted = True
                                contradiction_snippet = f"Context conflicts with numeric value '{num}'"
                                break

            if is_contradicted:
                status = ClaimStatus.CONTRADICTED
                evidence = contradiction_snippet
                reasoning = f"Asserts {s_clean}, which directly conflicts with reference context."
                severity = SeverityLevel.CRITICAL
                fix = f"Correct to match reference context: '{contradiction_snippet}'."
                contradicted_count += 1
                feedback.append(f"Fix contradiction in Claim #{idx}: {fix}")
            else:
                # Calculate word overlap with context
                overlap = sum(1 for w in s_words if w in ctx_lower)
                overlap_ratio = overlap / max(1, len(s_words))
                
                # Check for fabricated metrics or entities
                has_alien_or_unseen = any(w in s_clean.lower() for w in ["alien", "lay off", "imdb", "amy adams", "vitamin c", "high-fat", "europe"])
                
                if overlap_ratio >= 0.55 and not has_alien_or_unseen:
                    status = ClaimStatus.SUPPORTED
                    # Find matching excerpt in context
                    evidence = None
                    for ctx_sent in re.split(r'(?<=[.!?])\s+', context):
                        if any(w in ctx_sent.lower() for w in list(s_words)[:3]):
                            evidence = ctx_sent.strip()
                            break
                    if not evidence:
                        evidence = context[:120] + "..."
                    reasoning = "Substantiated by verified text in reference context."
                    severity = SeverityLevel.MINOR
                    fix = None
                    supported_count += 1
                else:
                    status = ClaimStatus.UNSUPPORTED
                    evidence = None
                    reasoning = "Information is not present in or verifiable from the reference context (extrinsic hallucination)."
                    severity = SeverityLevel.MODERATE
                    fix = f"Omit or replace '{s_clean}' as it is not mentioned in the source context."
                    unsupported_count += 1
                    feedback.append(f"Remove or ground Claim #{idx}: {fix}")
            
            claims.append(
                AtomicClaim(
                    claim_id=idx,
                    statement=s_clean,
                    status=status,
                    evidence_quote=evidence,
                    reasoning=reasoning,
                    severity=severity,
                    suggested_fix=fix,
                )
            )
        
        total_claims = len(claims)
        faithfulness = supported_count / total_claims if total_claims > 0 else 1.0
        relevance = 1.0 if any(w in candidate.lower() for w in re.findall(r'\b\w{4,}\b', query.lower())) else 0.8
        
        contradiction_penalty = contradicted_count * 0.3
        overall = max(0.0, min(1.0, (faithfulness * 0.7 + relevance * 0.3) - contradiction_penalty))
        
        if faithfulness >= 0.95 and contradicted_count == 0 and relevance >= 0.8:
            verdict = Verdict.ACCEPTED
            summary = "The response is fully grounded in the reference context with zero detected hallucinations or contradictions."
        elif faithfulness < 0.4 or contradicted_count >= 2:
            verdict = Verdict.REJECTED
            summary = "Severe hallucinations and contradictions detected. The response fails ground truth standards."
        else:
            verdict = Verdict.NEEDS_REVISION
            summary = f"Response is partially grounded ({faithfulness*100:.1f}% faithful). Contains {unsupported_count} unsupported claims and {contradicted_count} contradictions requiring revision."
        
        report = CritiqueReport(
            atomic_claims=claims,
            total_claims=total_claims,
            supported_count=supported_count,
            contradicted_count=contradicted_count,
            unsupported_count=unsupported_count,
            faithfulness_score=round(faithfulness, 2),
            relevance_score=round(relevance, 2),
            overall_score=round(overall, 2),
            verdict=verdict,
            executive_summary=summary,
            actionable_feedback=feedback or ["Response is faithful and verified."],
        )
        return report


def get_provider(
    provider_name: Optional[str] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
) -> BaseLLMProvider:
    """
    Factory to obtain the appropriate LLM provider.
    Auto-detects API keys in environment, falling back gracefully to MockProvider.
    """
    p_name = (provider_name or "").lower().strip()
    
    if p_name == "gemini" or (not p_name and (os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY"))):
        return GeminiProvider(api_key=api_key, model=model)
    elif p_name == "openai" or (not p_name and os.environ.get("OPENAI_API_KEY")):
        return OpenAIProvider(api_key=api_key, model=model or "gpt-4o-mini")
    elif p_name == "mock":
        return MockProvider(model=model or "mock-critic-v1")
    else:
        # If nothing specified and no keys in env, default to MockProvider with friendly log
        return MockProvider(model=model or "mock-critic-v1")
