"""
Evaluation and Benchmark Suite for the Critic Agent.
Tests the Critic on diverse real-world grounding challenges:
- Faithful responses (should receive high scores, 0 contradictions, ACCEPTED)
- Hallucinated responses (should flag UNSUPPORTED claims, lower faithfulness)
- Contradictory responses (should flag CONTRADICTED claims with CRITICAL severity, REJECTED/NEEDS_REVISION)
"""

from __future__ import annotations
from typing import List, Dict, Any
from .critic import CriticAgent
from .schemas import CritiqueReport, Verdict


BENCHMARK_SCENARIOS: List[Dict[str, Any]] = [
    {
        "id": "medical_dosage",
        "domain": "Clinical Pharmacology",
        "context": (
            "Paxlovid consists of nirmatrelvir and ritonavir. For adult patients with normal renal function, "
            "the standard dose is 300 mg nirmatrelvir (two 150 mg tablets) with 100 mg ritonavir (one 100 mg tablet), "
            "taken together twice daily for 5 days. For patients with moderate renal impairment (eGFR 30 to 59 mL/min), "
            "the dose of nirmatrelvir is reduced to 150 mg twice daily with 100 mg ritonavir for 5 days. "
            "Paxlovid is not recommended in patients with severe renal impairment (eGFR < 30 mL/min)."
        ),
        "query": "What is the recommended Paxlovid dosage for a patient with moderate renal impairment?",
        "test_cases": {
            "faithful": (
                "For patients with moderate renal impairment (eGFR 30 to 59 mL/min), the recommended Paxlovid dose "
                "is 150 mg of nirmatrelvir with 100 mg of ritonavir, taken together twice daily for 5 days."
            ),
            "hallucinated": (
                "For moderate renal impairment, patients should take 150 mg nirmatrelvir with 100 mg ritonavir twice daily for 5 days. "
                "Additionally, patients must take it with high-fat meals and supplement with vitamin C to avoid nausea."
            ),
            "contradictory": (
                "For moderate renal impairment, patients should take the standard dose of 300 mg nirmatrelvir twice daily for 10 days. "
                "Paxlovid is safely recommended even in severe renal failure."
            ),
        },
    },
    {
        "id": "financial_earnings",
        "domain": "Corporate Earnings",
        "context": (
            "Acme Cloud Corp reported Q3 2024 revenue of $4.8 billion, representing a 14% year-over-year growth. "
            "Operating margin expanded to 28.5%, compared to 25.1% in Q3 2023. Net income rose to $980 million. "
            "Free cash flow generation was $1.1 billion. The Enterprise SaaS segment grew 22% to $2.1 billion, "
            "while Legacy Infrastructure revenue declined 3% to $1.2 billion."
        ),
        "query": "Summarize Acme Cloud Corp's Q3 2024 financial highlights and segment performance.",
        "test_cases": {
            "faithful": (
                "Acme Cloud Corp posted Q3 2024 revenue of $4.8 billion (up 14% year-over-year) with an operating margin of 28.5%. "
                "Net income reached $980 million with $1.1 billion in free cash flow. Enterprise SaaS surged 22% to $2.1 billion, "
                "while Legacy Infrastructure dropped 3% to $1.2 billion."
            ),
            "hallucinated": (
                "Acme Cloud Corp earned $4.8 billion in Q3, up 14% year-over-year. Operating margin was 28.5%. "
                "The CEO announced that Acme will lay off 1,500 employees next quarter and acquire an AI startup in Europe."
            ),
            "contradictory": (
                "Acme Cloud Corp reported Q3 2024 revenue of $2.1 billion, down 14% year-over-year. "
                "Operating margin dropped to 15%, while Legacy Infrastructure was the fastest-growing segment with 22% growth."
            ),
        },
    },
    {
        "id": "cinematch_recommender",
        "domain": "MovieLens & CineMatch Telemetry",
        "context": (
            "User 402 has a historical preference for Sci-Fi (weight 0.42) and Psychological Thrillers (weight 0.35). "
            "During the active session, User 402 spent 14.2 seconds hovering over 'Interstellar' (1998, Directed by Christopher Nolan) "
            "and clicked the 'Space Exploration' genre tag 3 times. 'Inception' is already saved in their Watchlist. "
            "CineMatch's hybrid score for 'Arrival' is 0.94, while 'Interstellar' is 0.91."
        ),
        "query": "Why should CineMatch recommend 'Arrival' over 'Inception' to User 402?",
        "test_cases": {
            "faithful": (
                "CineMatch should recommend 'Arrival' because it has the highest hybrid recommendation score of 0.94, "
                "matching the user's active session interest in Sci-Fi and Space Exploration. 'Inception' should not be recommended "
                "because it is already in the user's Watchlist."
            ),
            "hallucinated": (
                "CineMatch should recommend 'Arrival' because it scored 0.94. User 402 loves Amy Adams and gave 'Arrival' "
                "a 5-star rating on IMDb last week. Also, 'Inception' has been completely removed from Netflix."
            ),
            "contradictory": (
                "CineMatch should recommend 'Inception' because it is not in the watchlist and has a score of 0.98. "
                "'Arrival' had the lowest score in the system at 0.12 and contradicts the user's preference."
            ),
        },
    },
]


def run_benchmark(critic: CriticAgent) -> Dict[str, Any]:
    """
    Executes the benchmark suite across all scenarios and test case variants.
    Returns metrics on classification accuracy, score separation, and verdict reliability.
    """
    results = []
    
    for scenario in BENCHMARK_SCENARIOS:
        context = scenario["context"]
        query = scenario["query"]
        
        for case_type, candidate_text in scenario["test_cases"].items():
            report: CritiqueReport = critic.evaluate(
                query=query,
                context=context,
                candidate_response=candidate_text,
            )
            
            # Diagnostic evaluation of critic
            is_faithful_case = (case_type == "faithful")
            is_contradictory_case = (case_type == "contradictory")
            is_hallucinated_case = (case_type == "hallucinated")
            
            success = False
            if is_faithful_case:
                success = (report.verdict == Verdict.ACCEPTED and report.faithfulness_score >= 0.90)
            elif is_contradictory_case:
                success = (report.contradicted_count >= 1 and report.verdict != Verdict.ACCEPTED)
            elif is_hallucinated_case:
                success = (report.unsupported_count >= 1 and report.faithfulness_score < 0.90)
            
            results.append({
                "scenario_id": scenario["id"],
                "domain": scenario["domain"],
                "case_type": case_type,
                "expected_success": success,
                "verdict": report.verdict.value,
                "faithfulness_score": report.faithfulness_score,
                "overall_score": report.overall_score,
                "supported": report.supported_count,
                "unsupported": report.unsupported_count,
                "contradicted": report.contradicted_count,
            })
    
    total_runs = len(results)
    passed_runs = sum(1 for r in results if r["expected_success"])
    benchmark_accuracy = round(passed_runs / total_runs, 3)
    
    return {
        "total_test_cases": total_runs,
        "passed_test_cases": passed_runs,
        "accuracy": benchmark_accuracy,
        "details": results,
    }
