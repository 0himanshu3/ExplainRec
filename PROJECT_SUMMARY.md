# 🎬 CineMatch — Explainable Movie Recommender & Behavioral Telemetry System
## Complete System Architecture & Implementation Summary

---

## 📌 1. Project Overview & Research Continuity

**CineMatch** is an explainable, real-time movie recommendation platform designed to bridge:
1. **Multi-Model Candidate Retrieval** (ALS, EASE, ItemKNN) fused via **Reciprocal Rank Fusion (RRF)**.
2. **Aspect-Level Sentiment Mining** (VADER & Transformer ABSA) across user reviews.
3. **Retrieval-Augmented Explanations (RAG)** with strict **structural review citations** (`[file.parquet:id]`).
4. **An LLM Critic Agent** implementing an **Actor-Critic (Reflexion) closed loop** to verify claims and eliminate hallucinations.
5. **Real-Time In-Session Telemetry** capturing micro-interactions (hover duration, search velocity, genre pills) to dynamically adapt to **"Mood Swings"**.

---

## 🏛️ 2. The 5-Stage Research Architecture (From Colab Research Pipeline)

The core machine learning and explainability pipeline is organized into five scientific stages:

### Stage 1: Data Preprocessing & Sequential Integrity Verification
- **Dataset:** Amazon Movies & TV 5-Core Benchmark (ensures users and items have $\ge 5$ interactions).
- **Temporal Split:** Strict temporal splitting ($Train \le Valid \le Test$) to prevent future leakage.
- **Seen-Item Masks:** Guarantees that items consumed during training are never evaluated as new recommendations.

### Stage 2: Aspect Extraction & Sentiment Profiling
- **Lexicon:** Matches review sentences across key cinematic aspects: `acting`, `plot`, `cinematography`, `characters`, `pacing`, `dialogue`, `music`, `atmosphere`, `directing`.
- **Sentiment Polarity:** Compares **VADER** and **Transformer ABSA** against a human-labelled gold set.
- **Profiles:**
  - `item_aspect_profiles.parquet`: Aspect polarity and praise ratios for each title.
  - `user_aspect_profiles.parquet`: Discussion salience and affinity per user.

### Stage 3: Multi-Model Candidate Retrieval
Fits diverse recommendation algorithms with complementary inductive biases:
1. **ALSModel (Implicit Alternating Least Squares):** Learns latent user and item factor matrices $U$ and $V$.
2. **EASEModel (Embarrassingly Shallow Autoencoders):** Closed-form linear autoencoder $B = -P / \text{diag}(P)$ with $L_2$ regularization.
3. **ItemKNNModel:** Chunked cosine item-to-item similarity matrix.

### Stage 4: Review Evidence Store & Grounded Explanations
- **Evidence Store (`pipeline/evidence.py`):** Indexes authentic review sentences with persistent citation IDs (`[part-0001.parquet:42]`).
- **RAG Generation (`pipeline/explanations.py`):** Feeds retrieved evidence quotes into an LLM (Qwen2.5-3B, Gemini, or OpenAI) to generate concise rationales with citations.
- **Structural Citation Verification:** Validates that every citation in the explanation matches a real retrieved review excerpt.

### Stage 5: Candidate Fusion, Held-Out Evaluation, and Production Serving
- **Reciprocal Rank Fusion (RRF):**
  $$\text{Score}_{\text{RRF}}(i) = \sum_{m \in \{\text{ALS}, \text{EASE}, \text{ItemKNN}\}} \frac{1}{60 + \text{rank}_m(i)}$$
- **Held-Out Test Metrics:** Evaluates Candidate Pool Recall, HR@10, HR@50, NDCG@10, and MRR.
- **Production Serving (`backend/colab_launcher.py`):** Loads the precomputed model bundle (`meta_items.parquet`, `candidate_pool.npz`, `item_aspect_profiles.parquet`, `item_aspect_evidence.parquet`) and serves predictions via FastAPI and ngrok.

---

## ⚖️ 3. The LLM Critic Agent (Fact-Checker & Hallucination Police)

