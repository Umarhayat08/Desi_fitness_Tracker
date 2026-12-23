const API_BASE = "http://127.0.0.1:8000/api";
const TARGET_STORAGE_KEY = "desifit_target_profile";

const dateInput = document.getElementById("logDate");
const foodSelect = document.getElementById("foodSelect");
const toastContainer = document.getElementById("toastContainer");

let currentTarget = {
  target_calories: 2000,
  protein_target_g: 100,
};

dateInput.value = new Date().toISOString().slice(0, 10);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(message, isError = false) {
  const el = document.createElement("div");
  el.className = `toast${isError ? " error" : ""}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3000);
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, options);
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err.detail) detail = err.detail;
    } catch (_) {
      // ignore non-JSON error
    }
    throw new Error(detail);
  }
  return res.json();
}

function updateTargetUI(targetData) {
  currentTarget = targetData;
  document.getElementById("calTargetBadge").textContent = `Target: ${targetData.target_calories} kcal`;
  document.getElementById("proteinTargetPill").textContent = `Protein Target: ${targetData.protein_target_g} g`;
  document.getElementById("targetOutput").innerHTML = `
    <span>BMR: <strong>${targetData.bmr}</strong></span>
    <span>TDEE: <strong>${targetData.tdee}</strong></span>
    <span>Target: <strong>${targetData.target_calories} kcal</strong></span>
    <span>Protein: <strong>${targetData.protein_target_g} g</strong></span>
  `;
}

function loadSavedTarget() {
  try {
    const raw = localStorage.getItem(TARGET_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.form) {
      document.getElementById("sex").value = saved.form.sex || "male";
      document.getElementById("age").value = saved.form.age || 30;
      document.getElementById("heightCm").value = saved.form.height_cm || 175;
      document.getElementById("weightKg").value = saved.form.weight_kg || 72;
      document.getElementById("activityFactor").value = saved.form.activity_factor || "1.375";
      document.getElementById("goal").value = saved.form.goal || "maintain";
    }
    if (saved.result) {
      updateTargetUI(saved.result);
    }
  } catch (_) {
    // ignore corrupted storage
  }
}

async function loadFoods(query = "") {
  const url = query
    ? `${API_BASE}/foods?q=${encodeURIComponent(query)}`
    : `${API_BASE}/foods`;
  const foods = await fetchJson(url);
  if (foods.length === 0) {
    foodSelect.innerHTML = `<option value="">No matching foods found</option>`;
    return;
  }
  foodSelect.innerHTML = foods
    .map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)} (${f.calories} kcal / ${escapeHtml(f.serving)})</option>`)
    .join("");
}

let searchTimer = null;
document.getElementById("foodSearch").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    loadFoods(e.target.value).catch((err) => showToast(err.message, true));
  }, 150);
});

