from flask import Flask, render_template, jsonify
import pandas as pd
import numpy as np

app = Flask(__name__)

# Airport coordinates for the map
AIRPORT_COORDS = {
    "ATL": [33.6407, -84.4277],
    "BOS": [42.3656, -71.0096],
    "BWI": [39.1754, -76.6683],
    "CLT": [35.2144, -80.9431],
    "DEN": [39.8561, -104.6737],
    "DFW": [32.8998, -97.0403],
    "DTW": [42.2124, -83.3533],
    "EWR": [40.6895, -74.1745],
    "FLL": [26.0726, -80.1527],
    "IAD": [38.9445, -77.4558],
    "IAH": [29.9902, -95.3368],
    "JFK": [40.6413, -73.7781],
    "LAS": [36.0840, -115.1537],
    "LAX": [33.9416, -118.4085],
    "LGA": [40.7769, -73.8740],
    "MCO": [28.4312, -81.3081],
    "MIA": [25.7959, -80.2870],
    "MSP": [44.8848, -93.2223],
    "ORD": [41.9742, -87.9073],
    "PHL": [39.8721, -75.2431],
    "PHX": [33.4342, -112.0081],
    "SAN": [32.7335, -117.1897],
    "SEA": [47.4502, -122.3088],
    "SFO": [37.6193, -122.3816],
    "SLC": [40.7899, -111.9791],
}


def load_and_preprocess():
    df = pd.read_excel("flights_weather_data.xlsx")
    df.columns = df.columns.str.strip()

    # Rename ELEVATION (FT) if present
    if "ELEVATION (FT)" in df.columns:
        df = df.rename(columns={"ELEVATION (FT)": "ELEVATION"})

    # Add coordinates
    df["LAT"] = df["ORIGIN"].map(lambda x: AIRPORT_COORDS.get(x, [None, None])[0])
    df["LON"] = df["ORIGIN"].map(lambda x: AIRPORT_COORDS.get(x, [None, None])[1])

    # Add Staffing if missing
    if "EXPECTED_STAFFING" not in df.columns:
        # Mocking staffing data based on flight volume if missing
        np.random.seed(42)
        # Busiest airports need more staff
        base_staffing = df["SUM_FLIGHTS"] / 100
        df["EXPECTED_STAFFING"] = base_staffing.apply(lambda x: max(20, int(x + np.random.normal(0, 5))))
        df["ACTUAL_STAFFING"] = df["EXPECTED_STAFFING"] * np.random.uniform(0.7, 1.05, size=len(df))
        df["ACTUAL_STAFFING"] = df["ACTUAL_STAFFING"].astype(int)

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
