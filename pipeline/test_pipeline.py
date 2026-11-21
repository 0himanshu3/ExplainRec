"""
Unit tests for the CineMatch Research Pipeline.
Tests:
  - Models: EASE, ItemKNN, RRF fusion, Ranking metrics
  - Aspects: AspectExtractor, AspectProfiler
  - Evidence: ReviewEvidenceStore
  - Explanations: CitationValidator, GroundedExplanationGenerator
  - Critic Bridge: ExplanationVerifier
"""

import unittest
import numpy as np
import scipy.sparse as sp
import pandas as pd

from pipeline.models import EASEModel, ItemKNNModel, ReciprocalRankFusion, evaluate_ranking
from pipeline.aspects import AspectExtractor, AspectProfiler
from pipeline.evidence import ReviewEvidenceStore
from pipeline.explanations import CitationValidator, GroundedExplanationGenerator
from critic_agent.pipeline_bridge import ExplanationVerifier
from critic_agent.provider import MockProvider


class TestPipelineModels(unittest.TestCase):
    def setUp(self):
        # 5 users, 6 items
        np.random.seed(42)
        rows = [0, 0, 1, 1, 2, 2, 3, 4, 4]
        cols = [0, 1, 1, 2, 2, 3, 4, 0, 5]
        self.X = sp.csr_matrix((np.ones(len(rows), dtype=np.float32), (rows, cols)), shape=(5, 6))

    def test_ease_model(self):
        ease = EASEModel(topn=6, lam=10.0)
        ease.fit(self.X)
        scores = ease.score(np.array([0, 1]))
        self.assertEqual(scores.shape, (2, 6))
        self.assertTrue(np.all(np.isfinite(scores)))

    def test_item_knn_model(self):
        knn = ItemKNNModel(k=3, chunk=2)
        knn.fit(self.X)
        scores = knn.score(np.array([0, 1]))
        self.assertEqual(scores.shape, (2, 6))

    def test_rrf_fusion(self):
        rrf = ReciprocalRankFusion(c=60.0)
        lists = {
            "ALS": np.array([1, 2, 3, 4]),
            "EASE": np.array([2, 1, 5, 4]),
            "kNN": np.array([1, 5, 2, 3]),
        }
        fused = rrf.fuse(lists)
        self.assertGreater(len(fused), 0)
        # Item 1 and 2 appear at top in all models, so should lead
        top_item_id = fused[0][0]
        self.assertIn(top_item_id, [1, 2])

    def test_ranking_metrics(self):
        target_ranks = np.array([1, 5, 0, 12, 55])
        metrics = evaluate_ranking(target_ranks)
        self.assertIn("HR@10", metrics)
        self.assertIn("NDCG@10", metrics)
        self.assertIn("MRR", metrics)
        self.assertGreater(metrics["HR@10"], 0.0)


class TestAspectsAndEvidence(unittest.TestCase):
    def test_aspect_extractor(self):
        extractor = AspectExtractor()
        text = "The acting was breathtaking and the cinematography was gorgeous, but the plot was dragged."
        results = extractor.extract_from_sentence(text)
        aspects_found = [r[0] for r in results]
        self.assertIn("acting", aspects_found)
        self.assertIn("cinematography", aspects_found)
        self.assertIn("plot", aspects_found)

    def test_evidence_store(self):
        store = ReviewEvidenceStore()
        store.add_evidence(
            item_id=101,
            aspect="cinematography",
            polarity=0.95,
            text="Mesmerizing visuals and camera work.",
            citation_id="part-0001.parquet:42",
        )
        retrieved = store.retrieve(item_id=101, aspect="cinematography")
        self.assertEqual(len(retrieved), 1)
        self.assertEqual(retrieved[0]["citation_id"], "part-0001.parquet:42")


class TestExplanationsAndCriticBridge(unittest.TestCase):
    def test_citation_validator(self):
        text = "We recommend this movie because of its great visuals [part-0001.parquet:42]."
        valid_cits = ["part-0001.parquet:42", "part-0002.parquet:10"]
        is_valid, found, invalid = CitationValidator.validate(text, valid_cits)
        self.assertTrue(is_valid)
        self.assertEqual(found, ["part-0001.parquet:42"])
        self.assertEqual(invalid, [])

    def test_critic_bridge(self):
        verifier = ExplanationVerifier(provider=MockProvider())
        review_evidence = [{
            "citation_id": "part-0001.parquet:42",
            "text": "The cinematography is spectacular.",
            "aspect": "cinematography",
        }]
        text = "Recommended for its praised cinematography: \"The cinematography is spectacular.\" [part-0001.parquet:42]"
        res = verifier.verify_packet(
            movie_title="Arrival",
            explanation_text=text,
            review_evidence=review_evidence,
            user_telemetry_context="Preferred Sci-Fi, hover time 2200ms",
        )
        self.assertTrue(res["structural_citations_valid"])
        self.assertIn("part-0001.parquet:42", res["citations_found"])
        self.assertGreaterEqual(res["faithfulness_score"], 0.8)

    def test_critic_bridge_auto_refinement(self):
        verifier = ExplanationVerifier(provider=MockProvider())
        review_evidence = [{
            "citation_id": "part-0001.parquet:1157130",
            "text": "Compelling narrative and memorable performances elevate Ex Machina.",
            "aspect": "acting",
        }]
        ungrounded_text = "Ex Machina is recommended based on collaborative filtering affinity. Ex Machina was released in 2015."
        res = verifier.verify_packet(
            movie_title="Ex Machina",
            explanation_text=ungrounded_text,
            review_evidence=review_evidence,
            auto_refine=True,
        )
        self.assertTrue(res["is_valid"])
        self.assertTrue(res["was_refined"])
        self.assertEqual(res["initial_verdict"], "REJECTED")
        self.assertEqual(res["verdict"], "ACCEPTED")
        self.assertGreaterEqual(res["faithfulness_score"], 0.95)
        self.assertTrue(res["structural_citations_valid"])
        self.assertIn("part-0001.parquet:1157130", res["citations_found"])


if __name__ == "__main__":
    unittest.main()
