from datetime import date as dt_date, timedelta
import json
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .database import get_connection, init_db
from .schemas import ActivityCreate, CoachNoteCreate, MealCreate, TargetRequest
app = FastAPI(title="Desi Fitness & Calorie Tracker API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

FOODS_PATH = Path(__file__).resolve().parents[1] / "data" / "desi_foods.json"
FOODS = {item["id"]: item for item in json.loads(FOODS_PATH.read_text(encoding="utf-8"))}


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/api/foods")
def list_foods(q: str | None = None):
    foods = list(FOODS.values())
    if q:
        term = q.strip().lower()
        foods = [f for f in foods if term in f["name"].lower() or term in f["serving"].lower()]
    return foods


@app.delete("/api/meals/{meal_id}")
def delete_meal(meal_id: int):
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM meal_logs WHERE id = ?", (meal_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Meal log not found")
    return {"status": "deleted", "id": meal_id}


@app.delete("/api/activities/{activity_id}")
def delete_activity(activity_id: int):
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM activity_logs WHERE id = ?", (activity_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Activity log not found")
    return {"status": "deleted", "id": activity_id}


@app.delete("/api/coach-notes/{note_id}")
def delete_coach_note(note_id: int):
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM coach_notes WHERE id = ?", (note_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Coach note not found")
    return {"status": "deleted", "id": note_id}


@app.post("/api/meals")
def add_meal(payload: MealCreate):
    food = FOODS.get(payload.food_id)
    if not food:
        raise HTTPException(status_code=404, detail="Food item not found")

    calories = round(food["calories"] * payload.quantity, 1)
    protein_g = round(food["protein_g"] * payload.quantity, 1)
    carbs_g = round(food["carbs_g"] * payload.quantity, 1)
    fat_g = round(food["fat_g"] * payload.quantity, 1)

    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO meal_logs (log_date, food_name, quantity, calories, protein_g, carbs_g, fat_g)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (payload.log_date, food["name"], payload.quantity, calories, protein_g, carbs_g, fat_g),
        )
        conn.commit()
        return {"id": cursor.lastrowid, "calories": calories, "protein_g": protein_g}


@app.post("/api/activities")
def add_activity(payload: ActivityCreate):
    # Practical MET estimate for brisk walk / walk-jog intervals
    speed_kmh = payload.distance_km / max(payload.duration_min / 60, 0.1)
    met = 5.5 if speed_kmh >= 6.0 else 3.8
    calories_burned = round(met * payload.weight_kg * (payload.duration_min / 60), 1)

    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO activity_logs (log_date, activity_type, distance_km, duration_min, calories_burned)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                payload.log_date,
                payload.activity_type,
                payload.distance_km,
                payload.duration_min,
                calories_burned,
            ),
        )
        conn.commit()
        return {"id": cursor.lastrowid, "calories_burned": calories_burned}


@app.get("/api/summary")
def get_summary(date: str):
    with get_connection() as conn:
        meals = [dict(r) for r in conn.execute("SELECT * FROM meal_logs WHERE log_date = ?", (date,))]
        activities = [
            dict(r) for r in conn.execute("SELECT * FROM activity_logs WHERE log_date = ?", (date,))
        ]

    calories_in = round(sum(m["calories"] for m in meals), 1)
    protein_g = round(sum(m["protein_g"] for m in meals), 1)
    carbs_g = round(sum(m["carbs_g"] for m in meals), 1)
    fat_g = round(sum(m["fat_g"] for m in meals), 1)

    calories_out = round(sum(a["calories_burned"] for a in activities), 1)
    distance_km = round(sum(a["distance_km"] for a in activities), 2)
    net_calories = round(calories_in - calories_out, 1)

    return {
        "date": date,
        "calories_in": calories_in,
        "calories_out": calories_out,
        "net_calories": net_calories,
        "distance_km": distance_km,
        "macros": {"protein_g": protein_g, "carbs_g": carbs_g, "fat_g": fat_g},
        "meals": meals,
        "activities": activities,
    }







