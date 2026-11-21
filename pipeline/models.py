"""
CineMatch Stage 5B Candidate Retrievers & Evaluation Metrics.
Implements:
  - ALSModel (Implicit Alternating Least Squares)
  - EASEModel (Embarrassingly Shallow Autoencoders for Sparse Data)
  - ItemKNNModel (Cosine / normalized item-item co-occurrence)
  - ReciprocalRankFusion (RRF Candidate Merging)
  - Ranking Metrics: HR@K, NDCG@K, MRR
"""

from __future__ import annotations
import numpy as np
import scipy.sparse as sp
from typing import Dict, List, Optional, Tuple, Union
try:
    from sklearn.preprocessing import normalize
except ImportError:
    def normalize(matrix: sp.csr_matrix, axis: int = 1) -> sp.csr_matrix:
        """Fallback L2 normalizer using pure scipy.sparse."""
        if not sp.issparse(matrix):
            matrix = sp.csr_matrix(matrix)
        matrix = matrix.astype(np.float32)
        norm = np.asarray(sp.linalg.norm(matrix, axis=axis)).ravel()
        norm[norm == 0] = 1.0
        return (sp.diags(1.0 / norm) @ matrix).tocsr()


def to_csr(df, n_users: Optional[int] = None, n_items: Optional[int] = None) -> sp.csr_matrix:
    """Construct a CSR user-item interaction matrix from a DataFrame."""
    u = df["u"].to_numpy(dtype=np.int64)
    i = df["i"].to_numpy(dtype=np.int64)
    shape = (
        n_users if n_users is not None else int(u.max()) + 1,
        n_items if n_items is not None else int(i.max()) + 1,
    )
    return sp.csr_matrix(
        (np.ones(len(df), dtype=np.float32), (u, i)),
        shape=shape,
        dtype=np.float32,
    )


class ALSModel:
    """
    Implicit Alternating Least Squares (ALS) Collaborative Filtering.
    Learns latent factors U and V by optimizing confidence-weighted implicit feedback.
    """
    def __init__(self, factors: int = 128, reg: float = 0.01, iters: int = 15, alpha: float = 80.0, seed: int = 42):
        self.factors = factors
        self.reg = reg
        self.iters = iters
        self.alpha = alpha
        self.seed = seed
        self.U: Optional[np.ndarray] = None
        self.V: Optional[np.ndarray] = None
        self.model = None

    def fit(self, X: Union[sp.csr_matrix, Any], show_progress: bool = False):
        try:
            from implicit.als import AlternatingLeastSquares
        except ImportError:
            raise ImportError("Please install `implicit`: pip install implicit")

        self.model = AlternatingLeastSquares(
            factors=self.factors,
            regularization=self.reg,
            iterations=self.iters,
            random_state=self.seed,
        )
        conf_matrix = (X if sp.issparse(X) else to_csr(X)) * self.alpha
        self.model.fit(conf_matrix, show_progress=show_progress)
        self.U = np.asarray(self.model.user_factors, dtype=np.float32)
        self.V = np.asarray(self.model.item_factors, dtype=np.float32)
        return self

    def score(self, users: np.ndarray) -> np.ndarray:
        if self.U is None or self.V is None:
            raise ValueError("Model has not been fitted yet.")
        return (self.U[users] @ self.V.T).astype(np.float32)


class EASEModel:
    """
    Embarrassingly Shallow Autoencoders for Sparse Data (EASE).
    Closed-form solution: P = (X^T X + λI)^(-1), B = -P / diag(P), B_ii = 0.
    """
    def __init__(self, topn: int = 15000, lam: float = 500.0):
        self.topn = topn
        self.lam = lam
        self.items: Optional[np.ndarray] = None
        self.B: Optional[np.ndarray] = None
        self.popn: Optional[np.ndarray] = None
        self.X: Optional[sp.csr_matrix] = None
        self.n_items: int = 0

    def fit(self, X: Union[sp.csr_matrix, Any]):
        X_csr = X if sp.issparse(X) else to_csr(X)
        self.X = X_csr
        self.n_items = X_csr.shape[1]
        
        pop = np.asarray(X_csr.sum(0)).ravel()
        n_select = min(self.topn, self.n_items)
        self.items = np.argsort(-pop)[:n_select]
        max_pop = max(float(pop.max()), 1.0)
        self.popn = (pop[self.items] / max_pop).astype(np.float32)

        Xs = X_csr[:, self.items]
        G = (Xs.T @ Xs).toarray().astype(np.float32)
        G[np.diag_indices_from(G)] += self.lam
        P = np.linalg.inv(G)
        del G
        
        diag_P = np.diag(P).copy()
        diag_P[diag_P == 0] = 1e-12
        B = P / (-diag_P)
        B[np.diag_indices_from(B)] = 0.0
        self.B = B.astype(np.float32)
        return self

    def score(self, users: np.ndarray) -> np.ndarray:
        if self.B is None or self.X is None or self.items is None:
            raise ValueError("Model has not been fitted yet.")
        out = np.full((len(users), self.n_items), -1e9, dtype=np.float32)
        out[:, self.items] = (self.X[users][:, self.items] @ self.B) + 1e-6 * self.popn
        return out


