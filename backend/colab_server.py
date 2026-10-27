"""
🎬 CineMatch - Google Colab Model Serving & Hybrid Re-Ranking Script
====================================================================
Tailored specifically for your MovieLens Collaborative Filtering + Hybrid SVD Notebook!

Variables used directly from your notebook:
  - `model_v2`                  (Your trained Surprise SVD model from Cell 15)
  - `train_ratings_v2`          (Your train ratings DataFrame from Cell 13)
  - `movies`                    (Your MovieLens movies DataFrame from Cell 3)
  - `tags`                      (Your MovieLens tags DataFrame from Cell 3)
  - `get_weighted_genre_preferences_2` (Your genre preference function from Cell 25)
  - `calculate_genre_score_2`          (Your genre score function from Cell 26)
  - `get_user_tag_preferences_2`       (Your tag preference function from Cell 27)
  - `calculate_tag_score_2`            (Your tag score function from Cell 28)

How this handles "Mood Swings":
--------------------------------
1. Calculates historical persona for user_id (SVD + historical genre weights + tags).
2. Extracts real-time session signals (session genre clicks, live search queries, watchlist).
3. If the user exhibits mood swings (e.g. searching Horror or clicking thriller pills),
   the dynamic session mood weight dynamically boosts relevant candidates.
4. Returns top recommendations with transparent match reasons!
"""

# ── 1. Install required serving packages (run in Colab) ──────────────────────
# !pip install -q fastapi uvicorn pyngrok nest_asyncio pydantic

import os
from typing import List, Optional, Dict, Any, Union
from pydantic import BaseModel
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import nest_asyncio
import uvicorn
import pandas as pd
import numpy as np

# ── 2. FastAPI App Setup & CORS ──────────────────────────────────────────────
app = FastAPI(
    title="CineMatch Colab Recommender API",
    description="Live inference server bridging Surprise SVD model with real-time session mood swings",
    version="2.0.0"
)

# Enable CORS so your local Vite React frontend (http://localhost:5173) can query it
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── 3. Request / Response Data Schemas ────────────────────────────────────────
class BehaviorData(BaseModel):
    movies_viewed_this_session: Optional[int] = 0
    genre_clicks: Optional[List[str]] = []
    preferred_genres_session: Optional[List[str]] = []
    search_queries: Optional[List[str]] = []
    search_count: Optional[int] = 0
    trailer_watches: Optional[int] = 0
    watchlist_adds: Optional[int] = 0
    avg_hover_time_ms: Optional[float] = 0.0
    scroll_depth_avg: Optional[float] = 0.0
    session_duration_sec: Optional[int] = 0
    watchlist_size: Optional[int] = 0
    watchlist_movie_ids: Optional[List[Union[int, str]]] = []

class RecommendRequest(BaseModel):
    session_id: Optional[str] = "anon_session"
    user_id: Optional[Union[int, str]] = 1
    behavior: Optional[BehaviorData] = BehaviorData()
    context: Optional[Dict[str, Any]] = {}
    user_history: Optional[Dict[str, Any]] = {}

class MovieRecommendation(BaseModel):
    id: int
    title: str
    score: float
    reason: str
    persona_score: float
    mood_score: float
    genres: List[str]

class RecommendResponse(BaseModel):
    status: str
    user_id: Optional[Union[int, str]]
    model_source: str
    weights: Dict[str, float]
    recommendations: List[MovieRecommendation]