async function loadSummary() {
  const date = dateInput.value;
  const data = await fetchJson(`${API_BASE}/summary?date=${encodeURIComponent(date)}`);

  document.getElementById("calIn").textContent = data.calories_in;
  document.getElementById("calOut").textContent = data.calories_out;
  document.getElementById("netCal").textContent = data.net_calories;
  document.getElementById("walkKm").textContent = data.distance_km;

  const calPct = Math.min(100, Math.round((data.calories_in / Math.max(currentTarget.target_calories, 1)) * 100));
  document.getElementById("calProgress").style.width = `${calPct}%`;

  const proteinG = data.macros.protein_g || 0;
  const carbsG = data.macros.carbs_g || 0;
  const fatG = data.macros.fat_g || 0;
  document.getElementById("macroProtein").textContent = `${proteinG} g`;
  document.getElementById("macroCarbs").textContent = `${carbsG} g`;
  document.getElementById("macroFat").textContent = `${fatG} g`;

  const totalMacroG = Math.max(proteinG + carbsG + fatG, 1);
  const proteinPct = Math.min(100, Math.round((proteinG / Math.max(currentTarget.protein_target_g, 1)) * 100));
  document.getElementById("proteinBar").style.width = `${proteinPct}%`;
  document.getElementById("carbsBar").style.width = `${Math.round((carbsG / totalMacroG) * 100)}%`;
  document.getElementById("fatBar").style.width = `${Math.round((fatG / totalMacroG) * 100)}%`;

  document.getElementById("mealCountBadge").textContent = `${data.meals.length} items`;
  document.getElementById("activityCountBadge").textContent = `${data.activities.length} sessions`;
  document.getElementById("actCountFoot").textContent = `${data.activities.length} activities logged`;

  const mealList = document.getElementById("mealList");
  if (data.meals.length === 0) {
    mealList.innerHTML = `<li class="empty-state">No meals logged for ${escapeHtml(date)}.</li>`;
  } else {
    mealList.innerHTML = data.meals
      .map(
        (m) => `
        <li class="item-row">
          <div class="item-main">
            <span class="item-title">${escapeHtml(m.food_name)} &times; ${m.quantity}</span>
            <span class="item-sub">${m.calories} kcal &bull; P: ${m.protein_g}g &bull; C: ${m.carbs_g}g &bull; F: ${m.fat_g}g</span>
          </div>
          <button type="button" class="btn-delete" data-delete-meal="${m.id}">Delete</button>
        </li>`
      )
      .join("");
  }

  const activityList = document.getElementById("activityList");
  if (data.activities.length === 0) {
    activityList.innerHTML = `<li class="empty-state">No activities logged for ${escapeHtml(date)}.</li>`;
  } else {
    activityList.innerHTML = data.activities
      .map(
        (a) => `
        <li class="item-row">
          <div class="item-main">
            <span class="item-title">${escapeHtml(a.activity_type)}</span>
            <span class="item-sub">${a.distance_km} km &bull; ${a.duration_min} min &bull; -${a.calories_burned} kcal</span>
          </div>
          <button type="button" class="btn-delete" data-delete-activity="${a.id}">Delete</button>
        </li>`
      )
      .join("");
  }
}

async function loadWeeklySummary() {
  const date = dateInput.value;
  const data = await fetchJson(`${API_BASE}/weekly-summary?end_date=${encodeURIComponent(date)}`);

  document.getElementById("weeklyStats").textContent =
    `Avg Intake: ${data.avg_calories_in} kcal | Total Walk: ${data.total_distance_km} km`;
  document.getElementById("weeklyWalkFoot").textContent = `7-day: ${data.total_distance_km} km`;

  const maxCal = Math.max(...data.days.map((d) => d.calories_in), currentTarget.target_calories, 500);
  document.getElementById("weeklyChart").innerHTML = data.days
    .map((d) => {
      const pct = Math.max(4, Math.round((d.calories_in / maxCal) * 100));
      const shortDay = d.date.slice(5);
      return `
        <div class="chart-col" title="${d.date}: ${d.calories_in} kcal in, ${d.distance_km} km">
          <span class="chart-val">${Math.round(d.calories_in)}</span>
          <div class="chart-bar-wrap">
            <div class="chart-bar" style="height: ${pct}%"></div>
          </div>
          <span class="chart-day">${shortDay}</span>
        </div>`;
    })
    .join("");

  document.getElementById("weeklyList").innerHTML = data.days
    .map(
      (d) => `
      <li>
        <strong>${d.date}</strong>
        <span>In ${d.calories_in} &bull; Out ${d.calories_out} &bull; ${d.distance_km} km</span>
      </li>`
    )
    .join("");
}