class ItemKNNModel:
    """
    Item-to-Item Collaborative Filtering with chunked cosine similarity.
    """
    def __init__(self, k: int = 400, chunk: int = 1000, user_weight: bool = False):
        self.k = k
        self.chunk = chunk
        self.user_weight = user_weight
        self.X: Optional[sp.csr_matrix] = None
        self.S: Optional[sp.csr_matrix] = None
        self.n_items: int = 0

    def fit(self, X: Union[sp.csr_matrix, Any]):
        X_csr = X if sp.issparse(X) else to_csr(X)
        self.X = X_csr
        self.n_items = X_csr.shape[1]

        history_len = np.asarray(X_csr.sum(1)).ravel()
        weights = 1.0 / np.sqrt(np.maximum(history_len, 1.0)) if self.user_weight else np.ones_like(history_len)
        Xt = normalize((sp.diags(weights.astype(np.float32)) @ X_csr).T.tocsr(), axis=1)
        XtT = Xt.T.tocsr()

        rows, cols, values = [], [], []
        for start in range(0, self.n_items, self.chunk):
            end = min(start + self.chunk, self.n_items)
            S_chunk = (Xt[start:end] @ XtT).tocsr()
            for local_row in range(S_chunk.shape[0]):
                item_id = start + local_row
                lo, hi = S_chunk.indptr[local_row], S_chunk.indptr[local_row + 1]
                cand_ids = S_chunk.indices[lo:hi]
                cand_scores = S_chunk.data[lo:hi]

                keep = cand_ids != item_id
                cand_ids = cand_ids[keep]
                cand_scores = cand_scores[keep]

                if len(cand_ids) > self.k:
                    top_part = np.argpartition(-cand_scores, self.k)[:self.k]
                    cand_ids = cand_ids[top_part]
                    cand_scores = cand_scores[top_part]

                rows.extend([item_id] * len(cand_ids))
                cols.extend(cand_ids)
                values.extend(cand_scores)

        self.S = sp.csr_matrix(
            (values, (rows, cols)),
            shape=(self.n_items, self.n_items),
            dtype=np.float32,
        )
        return self

    def score(self, users: np.ndarray) -> np.ndarray:
        if self.S is None or self.X is None:
            raise ValueError("Model has not been fitted yet.")
        return (self.X[users] @ self.S).toarray().astype(np.float32)


class ReciprocalRankFusion:
    """
    Reciprocal Rank Fusion (RRF) Candidate Merger.
    Combines ranked lists from diverse retrievers (ALS, EASE, kNN) using:
      Score(item) = sum_{model} [ 1 / (c + rank_{model}(item)) ]
    """
    def __init__(self, c: float = 60.0, depth: int = 150):
        self.c = c
        self.depth = depth

    def fuse(
        self,
        ranked_lists: Dict[str, np.ndarray],
        entity_map: Optional[Dict[int, int]] = None,
        exclude_seen: Optional[Dict[int, set]] = None,
    ) -> List[Tuple[int, float, Dict[str, int]]]:
        """
        Fuse multiple candidate ranked lists for a single user.
        
        Args:
            ranked_lists: Mapping from retriever name to array of candidate item IDs.
            entity_map: Optional item_id -> entity_id map for deduplicating variants.
            exclude_seen: Set of already consumed entity or item IDs to exclude.
            
        Returns:
            List of (item_id, rrf_score, {model_name: rank}) sorted descending by score.
        """
        exclude = exclude_seen or set()
        item_scores: Dict[int, float] = {}
        item_ranks: Dict[int, Dict[str, int]] = {}
        entity_seen: set = set()

        for model_name, candidate_list in ranked_lists.items():
            for rank, item_id in enumerate(candidate_list[:self.depth], start=1):
                item_id = int(item_id)
                if item_id < 0:
                    continue
                entity_id = entity_map.get(item_id, item_id) if entity_map else item_id
                if entity_id in exclude:
                    continue

                if item_id not in item_scores:
                    item_scores[item_id] = 0.0
                    item_ranks[item_id] = {}

                item_scores[item_id] += 1.0 / (self.c + rank)
                item_ranks[item_id][model_name] = rank

        # Sort items descending by score
        sorted_items = sorted(item_scores.items(), key=lambda x: x[1], reverse=True)
        
        # Deduplicate on entity if entity_map provided
        fused = []
        for item_id, score in sorted_items:
            entity_id = entity_map.get(item_id, item_id) if entity_map else item_id
            if entity_id in entity_seen:
                continue
            entity_seen.add(entity_id)
            fused.append((item_id, score, item_ranks[item_id]))

        return fused


def evaluate_ranking(
    target_ranks: np.ndarray,
    eligible_positions: Optional[np.ndarray] = None,
) -> Dict[str, float]:
    """
    Computes standard ranking evaluation metrics: HR@K, NDCG@K, MRR.
    """
    ranks = target_ranks if eligible_positions is None else target_ranks[eligible_positions]
    valid = ranks > 0
    
    def safe_ndcg(r: np.ndarray, k: int) -> float:
        in_k = (r > 0) & (r <= k)
        gains = np.zeros(len(r), dtype=np.float64)
        gains[in_k] = 1.0 / np.log2(r[in_k] + 1)
        return float(gains.mean()) if len(r) > 0 else 0.0

    def safe_mrr(r: np.ndarray) -> float:
        rr = np.zeros(len(r), dtype=np.float64)
        v = r > 0
        rr[v] = 1.0 / r[v]
        return float(rr.mean()) if len(r) > 0 else 0.0

    return {
        "HR@10": float(((ranks > 0) & (ranks <= 10)).mean()) if len(ranks) > 0 else 0.0,
        "HR@20": float(((ranks > 0) & (ranks <= 20)).mean()) if len(ranks) > 0 else 0.0,
        "HR@50": float(((ranks > 0) & (ranks <= 50)).mean()) if len(ranks) > 0 else 0.0,
        "NDCG@10": safe_ndcg(ranks, 10),
        "NDCG@20": safe_ndcg(ranks, 20),
        "MRR": safe_mrr(ranks),
    }