# ── 4. Core Dynamic Mood Swings Re-ranking Logic ─────────────────────────────
def dynamic_hybrid_recommend_with_session(
    target_user_id: int,
    behavior: BehaviorData,
    n: int = 8,
    model=None,
    train_ratings_df=None,
    movies_df=None,
    tags_df=None
):
    """
    Blends:
      A. Long-term User Persona: SVD (40%) + Historical Genres (30%) + Historical Tags (30%)
      B. Real-time Session Mood Swings: Current session genres + Live searches + Hover interest
    """
    # Auto-resolve notebook globals if not passed explicitly
    if model is None:
        model = globals().get('model_v2')
    if train_ratings_df is None:
        train_ratings_df = globals().get('train_ratings_v2')
    if movies_df is None:
        movies_df = globals().get('movies')
    if tags_df is None:
        tags_df = globals().get('tags')

    if model is None or movies_df is None or train_ratings_df is None:
        raise ValueError("Missing trained model_v2 or movies DataFrame. Please run prior notebook cells.")

    # 1. Filter out movies already rated by user in training data
    rated_movies = set(train_ratings_df[train_ratings_df["userId"] == target_user_id]["movieId"])

    # Also filter out movies already added to session Watchlist in frontend
    if behavior and behavior.watchlist_movie_ids:
        for w_id in behavior.watchlist_movie_ids:
            try:
                rated_movies.add(int(w_id))
            except (ValueError, TypeError):
                pass

    # 2. Get Candidate Movies
    candidates = movies_df[~movies_df["movieId"].isin(rated_movies)].copy()
    if candidates.empty:
        candidates = movies_df.copy()

    # Pre-select top candidate pool to keep latency under 150ms
    # We sample a diverse pool of 400 candidates
    if len(candidates) > 400:
        candidates = candidates.sample(n=400, random_state=42)

    # 3. Calculate SVD Predicted Rating
    candidates["svd_score"] = candidates["movieId"].apply(
        lambda m_id: model.predict(target_user_id, m_id).est
    )

    # 4. Calculate Historical Genre Score (User Persona)
    genre_func = globals().get('get_weighted_genre_preferences_2')
    calc_genre_func = globals().get('calculate_genre_score_2')
    if callable(genre_func) and callable(calc_genre_func):
        genre_preferences = genre_func(target_user_id, train_ratings_df, movies_df)
        candidates["genre_score"] = candidates["genres"].apply(
            lambda g: calc_genre_func(g, genre_preferences)
        )
    else:
        candidates["genre_score"] = 0.0

    # 5. Calculate Historical Tag Score (User Persona)
    tag_func = globals().get('get_user_tag_preferences_2')
    calc_tag_func = globals().get('calculate_tag_score_2')
    if callable(tag_func) and callable(calc_tag_func) and tags_df is not None:
        tag_preferences = tag_func(target_user_id, train_ratings_df, tags_df)
        candidates["tag_score"] = candidates["movieId"].apply(
            lambda m_id: calc_tag_func(m_id, tags_df, tag_preferences)
        )
    else:
        candidates["tag_score"] = 0.0

    # 6. Normalize Persona Sub-scores (0 to 1)
    for col in ["svd_score", "genre_score", "tag_score"]:
        min_v = candidates[col].min()
        max_v = candidates[col].max()
        if max_v > min_v:
            candidates[f"{col}_norm"] = (candidates[col] - min_v) / (max_v - min_v)
        else:
            candidates[f"{col}_norm"] = 0.5

    # Composite User Persona Score (Matching notebook weights: 0.4 SVD, 0.3 Genre, 0.3 Tag)
    candidates["persona_score"] = (
        0.40 * candidates["svd_score_norm"] +
        0.30 * candidates["genre_score_norm"] +
        0.30 * candidates["tag_score_norm"]
    )

    # 7. Dynamic Session Mood Score (Mood Swings detection)
    session_genres = [g.strip().lower() for g in (behavior.preferred_genres_session or []) if g.strip()]
    search_queries = [q.strip().lower() for q in (behavior.search_queries or []) if len(q.strip()) >= 2]

    def compute_mood(row):
        m_genres = [g.lower() for g in str(row["genres"]).split("|")]
        m_title = str(row["title"]).lower()

        g_score = 0.0
        if session_genres:
            overlap = sum(1 for g in m_genres if g in session_genres)
            g_score = overlap / len(session_genres)

        s_score = 0.0
        if search_queries:
            for q in search_queries[-4:]:
                if q in m_title:
                    s_score = 1.0
                    break
                elif any(q in g for g in m_genres):
                    s_score = max(s_score, 0.6)

        return min(1.0, 0.70 * g_score + 0.30 * s_score)

    candidates["mood_score"] = candidates.apply(compute_mood, axis=1)

    # 8. Adaptive Dynamic Weighting (Alpha vs Beta)
    has_session_mood = bool(len(session_genres) > 0 or len(search_queries) > 0 or (behavior.movies_viewed_this_session or 0) > 2)
    if has_session_mood:
        alpha = 0.45  # Blended Persona weight
        beta  = 0.55  # Real-time Mood Swings weight
    else:
        alpha = 1.00  # 100% Pure Model Recommender (SVD 40% + Genre 30% + Tag 30%)
        beta  = 0.00  # No session bias yet

    candidates["final_score"] = (alpha * candidates["persona_score"]) + (beta * candidates["mood_score"])

    # 9. Format recommendations with Explainable AI reasons
    top_candidates = candidates.sort_values(by="final_score", ascending=False).head(n)

    results = []
    for _, row in top_candidates.iterrows():
        reasons = []
        matched_mood = [g for g in str(row["genres"]).split("|") if g.lower() in session_genres]
        if matched_mood:
            reasons.append(f"Current {', '.join(matched_mood[:2])} mood")
        if search_queries and any(q in str(row["title"]).lower() for q in search_queries[-3:]):
            reasons.append("Matches recent search")
        if row["svd_score_norm"] >= 0.75:
            reasons.append(f"SVD Persona Favorite (User #{target_user_id})")
        elif row["genre_score_norm"] >= 0.7:
            reasons.append("Historical genre affinity")

        reason_str = " · ".join(reasons) if reasons else "Top Hybrid Recommendation"

        results.append(MovieRecommendation(
            id=int(row["movieId"]),
            title=str(row["title"]),
            score=round(float(row["final_score"]), 3),
            reason=reason_str,
            persona_score=round(float(row["persona_score"]), 3),
            mood_score=round(float(row["mood_score"]), 3),
            genres=[g for g in str(row["genres"]).split("|") if g != "(no genres listed)"]
        ))

    return results, {"persona": alpha, "session_mood": beta}