@app.post("/api/targets")
def calculate_targets(payload: TargetRequest):
    # Mifflin-St Jeor BMR formula
    if payload.sex == "male":
        bmr = 10 * payload.weight_kg + 6.25 * payload.height_cm - 5 * payload.age + 5
    else:
        bmr = 10 * payload.weight_kg + 6.25 * payload.height_cm - 5 * payload.age - 161

    tdee = bmr * payload.activity_factor

    if payload.goal == "lose":
        target_calories = tdee - 400
        protein_multiplier = 1.6
    elif payload.goal == "gain":
        target_calories = tdee + 300
        protein_multiplier = 1.8
    else:
        target_calories = tdee
        protein_multiplier = 1.4

    target_calories = round(max(target_calories, 1200), 0)
    protein_target_g = round(payload.weight_kg * protein_multiplier, 1)

    return {
        "bmr": round(bmr, 0),
        "tdee": round(tdee, 0),
        "target_calories": target_calories,
        "protein_target_g": protein_target_g,
    }





@app.get("/api/weekly-summary")
def get_weekly_summary(end_date: str | None = None):
    try:
        end = dt_date.fromisoformat(end_date) if end_date else dt_date.today()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid end_date format. Use YYYY-MM-DD.") from exc
    start = end - timedelta(days=6)

    with get_connection() as conn:
        meals = conn.execute(
            """
            SELECT log_date, SUM(calories) AS cal_in, SUM(protein_g) AS protein_g
            FROM meal_logs
            WHERE log_date BETWEEN ? AND ?
            GROUP BY log_date
            """,
            (start.isoformat(), end.isoformat()),
        ).fetchall()

        activities = conn.execute(
            """
            SELECT log_date, SUM(calories_burned) AS cal_out, SUM(distance_km) AS distance_km
            FROM activity_logs
            WHERE log_date BETWEEN ? AND ?
            GROUP BY log_date
            """,
            (start.isoformat(), end.isoformat()),
        ).fetchall()

    meal_map = {r["log_date"]: {"cal_in": r["cal_in"] or 0, "protein_g": r["protein_g"] or 0} for r in meals}
    act_map = {r["log_date"]: {"cal_out": r["cal_out"] or 0, "distance_km": r["distance_km"] or 0} for r in activities}

    days = []
    for i in range(7):
        d = (start + timedelta(days=i)).isoformat()
        cal_in = round(meal_map.get(d, {}).get("cal_in", 0), 1)
        protein_g = round(meal_map.get(d, {}).get("protein_g", 0), 1)
        cal_out = round(act_map.get(d, {}).get("cal_out", 0), 1)
        distance_km = round(act_map.get(d, {}).get("distance_km", 0), 2)
        days.append(
            {
                "date": d,
                "calories_in": cal_in,
                "calories_out": cal_out,
                "net_calories": round(cal_in - cal_out, 1),
                "protein_g": protein_g,
                "distance_km": distance_km,
            }
        )

    total_km = round(sum(x["distance_km"] for x in days), 2)
    avg_cal_in = round(sum(x["calories_in"] for x in days) / 7, 1)

    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "total_distance_km": total_km,
        "avg_calories_in": avg_cal_in,
        "days": days,
    }


@app.post("/api/coach-notes")
def add_coach_note(payload: CoachNoteCreate):
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO coach_notes (log_date, client_name, note)
            VALUES (?, ?, ?)
            """,
            (payload.log_date, payload.client_name.strip(), payload.note.strip()),
        )
        conn.commit()
        return {"id": cursor.lastrowid, "status": "saved"}


@app.get("/api/coach-notes")
def list_coach_notes(date: str | None = None):
    with get_connection() as conn:
        if date:
            rows = conn.execute(
                "SELECT * FROM coach_notes WHERE log_date = ? ORDER BY id DESC", (date,)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM coach_notes ORDER BY id DESC LIMIT 20").fetchall()
    return [dict(r) for r in rows]


@app.get("/api/foods")
def list_foods(q: str | None = None):
    foods = list(FOODS.values())
    if q:
        term = q.strip().lower()
        foods = [f for f in foods if term in f["name"].lower() or term in f["serving"].lower()]
    return foods


@app.delete("/api/meals/{meal_id}")
def delete_meal(meal_id: int):
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM meal_logs WHERE id = ?", (meal_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Meal log not found")
    return {"status": "deleted", "id": meal_id}


@app.delete("/api/activities/{activity_id}")
def delete_activity(activity_id: int):
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM activity_logs WHERE id = ?", (activity_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Activity log not found")
    return {"status": "deleted", "id": activity_id}


@app.delete("/api/coach-notes/{note_id}")
def delete_coach_note(note_id: int):
    with get_connection() as conn:
        cursor = conn.execute("DELETE FROM coach_notes WHERE id = ?", (note_id,))
        conn.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Coach note not found")
    return {"status": "deleted", "id": note_id}