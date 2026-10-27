# 🚀 Colab Integration Guide for Your MovieLens Model

Your trained model is a **Surprise SVD + Weighted Genre & Tag Hybrid Recommender** trained on MovieLens!

We have tailored [`backend/colab_server.py`](file:///d:/Programming/Program/7th%20Sem%20Project/Recommender_System/backend/colab_server.py) to directly use your exact notebook variables:
- `model_v2` (Trained Surprise SVD model)
- `train_ratings_v2` (Per-user train split)
- `movies` & `tags` (MovieLens dataset DataFrames)
- `get_weighted_genre_preferences_2` & `calculate_genre_score_2`
- `get_user_tag_preferences_2` & `calculate_tag_score_2`

---

## ⚡ How to Run It in Your Colab Notebook (2 Minutes)

### Step 1: Install Serving Libraries
In a new cell right below your trained model in Colab, run:
```python
!pip install -q fastapi uvicorn pyngrok nest_asyncio pydantic
```

### Step 2: Set Your ngrok Authtoken
Get your free token from [ngrok Dashboard](https://dashboard.ngrok.com/get-started/your-authtoken) (takes 30 seconds to sign up):
```python
from pyngrok import ngrok
ngrok.set_auth_token("YOUR_NGROK_AUTHTOKEN_HERE")
```

### Step 3: Paste and Run `colab_server.py`
Copy the contents of [`backend/colab_server.py`](file:///d:/Programming/Program/7th%20Sem%20Project/Recommender_System/backend/colab_server.py) into the next cell and run it!

It will print:
```
======================================================================
🚀 CineMatch Colab Server is LIVE!
👉 Public API URL: https://xxxx-xx-xx.ngrok-free.app
👉 Health Check:  https://xxxx-xx-xx.ngrok-free.app/health
======================================================================
```

### Step 4: Connect in CineMatch Frontend
1. Open CineMatch: **`http://localhost:5173`**
2. In the top navbar, click **Connect Colab** (or go to **Dashboard**).
3. Paste the URL (`https://xxxx-xx-xx.ngrok-free.app`).
4. Click **Save & Connect**!

---

## 🧠 How the "Mood Swings" Re-Ranking Works
1. **User Persona (Long-Term)**:
   - SVD score ($40\%$) + Historical Genre affinity ($30\%$) + Tag affinity ($30\%$).
2. **Dynamic Session Signals (Short-Term Mood Swings)**:
   - Live genre pills clicked (e.g. user suddenly exploring Horror & Thriller).
   - Live searches made (e.g. "Shining", "Batman").
3. **Adaptive Fusion**:
   - If the user shows real-time mood swings, the model dynamically shifts weights:
     $$\text{FinalScore} = 0.45 \times \text{Persona} + 0.55 \times \text{Session Mood}$$
   - And excludes any movies already on the user's Watchlist!