# ── 5. Endpoints ─────────────────────────────────────────────────────────────
@app.get("/health")
def health_check():
    has_model = 'model_v2' in globals()
    has_movies = 'movies' in globals()
    return {
        "status": "healthy" if (has_model and has_movies) else "warning",
        "service": "CineMatch Colab Model API",
        "model_loaded": has_model,
        "dataset_loaded": has_movies,
        "algorithm": "Surprise SVD + Historical Hybrid + Dynamic Session Mood Swings"
    }

@app.post("/recommend", response_model=RecommendResponse)
def get_recommendations(req: RecommendRequest):
    behavior = req.behavior or BehaviorData()
    
    # Parse User ID
    try:
        user_id = int(req.user_id) if req.user_id is not None else 1
    except (ValueError, TypeError):
        user_id = 1

    recs, weights = dynamic_hybrid_recommend_with_session(
        target_user_id=user_id,
        behavior=behavior,
        n=8
    )

    return RecommendResponse(
        status="success",
        user_id=user_id,
        model_source="Colab Surprise SVD + Dynamic Session Reranker",
        weights=weights,
        recommendations=recs
    )


# ── 6. Start Server in Google Colab with ngrok ────────────────────────────────
def start_server_in_colab(ngrok_auth_token: Optional[str] = None, port: int = 8000):
    import threading
    import time
    from pyngrok import ngrok

    # 1. Safely handle auth token (ignore if already set in config)
    if ngrok_auth_token:
        try:
            ngrok.set_auth_token(ngrok_auth_token)
        except Exception:
            pass  # Token is already configured in ~/.config/ngrok/ngrok.yml

    # 2. Reset any previous tunnels and kill stale port listeners
    try:
        os.system(f"fuser -k {port}/tcp > /dev/null 2>&1")
        ngrok.kill()
        time.sleep(1)
    except Exception:
        pass

    # 3. Start Uvicorn in a daemon background thread (prevents IPython loop collisions)
    def serve():
        uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")

    server_thread = threading.Thread(target=serve, daemon=True)
    server_thread.start()
    time.sleep(1.5)

    # 4. Connect ngrok tunnel
    tunnel = ngrok.connect(port)
    public_url = tunnel.public_url
    if public_url.startswith("http://"):
        public_url = public_url.replace("http://", "https://")

    print("\n" + "="*70)
    print("🚀 CineMatch Colab Server is LIVE!")
    print(f"👉 Public API URL: {public_url}")
    print(f"👉 Health Check:  {public_url}/health")
    print("="*70)
    print("\nNext step: Copy the Public API URL above and paste it in CineMatch Frontend!\n")

    return public_url


if __name__ == "__main__":
    # Paste your ngrok auth token here: https://dashboard.ngrok.com/get-started/your-authtoken
    MY_NGROK_TOKEN = "3LHy4A6yiBgiHFn0L5dfs5LqAhm_6NCcyg5hxW7KBhUsFvfSe"
    start_server_in_colab(ngrok_auth_token=MY_NGROK_TOKEN, port=8000)
