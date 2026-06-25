US Flight Delay Analysis Dashboard

An interactive web dashboard for exploring U.S. flight delays, cancellations, and airport staffing against weather conditions. Built as a final project (co-authored with Dhinak Gaggenapally), it combines FAA, BTS, and NOAA data into a linked multi-view visualization for analyzing how flight volume, delays, and weather relate to staffing across airports.

Features

- Geographic distribution map — airports sized by flight volume, colored by average delay
- Monthly delay time series — trend lines with overall average overlay
- Interactive scatter plot — configurable X/Y axes to explore relationships between flight metrics, weather, and staffing
- Linked brushing & filtering — filter by airport and year (2022/2023); selections propagate across views
- Staffing ratio analysis — compares actual vs. expected staffing per airport

Data Sources

- FAA — Controller workforce plans (staffing expectations)
- BTS (TranStats) — U.S. flight statistics (volume, delays, cancellations, diversions)
- NOAA (NCEI) — Weather data (tew)
- Airport coordinates — mwgg/Airports

See SOURCES.md for full source links.

Tech Stack

- Backend: Flask, pandas, NumPy, scikit-learn
- Frontend: D3.js, TopoJSON (cusng library)
- Data: Excel/CSV preprocessing with pandas, served via Flask /data API

## Run Locally

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Start the server
python app.py
```

Then open **http://127.0.0.1:8000/** in your browser.

> **Note:** Runs on Python 3 with Flask. `flights_weather_data.xlsx`, `staffing.csv`, and `airports.json` are included in the repo.

## Project Structure

```text
├── app.py                     # Flask app: data loading, preprocessing, /data API
├── flights_weather_data.xlsx  # Combined flight + weather dataset
├── staffing.csv               # FAA staffing data
├── airports.json              # Airport IATA → coordinates
├── templates/
│   └── index.html             #izations
├── static/
│   ├── main.js                #ries, scatter, brushing)
│   └── style.css              # Dashboard styling
├── requirements.txt
└── SOURCES.md                 # Data source references
```
