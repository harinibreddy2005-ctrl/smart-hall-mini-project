# Smart Seminar Hall Digital Twin - Mini Project

This mini project has two parts:

1. **Smart Hall Live Dashboard (Web)** - built with HTML, CSS, and vanilla JavaScript.
2. **YOLOv8 People Detection (Python)** - detects people in a hall video.

---

## Project Structure

```text
smart-hall-mini-project/
|- login.html
|- dashboard.html
|- style.css
|- script.js
|- js/
|  |- mockTwinApi.js
|  |- dashboard.js
|- yolo_people_detection.py
|- requirements.txt
|- README.md
```

---

## Part 1 - Smart Hall Live Dashboard

### Features

- Login page with simulated authentication
- Header with project title and active/idle status
- Real-time monitoring cards:
  - Temperature
  - Power Consumption
  - Occupancy
  - AC Status
  - Lights Status
- Outdoor weather (Open-Meteo API, no key required)
- Auto-refresh:
  - Simulation data every 2-5 seconds
  - Weather data every 60 seconds
- Charts:
  - Power over time (line)
  - Temperature over time (line)
  - Daily energy usage (bar)
- 2D digital twin layout:
  - AC position
  - Lights
  - Seating area
  - Alert color mode (red/green)
- Dynamic alerts panel
- Controls for AC/Lights (ON/OFF/Auto)
- Predictions:
  - Predicted power usage
  - Maintenance warning and risk bar
- Simulated YOLO occupancy slider

### Run (Dashboard)

#### Option A: Open directly

1. Open `login.html` in your browser.
2. Enter any username/password.
3. You will be redirected to `dashboard.html`.

#### Option B: Run with a local server (recommended)

```powershell
cd C:\Users\bhoop\smart-hall-mini-project
python -m http.server 8000
```

Open:

- `http://localhost:8000/login.html`

Stop server:

- `Ctrl + C`

---

## Part 2 - YOLOv8 People Detection (Python)

### Requirements

- Python 3.9+ recommended
- `ultralytics`
- `opencv-python`

Install dependencies:

```powershell
cd C:\Users\bhoop\smart-hall-mini-project
pip install -r requirements.txt
```

### Input video

Place your video file in project root as:

- `hall.mp4`

### Run YOLO detector

```powershell
python yolo_people_detection.py
```

What it does:

- Loads `yolov8n.pt`
- Detects **only people** (class 0)
- Draws boxes and confidence
- Displays live people count on each frame
- Press `q` to quit

---

## Notes

- **Outdoor weather** comes from Open-Meteo API (internet required).
- Most hall metrics are simulated by `js/mockTwinApi.js`.
- Chart.js is loaded from CDN in `dashboard.html` (internet required).

---

## Troubleshooting

- **PowerShell script execution error** while activating venv:
  - Use:
    ```powershell
    Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
    ```
- **`hall.mp4` not found / cannot open video**:
  - Ensure file is in the same folder as `yolo_people_detection.py`
  - Ensure exact filename: `hall.mp4`
- **Weather not loading**:
  - Check internet connection
  - Run through local server (`python -m http.server 8000`) instead of opening file directly

