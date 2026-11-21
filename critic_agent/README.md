# ⚖️ LLM Critic Agent — Grounded Response Verifier & Actor-Critic Refiner

A production-grade, mathematically calibrated **Critic Agent** designed to judge the correctness and faithfulness of LLM responses against reference ground-truth contexts (RAG, documents, factual databases).

Features **Atomic Claim Decomposition** (inspired by FActScore & Google SAFE), **Natural Language Inference (NLI) Grounding**, and an **Actor-Critic closed-loop refinement engine** (Reflexion pattern).

---

## 📌 1. Architecture & Core Workflow

```mermaid
flowchart TD
    UserQuery["User Query + Reference Context"] --> Generator["Actor / Generator Agent"]
    Generator --> DraftAnswer["Candidate LLM Response"]
    DraftAnswer --> Critic["Critic Agent (Evaluator)"]
    ContextRef["Reference Context"] --> Critic
    
    subgraph CriticEngine ["Inside the Critic Agent"]
        Decomp["1. Atomic Claim Extraction"] --> NLI["2. NLI Grounding Verification"]
        NLI --> Classify["3. Status: SUPPORTED | CONTRADICTED | UNSUPPORTED"]
        Classify --> Calibrate["4. Mathematical Scoring & Severity Calibration"]
        Calibrate --> VerdictCheck{"5. Verdict: ACCEPTED?"}
    end
    
    Critic --> CriticEngine
    VerdictCheck -- Yes --> VerifiedOutput["✅ Final Verified Response Delivered"]
    VerdictCheck -- "No (Needs Revision)" --> Feedback["Actionable Feedback & Problematic Claims"]
    Feedback --> Refiner["Refiner Agent (Actor Revision)"]
    Refiner --> NewDraft["Improved Candidate Draft"]
    NewDraft --> Critic
```

---

## 📐 2. Mathematical Scoring & Calibration

Unlike black-box rating prompts (e.g. *"Rate this 1 to 5"*), this system evaluates at the **atomic factual proposition level**:

### 1. Atomic Proposition Decomposition
The candidate response $R$ is decomposed into $N$ self-contained factual claims $\{c_1, c_2, \dots, c_N\}$.

### 2. Grounding Classification
Each claim $c_i$ is classified against context $C$:
- $\text{status}(c_i) \in \{\text{SUPPORTED}, \text{CONTRADICTED}, \text{UNSUPPORTED}\}$
- $\text{evidence\_quote}(c_i)$: Verbatim string excerpt from $C$.

### 3. Faithfulness Score
$$\text{Faithfulness} = \frac{|\{c_i : \text{status}(c_i) = \text{SUPPORTED}\}|}{N}$$

### 4. Overall Calibrated Score
$$\text{Score} = \max\left(0, \left(0.70 \times \text{Faithfulness} + 0.30 \times \text{Relevance}\right) - \left(0.25 \times N_{\text{contradicted}}\right)\right)$$

### 5. Verdict Decision Rules
- **`ACCEPTED`**: $\text{Faithfulness} \ge 0.95 \land N_{\text{contradicted}} = 0 \land \text{Relevance} \ge 0.80$
- **`REJECTED`**: $\text{Faithfulness} < 0.35 \lor N_{\text{contradicted}} \ge 2 \lor \text{Relevance} < 0.35$
- **`NEEDS_REVISION`**: Otherwise (triggers refinement loop with actionable feedback).

---

## 📂 3. Codebase Structure

```
critic_agent/
├── __init__.py           # Clean package exports
├── schemas.py            # Pydantic V2 schemas (AtomicClaim, CritiqueReport, Verdict, etc.)
├── prompts.py            # Strict few-shot prompts with CoT grounding rules
├── provider.py           # Unified client: Gemini API, OpenAI API, and Offline Mock
├── critic.py             # CriticAgent: Claim extraction, NLI check, score calibration
├── generator.py          # GeneratorAgent: Initial drafting and critique-directed revision
├── orchestrator.py       # ActorCriticOrchestrator: Multi-turn refinement loop
├── evaluator.py          # Benchmark evaluation suite across clinical, financial, & CineMatch domains
├── cli.py                # Rich terminal UI with colored tables, scorecards, and interactive CLI
├── test_critic.py        # Automated unit tests
└── requirements.txt      # Dependencies: pydantic, rich, google-genai, openai
```

