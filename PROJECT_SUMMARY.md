# 🎬 CineMatch — Dynamic Context-Aware Movie Recommender System
## Complete System Architecture & Implementation Summary

---

## 📌 1. Project Overview

**CineMatch** is an intelligent, real-time movie recommendation platform designed to bridge **dynamic in-session user behavior telemetry** with **collaborative and content-based recommendation models** (developed in Google Colab).

### Inspiration & Continuity with Grid4ge
In your previous project (**Grid4ge** — E-Commerce Cart Abandonment Prediction & Intervention System), user sessions were tracked dynamically (hesitation, dwell time, cart additions, scroll patterns) to trigger timely predictive interventions. 

**CineMatch adapts that exact paradigm to movie streaming and discovery**:
- Rather than waiting for explicit ratings (which suffer from severe sparsity and cold-start latency), CineMatch tracks **implicit, dynamic micro-interactions in real time**.
- Telemetry signals include: **hover duration on movie posters**, **trailer watch attempts**, **genre filter toggles**, **search queries**, **scroll depth**, and **watchlist events**.
- These signals build an **AI-ready session payload** (`buildPayload()`) designed to be passed to your Google Colab / backend machine learning model for dynamic re-ranking and contextual recommendations.

---

## 📂 2. Directory & File Structure

```
d:\Programming\Program\7th Sem Project\Recommender_System\
│
└── 📁 frontend/
    ├── 📄 index.html                      # HTML5 entry with meta tags and Inter/Outfit fonts
    ├── 📄 package.json                    # Dependencies: React 19, Lucide React, React Router 7, Vite
    ├── 📄 vite.config.js                  # Vite bundler configuration
    ├── 📁 public/
    │   └── 📄 favicon.svg                 # Custom cinema reel icon
    └── 📁 src/
        ├── 📄 main.jsx                    # React DOM root entry
        ├── 📄 App.jsx                     # Route architecture + Global Telemetry & Notification overlays
        ├── 📄 index.css                   # Custom cinematic design system (glassmorphism, gradients, dark theme)
        │
        ├── 📁 context/
        │   └── 📄 MovieContext.jsx        # Core State Engine: Telemetry tracker, hybrid local scorer, Colab payload builder
        │
        ├── 📁 hooks/
        │   └── 📄 useWatchTracker.js      # Clean consumer hook mirroring Grid4ge's useSessionTracker
        │
        ├── 📁 data/
        │   └── 📄 movies.js               # Rich MovieLens-aligned static dataset (30+ films, 15 genres, full metadata)
        │
        ├── 📁 components/
        │   ├── 📄 Navbar.jsx              # Responsive header, live search modal, User ID badge & status
        │   ├── 📄 MovieCard.jsx           # Poster card with hover timers, quick watchlist action, rating badge
        │   ├── 📄 MovieRow.jsx            # Netflix-style horizontal sliding carousel with hover controls
        │   ├── 📄 RecommendationPanel.jsx # Slide-out intervention drawer (mirroring Grid4ge InterventionPopup)
        │   ├── 📄 BehaviorDebugPanel.jsx  # Floating live telemetry HUD (mirroring Grid4ge AgentThinkingPanel)
        │   └── 📄 ToastContainer.jsx      # Non-intrusive feedback toast notifications
        │
        └── 📁 pages/
            ├── 📄 Home.jsx                # Cinematic hero carousel, genre rows, User ID modal
            ├── 📄 MovieDetail.jsx         # Full-bleed backdrop, trailer simulator, metadata, similar movies
            ├── 📄 Browse.jsx              # Search, filter chips, rating slider, sort order
            ├── 📄 Watchlist.jsx           # Saved titles with remove & watch triggers
            └── 📄 Dashboard.jsx           # Real-time Telemetry Analytics, AI payload inspector, recommendation metrics
```

---

## ⚡ 3. Real-Time Telemetry & Behavioral Signal Engine

