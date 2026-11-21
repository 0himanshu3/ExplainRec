# 🚀 CineMatch Research Pipeline Colab Integration Guide

This guide details how to run the production backend server for **CineMatch** directly from the Google Colab research notebook ([`notebooks/pipeline_full_research.ipynb`](file:///Users/krishnakaushal/Desktop/btech-project/notebooks/pipeline_full_research.ipynb)) and connect it to your local React web application.

---

## 🏛️ 1. The 5-Stage Production Architecture

The backend serves the artifacts produced by the research pipeline:
1. **Stage 1 (Sequence Integrity & Seen Masking):** 5-core filtered Amazon & MovieLens interactions with strict temporal splits.
2. **Stage 2 (Aspect Extraction & Sentiment Mining):** Aspect polarities (`item_aspect_profiles.parquet`) across cinematic facets (*acting*, *cinematography*, *plot*, *pacing*, etc.) with VADER and Transformer ABSA.
3. **Stage 3 (Multi-Retriever Ensemble):** Implicit ALS, EASE linear autoencoders, and ItemKNN fused via **Reciprocal Rank Fusion (RRF)** stored in `candidate_pool.npz`.
4. **Stage 4 (Review Evidence Store & Grounded RAG):** Verifiable sentence-level quotes indexed in `item_aspect_evidence.parquet` with permanent citation IDs (`[part-0001.parquet:42]`).
5. **Stage 5 & Critic Agent (Production Serving & Fact-Checking):** High-throughput FastAPI serving ([`backend/colab_launcher.py`](file:///Users/krishnakaushal/Desktop/btech-project/backend/colab_launcher.py)) with real-time **Mood Swings** session re-ranking and two-tier **Critic Agent** verification.

---

## 📦 2. Model Bundle Components (`backend/model_bundle/`)

| File | Purpose | Size / Rows |
| :--- | :--- | :--- |
| `meta_items.parquet` | Canonical catalog metadata (`movieId`, `title`, `genres`) | 9,742 titles |
| `candidate_pool.npz` | Precomputed multi-retriever candidate pool (`eval_users`, `candidate_pool`) | RRF top candidates |
| `item_aspect_profiles.parquet` | Aspect-level sentiment polarity and praise ratios | 1,200 aspect rows |
| `user_aspect_profiles.parquet` | User-level discussion salience and aspect affinities | 400 user rows |
| `item_aspect_evidence.parquet` | Indexed review sentences with structural citation IDs | 900 verified quotes |
| `recommendation_explanations.jsonl` | Pre-generated, grounded LLM explanations | Precomputed cache |

---

## ⚡ 3. How to Launch in Google Colab (Cells 126–131)

### Step 1: Install Serving Dependencies (Cell 126 & 127)
```python
!pip install -q fastapi "uvicorn[standard]" pyngrok pandas pyarrow "numpy<2"
```

### Step 2: Set ngrok Auth Token (Cell 128)
Get your token from the [ngrok Dashboard](https://dashboard.ngrok.com/get-started/your-authtoken).

You can store it securely in Colab's left sidebar (🔑 **Secrets**) under `NGROK_AUTHTOKEN`, or enter it interactively:
```python
import os, getpass
try:
    from google.colab import userdata
    token = userdata.get("NGROK_AUTHTOKEN") or userdata.get("NGROK_AUTH_TOKEN")
except Exception:
    token = None

if not token:
    token = os.getenv("NGROK_AUTHTOKEN") or os.getenv("NGROK_AUTH_TOKEN")
if not token:
    token = getpass.getpass("Enter your ngrok auth token: ")

os.environ["NGROK_AUTHTOKEN"] = token
os.environ["NGROK_AUTH_TOKEN"] = token
```

### Step 3: Run the Production Server (Cell 131)
```python
%cd /content
!python backend/colab_launcher.py --bundle /content/backend/model_bundle --ngrok
```

The server prints:
```text
======================================================================
🎬 CineMatch Production Model Server Launching...
📦 Model Bundle Path: /content/backend/model_bundle
======================================================================
  ✓ Loaded metadata: 9742 items
  ✓ Loaded item aspect profiles: 1200 rows
  ✓ Loaded user aspect profiles: 400 rows
  ✓ Loaded review evidence store
  ✓ Loaded multi-retriever candidate pool
  ✓ Loaded precomputed explanations

======================================================================
🚀 CineMatch Colab Production Server is LIVE!
👉 Public API URL: https://xxxx-xx-xx.ngrok-free.app
👉 Health Check:  https://xxxx-xx-xx.ngrok-free.app/health
======================================================================
```

---

## 🌐 4. Connecting in the CineMatch Frontend

1. Start your local frontend:
   ```bash
   cd frontend
   npm run dev
   ```
2. Open the app: **`http://localhost:5173`**
3. In the top navbar, click **Connect Colab** (or navigate to **Dashboard**).
4. Paste the public ngrok URL (`https://xxxx-xx-xx.ngrok-free.app`).
5. Click **Save & Connect**. The indicator turns green (**Colab AI Active**).

---

## 📡 5. Available API Endpoints

### `GET /health`
Verifies server health and bundle loading status.
```json
{
  "status": "healthy",
  "service": "CineMatch Colab Model Server",
  "bundle_loaded": true,
  "meta_items_count": 9742,
  "precomputed_explanations": 20
}
```

### `POST /recommend`
Evaluates multi-model candidate pool and dynamically re-ranks candidates using real-time session telemetry.
- **Request Body:**
  ```json
  {
    "user_id": 1,
    "behavior": {
      "preferred_genres_session": ["Action", "Sci-Fi"],
      "search_queries": ["Batman"],
      "watchlist_movie_ids": [10, 42]
    }
  }
  ```
- **Response:**
  Returns top-8 scored candidates with persona score, session mood score, aspect scores, reasons, and review evidence quotes.

### `POST /explain`
Returns on-demand grounded explanation with verifiable structural citations.
- **Request Body:** `{"movie_id": 6, "movie_title": "Heat"}`
- **Response:** Grounded text with citation IDs and `structural_citations_valid: true`.

### `POST /verify`
Invokes the **Critic Agent** (`critic_agent.pipeline_bridge.ExplanationVerifier`) to decompose claims into atomic statements, check NLI factual grounding against review evidence, and ensure zero hallucinations.
- **Request Body:**
  ```json
  {
    "movie_id": 6,
    "movie_title": "Heat",
    "explanation": "Recommended for its praised cinematography: \"Visually stunning camera work and mesmerizing lighting elevate every single scene.\" [part-0001.parquet:60]"
  }
  ```
- **Response:**
  Full critique report with `is_valid`, `faithfulness_score`, `verdict: "ACCEPTED"`, and breakdown of each atomic claim.

---

## 💻 6. Running Locally (Without Colab)

You can run the exact same production server locally using the local bundle:
```bash
python backend/colab_launcher.py --bundle backend/model_bundle --port 8000
```
