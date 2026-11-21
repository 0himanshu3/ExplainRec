# 🎬 CineMatch — LLM-Based Explainable Movie Recommender System

[![Python 3.10+](https://img.shields.io/badge/python-3.10+-blue.svg)](https://www.python.org/)
[![React 19](https://img.shields.io/badge/react-19-cyan.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/vite-8-purple.svg)](https://vitejs.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg)](https://fastapi.tiangolo.com/)

A comprehensive B.Tech research project delivering an **end-to-end explainable movie recommendation platform**. CineMatch unites:
1. **Multi-Model Candidate Retrieval** (ALS, EASE, ItemKNN) fused via **Reciprocal Rank Fusion (RRF)**.
2. **Aspect-Level Sentiment Mining** (VADER & Transformer ABSA) across user reviews.
3. **Retrieval-Augmented Explanations (RAG)** featuring **structural review citations** (`[file.parquet:id]`).
4. **An LLM Critic Agent** implementing an **Actor-Critic (Reflexion) closed loop** to mathematically verify claims and eliminate hallucinations.
5. **Real-Time In-Session Telemetry** that captures micro-interactions (hover duration, search velocity, genre pills) to dynamically adapt to **"Mood Swings"**.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph DataEngine ["Stage 1 & 2: Data & Aspect Engine"]
        RawData["Amazon Reviews / MovieLens 5-Core"] --> TemporalSplit["Temporal Split (Train <= Valid <= Test)"]
        TemporalSplit --> ReviewMining["Aspect Extraction & Polarity (VADER / ABSA)"]
        ReviewMining --> Profiles["User & Item Aspect Profiles"]
        ReviewMining --> EvidenceStore["Review Evidence Store (with Citation IDs)"]
    end

    subgraph CandidateRetrievers ["Stage 3 & 5: Multi-Retriever Ensemble"]
        TemporalSplit --> ALS["ALS (Matrix Factorization)"]
        TemporalSplit --> EASE["EASE (Closed-Form Autoencoder)"]
        TemporalSplit --> KNN["ItemKNN (Cosine Similarity)"]
        ALS & EASE & KNN --> RRF["Reciprocal Rank Fusion (RRF)"]
    end

    subgraph RealTimeTelemetry ["Live Interaction & Serving Layer"]
        WebUI["CineMatch React Frontend"] --> Telemetry["In-Session Telemetry Tracker"]
        Telemetry -->|"Micro-actions (Hover ms, Search, Clicks)"| Fusion["Adaptive Dynamic Re-Ranking"]
        RRF --> Fusion
        Profiles --> Fusion
        Fusion -->|"Top Ranked Candidates + Aspects"| WebUI
    end

    subgraph GroundedExplanations ["Stage 4: Grounded Explanations & Verification"]
        EvidenceStore --> RAG["RAG Explanation Generator (Qwen / Gemini)"]
        Fusion --> RAG
        RAG --> DraftExplanation["Draft Explanation with Citations"]
        DraftExplanation --> CriticAgent["⚖️ LLM Critic Agent"]
        EvidenceStore --> CriticAgent
        CriticAgent -->|"NLI Grounding Check"| VerdictCheck{"100% Faithful & Valid?"}
        VerdictCheck -- Yes --> VerifiedOutput["✅ Verified Explanation to User"]
        VerdictCheck -- No --> Refiner["Actor-Critic Refiner"] --> CriticAgent
    end
```

---

## 📂 Project Organization

```
btech-project/
├── .env.example                     # Centralized environment variable template
├── .gitignore                       # Ensures secrets and build files are never leaked
├── README.md                        # Project documentation (this file)
├── PROJECT_SUMMARY.md               # Detailed academic architecture summary
│
├── 📁 notebooks/                    # Scientific Research & Production Notebooks
│   └── 📄 pipeline_full_research.ipynb   # 133-cell end-to-end research pipeline (Amazon 5-core, ALS/EASE/ItemKNN, ABSA, Qwen RAG)
│
├── 📁 pipeline/                     # Modular Python Implementation of Stages 1–5
│   ├── 📄 models.py                 # ALSModel, EASEModel, ItemKNNModel, RRF, Ranking Metrics
│   ├── 📄 aspects.py                # AspectExtractor, AspectProfiler (VADER & ABSA)
│   ├── 📄 evidence.py               # ReviewEvidenceStore with structural citations
│   ├── 📄 explanations.py           # GroundedExplanationGenerator, CitationValidator
│   └── 📄 test_pipeline.py          # Automated unit test suite for pipeline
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

## ⚡ Quickstart Guide

### 1. Configure Environment
Copy the `.env.example` template:
```bash
cp .env.example .env
```
Open `.env` and fill in your values (all are optional; offline fallbacks are built-in):
- `NGROK_AUTHTOKEN`: Required only when tunneling Google Colab.
- `GEMINI_API_KEY` / `OPENAI_API_KEY`: Required only for live LLMs; otherwise offline `MockProvider` is used.

### 2. Run the Production Model Server
Launch the server with the bundled model artifacts:
```bash
./venv/bin/python backend/colab_launcher.py --bundle backend/model_bundle --port 8000
```
- Health Check: `http://localhost:8000/health`
- Dynamic Recommendations: `POST http://localhost:8000/recommend`

### 3. Run the Frontend Web Application
In a separate terminal:
```bash
cd frontend
npm install
npm run dev
```
Open your browser at **`http://localhost:5173`**.
- Hover over movie cards to see the **Behavior Debug HUD** record dwell times.
- Click genre pills or search to trigger real-time **Mood Swings** recommendations.
- Open **`http://localhost:5173/dashboard`** to inspect the live session telemetry JSON.

### 4. Run the Critic Agent Demo in Terminal
Experience the Actor-Critic claim verification loop catching hallucinations:
```bash
./venv/bin/python -m critic_agent.cli --demo
```
Run the benchmark evaluation across test cases:
```bash
./venv/bin/python -m critic_agent.cli --eval
```

### 5. Run Automated Tests
```bash
./venv/bin/python -m unittest discover -s pipeline -p "test_*.py"
./venv/bin/python -m unittest discover -s critic_agent -p "test_*.py"
```

---

## 🔬 Scientific & Algorithmic Highlights

### Multi-Retriever Reciprocal Rank Fusion (RRF)
Combines candidate generators with varying inductive biases:
$$\text{Score}_{\text{RRF}}(i) = \sum_{m \in \{\text{ALS}, \text{EASE}, \text{ItemKNN}\}} \frac{1}{c + \text{rank}_m(i)}$$
where $c = 60.0$, followed by entity-level deduplication to eliminate duplicate editions.

### Dynamic "Mood Swings" Re-Ranking
Bridges long-term user persona ($S_{\text{persona}}$) with real-time in-session velocity ($S_{\text{mood}}$):
$$\text{FinalScore} = \alpha \cdot S_{\text{persona}} + \beta \cdot S_{\text{mood}}$$
where $\beta$ automatically ascends from $0.15 \to 0.60$ as micro-interaction velocity increases during browsing.

### Factual Grounding & Structural Citation Verification
Every claim in a generated explanation is verified against the review evidence store:
$$\text{Faithfulness} = \frac{|\{c_i : \text{status}(c_i) = \text{SUPPORTED}\}|}{N}$$
Any response with $\text{Faithfulness} < 0.95$ or contradictory statements is intercepted by the Critic Agent and iteratively refined.
