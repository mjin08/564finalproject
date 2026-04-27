import json
from pathlib import Path

import numpy as np
import pandas as pd
from flask import Flask, jsonify, render_template

app = Flask(__name__)

# Airport coordinates for the map
AIRPORT_COORDS = {i["iata"]: [i["lat"], i["lon"]] for i in json.loads(Path("airports.json").read_text()).values()}


def load_and_preprocess():
    df = pd.read_excel("flights_weather_data.xlsx")
    df.columns = df.columns.str.strip()

    # Rename ELEVATION (FT) if present
    if "ELEVATION (FT)" in df.columns:
        df = df.rename(columns={"ELEVATION (FT)": "ELEVATION"})

    # Add coordinates
    df["LAT"] = df["ORIGIN"].map(lambda x: AIRPORT_COORDS.get(x, [None, None])[0])
    df["LON"] = df["ORIGIN"].map(lambda x: AIRPORT_COORDS.get(x, [None, None])[1])

    # Compute Staffing Ratio
    df["STAFFING_RATIO"] = df["ACTUAL_STAFFING"] / df["EXPECTED_STAFFING"].replace(0, np.nan)
    df["STAFFING_RATIO"] = df["STAFFING_RATIO"].fillna(1.0)

    # Ensure numeric types
    numeric_cols = [
        "SUM_FLIGHTS",
        "AVG_DISTANCE",
        "AVG_AIR_TIME",
        "SUM_DIVERTED",
        "AVG_CANCELLED",
        "AVG_ARR_DEL15",
        "AVG_ARR_DELAY_NEW",
        "AVG_DEP_DEL15",
        "AVG_DEP_DELAY_NEW",
        "TAVG",
        "TMAX",
        "TMIN",
        "PRCP",
        "SNOW",
        "ELEVATION",
        "EXPECTED_STAFFING",
        "ACTUAL_STAFFING",
        "STAFFING_RATIO",
    ]
    for col in numeric_cols:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

    return df


DATA_DF = load_and_preprocess()


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/data")
def get_data():
    return jsonify({"raw_data": DATA_DF.to_dict(orient="records"), "airports": sorted(DATA_DF["ORIGIN"].unique().tolist())})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8000, debug=True)