---

## ⚡ 4. Quickstart

### Step 1: Activate Environment & Dependencies
```bash
# If using the project's venv:
source venv/bin/activate

# Or install in your own environment:
pip install -r critic_agent/requirements.txt
```

### Step 2: Set API Keys (Optional)
The system works **completely offline with `MockProvider`** for development and testing. To connect live models:
```bash
# For Google Gemini (gemini-3.5-flash-lite / gemini-3.8-flash):
export GEMINI_API_KEY="your-gemini-key"
# export GEMINI_MODEL="gemini-3.5-flash-lite" # optional override (default: gemini-3.5-flash-lite)

# OR for OpenAI (gpt-4o-mini / gpt-4o):
export OPENAI_API_KEY="your-openai-key"
```

---

## 🚀 5. Running the CLI & Demos

### 1. Run the Interactive Refinement Demo
Demonstrates the full closed-loop Actor-Critic process on a flawed answer:
```bash
python -m critic_agent.cli --demo
```

### 2. Run the Benchmark Evaluation Suite
Evaluates the Critic across 9 benchmark test cases (Faithful vs Hallucinated vs Contradictory):
```bash
python -m critic_agent.cli --eval
```

### 3. Run in Interactive Mode
Prompt the agent with your own custom context and query:
```bash
python -m critic_agent.cli --interactive
```

### 4. Run Unit Tests
```bash
python -m unittest critic_agent/test_critic.py
```

---

## 💻 6. Python API Usage

### Example A: Standalone Critic (Judge an Existing Response)
```python
from critic_agent import CriticAgent, get_provider

# Automatically selects Gemini, OpenAI, or Mock depending on environment keys
provider = get_provider()
critic = CriticAgent(provider=provider)

context = "User 402 has Sci-Fi preference 0.42. 'Arrival' has hybrid score 0.94. 'Inception' is already in Watchlist."
query = "Why should we recommend 'Arrival'?"
candidate = "We recommend Arrival because its score is 0.94. User 402 already watched Inception on Netflix last week."

report = critic.evaluate(query=query, context=context, candidate_response=candidate)

print(f"Verdict: {report.verdict}")
print(f"Faithfulness: {report.faithfulness_score:.1%}")
print(f"Contradictions: {report.contradicted_count}")

# Inspect claim breakdown
for claim in report.atomic_claims:
    print(f"[{claim.status}] {claim.statement}")
    if claim.suggested_fix:
        print(f"   Fix: {claim.suggested_fix}")
```

### Example B: Actor-Critic Closed-Loop Refiner
```python
from critic_agent import ActorCriticOrchestrator, get_provider

orchestrator = ActorCriticOrchestrator(
    provider=get_provider(),
    max_iterations=3,
    faithfulness_threshold=0.95
)

result = orchestrator.run(
    query="Summarize Acme Corp Q3 results.",
    context="Acme Corp Q3 revenue was $4.8B (up 14%). Operating margin was 28.5%. Net income was $980M.",
    initial_response="Acme Corp made $4.8B. They also announced 1,500 layoffs in Europe." # Flawed draft
)

print(f"Initial: {result.initial_response}")
print(f"Final Verified: {result.final_response}")
print(f"Converged: {result.converged} in {result.total_iterations} iterations")
```

---

## 🎬 7. CineMatch Integration (Recommender Explanation Judge)

In your BTech project (**CineMatch**), when an LLM generates a conversational rationale explaining **why** a movie was recommended:
1. The telemetry context (user persona, hover duration, active genre clicks, watchlist status) is passed as `context`.
2. The Critic Agent verifies that the explanation does **not hallucinate** user interactions that never happened (e.g. claiming the user clicked a trailer when they didn't, or recommending a movie already on their watchlist).
3. Guarantees that all conversational recommender explanations presented to the user are 100% grounded in telemetry facts.
