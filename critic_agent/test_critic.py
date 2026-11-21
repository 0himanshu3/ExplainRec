"""
Unit tests for the LLM Critic Agent and Actor-Critic Orchestrator.
Uses the MockProvider to test deterministic logic, schema enforcement, scoring, and refinement loops.
"""

import unittest
from critic_agent.schemas import (
    AtomicClaim,
    ClaimStatus,
    SeverityLevel,
    Verdict,
    CritiqueReport,
)
from critic_agent.critic import CriticAgent
from critic_agent.orchestrator import ActorCriticOrchestrator
from critic_agent.provider import MockProvider


class TestCriticAgent(unittest.TestCase):
    
    def setUp(self):
        self.provider = MockProvider()
        self.critic = CriticAgent(provider=self.provider)
        self.context = (
            "The James Webb Space Telescope (JWST) was launched on December 25, 2021. "
            "It orbits the Sun at the second Lagrange point (L2), approximately 1.5 million kilometers from Earth. "
            "JWST features a 6.5-meter gold-coated beryllium primary mirror."
        )
        self.query = "When was JWST launched and what is its primary mirror size?"

    def test_faithful_response(self):
        candidate = "The James Webb Space Telescope was launched on December 25, 2021, and has a 6.5-meter mirror."
        report: CritiqueReport = self.critic.evaluate(
            query=self.query,
            context=self.context,
            candidate_response=candidate,
        )
        self.assertGreaterEqual(report.faithfulness_score, 0.90)
        self.assertEqual(report.contradicted_count, 0)
        self.assertEqual(report.verdict, Verdict.ACCEPTED)
        self.assertTrue(all(c.status == ClaimStatus.SUPPORTED for c in report.atomic_claims))

    def test_contradictory_response(self):
        candidate = "JWST was launched in 1990 and features a 12-meter mirror."
        report: CritiqueReport = self.critic.evaluate(
            query=self.query,
            context=self.context,
            candidate_response=candidate,
        )
        self.assertGreaterEqual(report.contradicted_count, 1)
        self.assertNotEqual(report.verdict, Verdict.ACCEPTED)
        self.assertLess(report.overall_score, 0.70)

    def test_unsupported_hallucination(self):
        candidate = (
            "The James Webb Space Telescope was launched on December 25, 2021. "
            "It discovered alien civilization signals near Alpha Centauri."
        )
        report: CritiqueReport = self.critic.evaluate(
            query=self.query,
            context=self.context,
            candidate_response=candidate,
        )
        self.assertGreaterEqual(report.unsupported_count, 1)
        self.assertNotEqual(report.verdict, Verdict.ACCEPTED)

    def test_mathematical_consistency_recalibration(self):
        candidate = "The JWST orbits at L2. It has a 6.5-meter mirror. It was launched in 1999."
        report: CritiqueReport = self.critic.evaluate(
            query=self.query,
            context=self.context,
            candidate_response=candidate,
        )
        # Sum of categorized claims must strictly equal total claims
        self.assertEqual(
            report.supported_count + report.contradicted_count + report.unsupported_count,
            report.total_claims,
        )
        # Faithfulness must equal supported / total
        expected_faithfulness = round(report.supported_count / report.total_claims, 3)
        self.assertEqual(report.faithfulness_score, expected_faithfulness)
        self.assertGreaterEqual(report.overall_score, 0.0)
        self.assertLessEqual(report.overall_score, 1.0)

    def test_actor_critic_refinement_loop(self):
        flawed_draft = "JWST was launched in 1999 and carries a 15-meter mirror."
        orchestrator = ActorCriticOrchestrator(provider=self.provider, max_iterations=3)
        
        result = orchestrator.run(
            query=self.query,
            context=self.context,
            initial_response=flawed_draft,
        )
        
        self.assertGreaterEqual(result.total_iterations, 1)
        self.assertIsNotNone(result.final_response)
        # Check that the trajectory was tracked
        self.assertEqual(len(result.trajectory), result.total_iterations)
        self.assertEqual(result.trajectory[0].candidate_response, flawed_draft)
        self.assertTrue(result.converged)

    def test_ex_machina_collaborative_filtering_refinement(self):
        context = (
            "Movie: Ex Machina\n"
            "Verified Review Excerpts:\n"
            "[part-0001.parquet:1157130]: Compelling narrative and memorable performances elevate Ex Machina."
        )
        query = "Why should we recommend 'Ex Machina'?"
        flawed_draft = "Ex Machina is recommended based on collaborative filtering affinity. Ex Machina was released in 2015."

        # Verify initial flawed draft is rejected (0% faithful)
        initial_report = self.critic.evaluate(
            query=query,
            context=context,
            candidate_response=flawed_draft,
        )
        self.assertEqual(initial_report.verdict, Verdict.REJECTED)
        self.assertEqual(initial_report.faithfulness_score, 0.0)
        self.assertEqual(initial_report.unsupported_count, 2)

        # Run Actor-Critic Reflexion loop
        orchestrator = ActorCriticOrchestrator(provider=self.provider, max_iterations=3)
        result = orchestrator.run(
            query=query,
            context=context,
            initial_response=flawed_draft,
        )
        self.assertTrue(result.converged)
        final_critique = result.trajectory[-1].critique
        self.assertEqual(final_critique.verdict, Verdict.ACCEPTED)
        self.assertGreaterEqual(final_critique.faithfulness_score, 0.95)
        self.assertEqual(final_critique.unsupported_count, 0)
        self.assertIn("narrative", result.final_response.lower())


if __name__ == "__main__":
    unittest.main()