async function loadCoachNotes() {
  const date = dateInput.value;
  const notes = await fetchJson(`${API_BASE}/coach-notes?date=${encodeURIComponent(date)}`);

  const coachList = document.getElementById("coachList");
  if (notes.length === 0) {
    coachList.innerHTML = `<li class="empty-state">No coach notes for ${escapeHtml(date)}.</li>`;
    return;
  }

  coachList.innerHTML = notes
    .map(
      (n) => `
      <li class="item-row">
        <div class="item-main">
          <span class="item-title">${escapeHtml(n.client_name)}</span>
          <span class="item-sub">${escapeHtml(n.note)}</span>
        </div>
        <button type="button" class="btn-delete" data-delete-note="${n.id}">Delete</button>
      </li>`
    )
    .join("");
}

document.getElementById("mealForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!foodSelect.value) {
    showToast("Please select a food item.", true);
    return;
  }
  try {
    await fetchJson(`${API_BASE}/meals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        log_date: dateInput.value,
        food_id: foodSelect.value,
        quantity: Number(document.getElementById("mealQty").value),
      }),
    });
    showToast("Meal added.");
    await Promise.all([loadSummary(), loadWeeklySummary()]);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("activityForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const weightKg = Number(document.getElementById("weightKg").value) || 70;
    await fetchJson(`${API_BASE}/activities`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        log_date: dateInput.value,
        activity_type: document.getElementById("activityType").value.trim(),
        distance_km: Number(document.getElementById("distanceKm").value),
        duration_min: Number(document.getElementById("durationMin").value),
        weight_kg: weightKg,
      }),
    });
    showToast("Activity logged.");
    await Promise.all([loadSummary(), loadWeeklySummary()]);
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("targetForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const payload = {
    sex: document.getElementById("sex").value,
    age: Number(document.getElementById("age").value),
    height_cm: Number(document.getElementById("heightCm").value),
    weight_kg: Number(document.getElementById("weightKg").value),
    activity_factor: Number(document.getElementById("activityFactor").value),
    goal: document.getElementById("goal").value,
  };
  try {
    const data = await fetchJson(`${API_BASE}/targets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    updateTargetUI(data);
    localStorage.setItem(TARGET_STORAGE_KEY, JSON.stringify({ form: payload, result: data }));
    showToast("Daily target updated.");
    await loadSummary();
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById("coachForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await fetchJson(`${API_BASE}/coach-notes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        log_date: dateInput.value,
        client_name: document.getElementById("clientName").value.trim(),
        note: document.getElementById("coachNote").value.trim(),
      }),
    });
    document.getElementById("coachNote").value = "";
    showToast("Coach note saved.");
    await loadCoachNotes();
  } catch (err) {
    showToast(err.message, true);
  }
});

// Event delegation for delete buttons
document.addEventListener("click", async (e) => {
  const mealId = e.target.getAttribute("data-delete-meal");
  const actId = e.target.getAttribute("data-delete-activity");
  const noteId = e.target.getAttribute("data-delete-note");

  try {
    if (mealId) {
      await fetchJson(`${API_BASE}/meals/${mealId}`, { method: "DELETE" });
      showToast("Meal deleted.");
      await Promise.all([loadSummary(), loadWeeklySummary()]);
    } else if (actId) {
      await fetchJson(`${API_BASE}/activities/${actId}`, { method: "DELETE" });
      showToast("Activity deleted.");
      await Promise.all([loadSummary(), loadWeeklySummary()]);
    } else if (noteId) {
      await fetchJson(`${API_BASE}/coach-notes/${noteId}`, { method: "DELETE" });
      showToast("Note deleted.");
      await loadCoachNotes();
    }
  } catch (err) {
    showToast(err.message, true);
  }
});

dateInput.addEventListener("change", async () => {
  try {
    await Promise.all([loadSummary(), loadWeeklySummary(), loadCoachNotes()]);
  } catch (err) {
    showToast(err.message, true);
  }
});

(async () => {
  loadSavedTarget();
  try {
    await Promise.all([loadFoods(), loadSummary(), loadWeeklySummary(), loadCoachNotes()]);
  } catch (err) {
    showToast("Cannot reach backend API. Start FastAPI on port 8000.", true);
  }
})();
