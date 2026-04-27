# ✈️ Flight Delay Analysis: Weather, Geographic, and Staffing Impacts

## 📌 Overview

Air travel is a critical component of modern infrastructure in the United States, supporting economic activity, connectivity, and mobility. Despite its importance, flight delays and cancellations remain persistent challenges that affect passengers, airlines, and the broader transportation system.

This project investigates how **weather conditions**, **geographic characteristics**, and **air traffic control (ATC) staffing levels** influence flight delays across major U.S. airports. Using aggregated flight, weather, and staffing data, the goal is to uncover patterns and relationships through data analysis and interactive visualization.

---

## 🎯 Objectives

This project aims to answer the following key questions:

* How do **precipitation and snowfall** affect arrival and departure delays?
* How do **ATC staffing shortages** impact delays?
* Are there **seasonal trends** in delays across different regions?
* Which airports experience the **highest delays**, and under what conditions?
* Does **airport elevation** correlate with delays or cancellations?
* How do **multiple factors interact** to influence flight performance?

---

## 📊 Dataset Description

The dataset consists of **aggregated monthly data (2022–2023)** for the **top 25 busiest U.S. airports**.

Each row represents a specific airport in a given month and includes:

### ✈️ Flight Performance Variables

* `SUM_FLIGHTS`: Total number of flights
* `AVG_DISTANCE`: Average flight distance
* `AVG_AIR_TIME`: Average air time
* `SUM_DIVERTED`: Number of diverted flights
* `AVG_CANCELLED`: Cancellation rate
* `AVG_ARR_DEL15`, `AVG_DEP_DEL15`: % of flights delayed >15 minutes
* `AVG_ARR_DELAY_NEW`, `AVG_DEP_DELAY_NEW`: Average delay time (minutes)

### 🌦️ Weather Variables

* `TAVG`, `TMAX`, `TMIN`: Temperature metrics
* `PRCP`: Precipitation
* `SNOW`: Snowfall

### 🌎 Geographic Variables

* `ORIGIN`: Airport code
* `ORIGIN_CITY_NAME`: City
* `ORIGIN_STATE_ABR`: State
* `ELEVATION`: Airport elevation

### 👨‍✈️ Staffing Variables

* `EXPECTED_STAFFING`: Expected ATC staffing level
* `ACTUAL_STAFFING`: Actual staffing level
* `STAFFING_RATIO`: Actual/Expected staffing ratio

### ⏱️ Temporal Variables

* `YEAR`, `MONTH`

---

## 🛠️ Methodology

### 1. Data Processing

* Load and clean Excel dataset
* Handle missing or inconsistent values
* Normalize and prepare variables for analysis
* Compute derived metrics (e.g., staffing ratio)

### 2. Exploratory Data Analysis (EDA)

* Identify trends in delays across time and location
* Examine distributions of weather and staffing variables
* Detect correlations between features

### 3. Visual Analytics Dashboard

An interactive dashboard will be developed to explore relationships across multiple dimensions.

Planned visualizations include:

* **🗺️ Geographic Map**

  * Airports plotted across the U.S.
  * Color: delay severity
  * Size: flight volume

* **📈 Time Series (Line Chart)**

  * Monthly delay trends
  * Highlights seasonality

* **🌧️ Weather vs Delay (Scatter Plot)**

  * Example: precipitation vs delay
  * Identifies weather impact

* **👨‍✈️ Staffing vs Delay (Scatter Plot)**

  * Staffing ratio vs delay
  * Evaluates operational constraints

* **📊 Ranked Bar Chart**

  * Airports ranked by delay/cancellation rates

* **🔗 Parallel Coordinates Plot**

  * Multi-variable relationships
  * Includes weather, staffing, elevation, and delays

---

## ⚙️ Features (Planned)

* Interactive filtering (time, airport, weather conditions)
* Linked visualizations (cross-filtering across charts)
* Tooltips with detailed data
* Dynamic highlighting of selected data points

---

## 🚀 How to Run

### 1. Install dependencies

```bash
pip install -r requirements.txt
```

### 2. Run the app

```bash
python app.py
```

*(If using Streamlit later, this will change to `streamlit run app.py`.)*

---

## 📁 Project Structure

```bash
flight-delay-project/
│── data.xlsx
│── app.py
│── README.md
│── requirements.txt
```

---

## 📈 Expected Outcomes

* Identify **key drivers of flight delays**
* Compare the impact of **weather vs staffing shortages**
* Detect **high-risk airports and time periods**
* Evaluate whether **elevation contributes to delays**
* Demonstrate how **visual analytics reveals complex relationships**

---

## 🌟 Significance

Understanding the causes of flight delays can:

* Improve airline scheduling and operations
* Enhance passenger experience
* Support better infrastructure and staffing decisions
* Inform policy and resource allocation

This project highlights the value of **data-driven decision making** and **interactive visualization** in analyzing complex systems like air transportation.

---

## 🔮 Future Work

* Incorporate real-time flight data APIs
* Expand to more airports and years
* Add predictive modeling (delay prediction)
* Enhance UI/UX for public-facing dashboard

---

## 👤 Authors

Margaret Jin
Dhinak Gaggenapally

---

## 📎 Notes

This project is intended for academic and exploratory purposes, focusing on uncovering insights rather than building production-level forecasting systems.