Located in [`critic_agent/`](file:///Users/krishnakaushal/Desktop/btech-project/critic_agent/):
- **Atomic Claim Decomposition:** Breaks draft LLM explanations into atomic factual statements.
- **NLI Grounding:** Verifies each claim against review evidence and user telemetry (`SUPPORTED`, `CONTRADICTED`, `UNSUPPORTED`).
- **Mathematical Scoring:**
  $$\text{Score} = \max\left(0, \left(0.70 \times \text{Faithfulness} + 0.30 \times \text{Relevance}\right) - \left(0.25 \times N_{\text{contradicted}}\right)\right)$$
- **Reflexion Loop:** If verdict is not `ACCEPTED` ($\text{Faithfulness} < 0.95$), the Critic provides targeted fixes to the Generator to revise the text until it converges.

---

## ⚡ 4. Dynamic "Mood Swings" Re-Ranking & Real-Time Telemetry

Located in [`frontend/src/context/MovieContext.jsx`](file:///Users/krishnakaushal/Desktop/btech-project/frontend/src/context/MovieContext.jsx):

### The "Mood Swings" Problem & Solution
- **The Problem:** A user might historically love Sci-Fi, but tonight is in the mood for Comedy. Standard collaborative filtering relies purely on historical `user_id` and fails to react to this immediate shift.
- **The Solution:**
  1. The server extracts the historical persona ($S_{\text{persona}}$) from the multi-retriever candidate pool.
  2. The server extracts real-time session signals ($S_{\text{mood}}$) from active genre pills, search queries, and poster dwell times.
  3. The scores are dynamically fused:
     $$\text{FinalScore} = \alpha \cdot S_{\text{persona}} + \beta \cdot S_{\text{mood}}$$
     where $\beta$ automatically increases from $0.15 \to 0.60$ as browsing interaction velocity rises.

---

## 📂 5. Directory & File Map

```
btech-project/
├── .env.example                     # Centralized environment variable template
├── .gitignore                       # Prevents credential leakage
├── README.md                        # Quickstart and overview guide
├── PROJECT_SUMMARY.md               # Complete architecture document (this file)
│
├── 📁 notebooks/                    # Scientific Research & Production Notebooks
│   └── 📄 pipeline_full_research.ipynb   # 133-cell end-to-end research pipeline (Amazon 5-core, ALS/EASE/ItemKNN, ABSA, Qwen RAG)
│
├── 📁 pipeline/                     # Modular Python Implementation of Stages 1–5
│   ├── 📄 models.py                 # ALSModel, EASEModel, ItemKNNModel, RRF, Ranking Metrics
│   ├── 📄 aspects.py                # AspectExtractor, AspectProfiler (VADER & ABSA)
│   ├── 📄 evidence.py               # ReviewEvidenceStore with structural citations
│   ├── 📄 explanations.py           # GroundedExplanationGenerator, CitationValidator
│   └── 📄 test_pipeline.py          # Unit tests for the pipeline
│
├── 📁 critic_agent/                 # LLM Fact-Checker & Hallucination Police
│   ├── 📄 critic.py                 # CriticAgent (Atomic Claim Decomposition + NLI Grounding)
│   ├── 📄 generator.py              # GeneratorAgent (Initial drafting and critique revision)
│   ├── 📄 orchestrator.py           # ActorCriticOrchestrator (Multi-turn Reflexion loop)
│   ├── 📄 pipeline_bridge.py        # ExplanationVerifier (Citation + NLI validation)
│   ├── 📄 provider.py               # Unified client: Gemini API, OpenAI, or MockProvider
│   ├── 📄 schemas.py                # Pydantic V2 schemas (AtomicClaim, CritiqueReport, Verdict)
│   ├── 📄 cli.py                    # Rich interactive terminal UI and benchmark runner
│   └── 📄 test_critic.py            # Unit tests for the Critic Agent
│
├── 📁 backend/                      # Production Serving & Model Bundle
│   ├── 📄 colab_launcher.py         # Production server launching Stage 5 precomputed bundles (--bundle)
│   ├── 📄 README_COLAB.md           # Instructions for running in Google Colab with ngrok
│   └── 📁 model_bundle/             # Parquet & NPZ precomputed artifacts for immediate serving
│
└── 📁 frontend/                     # Cinematic Web Application (React 19 + Vite)
    ├── 📁 src/
    │   ├── 📁 context/MovieContext.jsx # In-session telemetry tracker & dynamic hybrid scorer
    │   ├── 📁 components/           # RecommendationPanel, BehaviorDebugPanel, Navbar
    │   ├── 📁 pages/                # Home, Browse, MovieDetail, Watchlist, Dashboard
    │   └── 📁 data/movies.js        # Rich catalog with genres & metadata matching model bundle
    └── 📄 package.json              # React 19, Lucide React, React Router 7, Vite
```

---

## 🏃 6. Running the Entire System

### Step 1: Run the Backend Server
```bash
./venv/bin/python backend/colab_launcher.py --bundle backend/model_bundle --port 8000
```

### Step 2: Run the Frontend
```bash
cd frontend
npm run dev
```
Open **`http://localhost:5173`** to interact with the full system.

### Step 3: Run the Critic Agent Demo
```bash
./venv/bin/python -m critic_agent.cli --demo
```
