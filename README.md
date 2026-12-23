<div align="center">

# 🥗 Desi Fitness Tracker
### Mobile-First Meal, Walk, Calorie & Coach Portal MVP

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![SQLite](https://img.shields.io/badge/Database-SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![JavaScript](https://img.shields.io/badge/Frontend-Vanilla%20JS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](https://developer.mozilla.org/)
[![Status](https://img.shields.io/badge/Status-MVP%20Ready-22C55E?style=for-the-badge)]()

Mobile-first web app built with FastAPI, SQLite, and vanilla JS for tracking Pakistani meals (roti, daal, lassi), daily walks, and calories. Includes BMR/TDEE targets, a 7-day weekly summary, and coach/gym notes for B2C and B2B fitness workflows.

</div>

---

## ✨ Key Features

- **🍛 Desi Food Database & Search:** Pre-loaded local servings with calorie and protein counts, plus instant search/filtering.
- **🚶 Walk & Activity Logging:** Log distance (`km`), duration (`min`), and calories burned to compute live net calories.
- **🎯 BMR / TDEE Target Calculator:** Mifflin-St Jeor calculation with `lose`, `maintain`, and `gain` goals plus protein targets.
- **📊 7-Day Weekly Summary:** Average daily intake, total walk distance, and day-by-day net calorie breakdowns.
- **🏋️ Coach / Gym Notes:** Date-scoped client feedback and diet notes for trainers and gym owners.
- **📱 Mobile-First UI:** Clean, responsive layout ready for phone demos and everyday logging.

---

## 🧱 Architecture

```text
Desi_fitness_Tracker/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI routes & summary/target/coach endpoints
│   │   ├── database.py      # SQLite connection & table initialization
│   │   ├── schemas.py       # Pydantic request/response models
│   │   └── app.py           # App setup / entry helpers
│   └── data/
│       └── desi_foods.json  # Local Pakistani food & serving catalog
├── frontend/
│   ├── index.html           # Mobile-first interface
│   ├── styles.css           # Styling & responsive layout
│   └── app.js               # API integration & state updates
├── .gitignore
└── README.md


cd backend
python -m venv .venv
# Windows (PowerShell): .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install fastapi uvicorn pydantic
uvicorn app.main:app --reload

2. Run the Frontend
Open frontend/index.html using VS Code Live Server (or serve the frontend/ folder over HTTP) and ensure API_BASE points to http://127.0.0.1:8000/api.