Located in [`frontend/src/context/MovieContext.jsx`](file:///d:/Programming/Program/7th%20Sem%20Project/Recommender_System/frontend/src/context/MovieContext.jsx):

### Tracked Dynamic Signals
| Metric / Feature | Tracking Trigger | ML Significance |
| :--- | :--- | :--- |
| `movies_viewed_this_session` | Navigating to movie detail page | Session breadth and exploration velocity |
| `movie_detail_opens` | Clicking a card or hero banner | Explicit curiosity / deep evaluation |
| `trailer_watches` | Clicking "Watch Trailer" or "Play" | Strong positive intent signal |
| `avg_hover_time_ms` | `onMouseEnter` to `onMouseLeave` on movie cards | Subconscious hesitation and visual interest |
| `genre_clicks` | Selecting genre pills or tag badges | Real-time shifting genre affinity |
| `preferred_genres_session` | Frequency-weighted list of session genres | Immediate topical filter |
| `search_queries` | Debounced live search submissions | Explicit intent / specific target hunting |
| `search_count` | Number of search operations | User indecision vs. direct navigation |
| `watchlist_adds` / `removes` | Toggle buttons on cards and detail views | High-confidence binary preference |
| `scroll_depth_avg` | Percentage of page scrolled | General user engagement & content scanning rate |
| `session_duration_sec` | 5-second interval timer ticker | Fatigue, browsing session length |
| `sort_by` & `current_genre_filter`| Active UI filters | Contextual constraints |

---

## 🤖 4. Recommendation Architecture

The system is architected in two complementary layers:

### Layer A: Client-Side Dynamic Scorer (Active / Phase 1)
To ensure immediate responsiveness without requiring a running backend on day 1:
1. **Cold Start**: Recommends the highest rated, universally acclaimed films when user history is empty.
2. **Session-Weighted Scoring Formula**:
   $$\text{Score} = (\text{Genre Matches} \times 0.6) + (\text{Search Matches} \times 0.3) + \left(\frac{\text{Rating}}{10} \times 0.1\right)$$
3. **Exclusion Filter**: Excludes movies already added to the user's Watchlist.
4. **Automated Interventions**: Triggers dynamic recommendations periodically or after critical thresholds (3+ interactions).

### Layer B: Colab ML Model Integration Ready (Phase 2)
The function `buildPayload()` formats an exact, normalized JSON payload ready for direct POST consumption by an inference server (FastAPI, Flask, or ngrok-tunneled Colab notebook):

```json
{
  "session_id": "sess_42_1792749624000",
  "user_id": "42",
  "behavior": {
    "movies_viewed_this_session": 4,
    "genre_clicks": ["Sci-Fi", "Action", "Sci-Fi"],
    "preferred_genres_session": ["Sci-Fi", "Action"],
    "search_queries": ["Nolan", "Inception"],
    "search_count": 2,
    "trailer_watches": 1,
    "watchlist_adds": 2,
    "avg_hover_time_ms": 1420,
    "scroll_depth_avg": 0.85,
    "session_duration_sec": 145,
    "watchlist_size": 2,
    "watchlist_movie_ids": [1, 2]
  },
  "context": {
    "device": "desktop",
    "hour": 15,
    "weekend": 0,
    "current_genre_filter": "Sci-Fi",
    "sort_by": "popularity"
  },
  "user_history": {
    "watchlist_movie_ids": [1, 2],
    "top_genres": ["Sci-Fi", "Action"]
  }
}
```

---

## 🖥️ 5. Key Pages & Visual Experience

### 1. Home Page (`/`)
- Dynamic hero carousel featuring top blockbuster movies with auto-rotation.
- Netflix-style horizontal category rows (Trending, Sci-Fi, Crime, Drama, Animation).
- User ID onboarding modal for session attribution.

### 2. Browse & Explore (`/browse`)
- Real-time search with instant filtering.
- Genre pill filters (15 categories).
- Minimum rating threshold slider.
- Sorting options (Rating, Newest, Title).

### 3. Movie Detail (`/movie/:id`)
- Full-bleed cinematic backdrop gradient.
- Interactive trailer player simulation with telemetry recording.
- Watchlist toggle with toast notifications.
- Cast, director, duration, and genre tags.
- "More Like This" recommendation carousel.

### 4. Watchlist (`/watchlist`)
- Saved movies persisted in `localStorage`.
- Direct quick-play and removal actions.

### 5. Live Behavior Dashboard (`/dashboard`)
- Real-time stat cards: Session Time, Movies Opened, Avg Hover Time, Watchlist Size.
- Interactive Genre Interest radar/bar list.
- Live Search Query log.
- Current Active Recommendations with match percentages and explanations.
- **Raw AI Payload JSON Inspector**: Lets you copy and test the exact data being fed to your model.

### 6. Always-Available Telemetry HUDs
- **Behavior Debug Panel** (bottom right): Collapsible drawer displaying live metrics with visual flash updates on state change.
- **Recommendation Drawer** (sliding right panel): Appears dynamically or via the "Recs" button to present recommended movies based on recent browsing signals.

---

## 🚀 6. Google Colab Cloud Model Integration (Active)

The Google Colab live integration is fully implemented with **Dynamic Mood Swings Hybrid Re-Ranking**:

### The "Mood Swings" Problem & Solution
- **The Problem**: A user may have a long-term profile / persona (e.g. loves Dramas and Sci-Fi), but today is having a *mood swing* and searching for Horror/Thriller movies. A model purely relying on `user_id` would fail to react to this immediate mood.
- **The Solution**: 
  1. The Colab trained model predicts candidate affinities based on `user_id` ($S_{\text{persona}}$).
  2. The server extracts real-time session signals ($S_{\text{mood}}$) from genre pills clicked, active search terms, and dwell times.
  3. The candidates are dynamically fused and re-ranked:
     $$\text{FinalScore} = \alpha \cdot S_{\text{persona}} + \beta \cdot S_{\text{mood}}$$
     where $\beta$ automatically increases from $0.15 \to 0.60$ as session interaction velocity rises!

### Files Created for Colab Bridge:
1. **[`backend/colab_server.py`](file:///d:/Programming/Program/7th%20Sem%20Project/Recommender_System/backend/colab_server.py)**: Ready-to-run FastAPI + pyngrok script with CORS support, health check, and dynamic mood scoring.
2. **[`backend/README_COLAB.md`](file:///d:/Programming/Program/7th%20Sem%20Project/Recommender_System/backend/README_COLAB.md)**: 3-step setup guide for Google Colab.
3. **Frontend Colab Modal & Dashboard Badge**: In `Navbar.jsx` and `Dashboard.jsx`, you can paste your ngrok URL, ping `/health`, and view live Persona vs Mood weights.

---

## 🏃 7. Running the Application

The frontend is running on Vite:
```powershell
cd "d:\Programming\Program\7th Sem Project\Recommender_System\frontend"
npm run dev
```
Accessible at: **`http://localhost:5173/`**
- Dashboard view: **`http://localhost:5173/dashboard`**
- Browse view: **`http://localhost:5173/browse`**
