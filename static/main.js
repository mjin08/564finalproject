// Global state
let allData = [];
let filteredData = [];
let airportList = [];
let brushes = {}; // To store brush states for each chart
let hideFiltered = false;
let mapSvg = null;
let mapZoomBehavior = null;

const margins = { top: 20, right: 30, bottom: 50, left: 60 };
const delayColorScale = d3.scaleSequential(d3.interpolateYlOrRd).domain([0, 30]);
const analyticalColorScale = d3.scaleSequential(d3.interpolateBlues).domain([0, 30]);
const analyticalAccent = '#3b82f6';
const airportSizeCategoryColors = {
    small: '#16a34a',
    medium: '#2563eb',
    large: '#9333ea'
};
const VARIABLE_LABELS = {
    SUM_FLIGHTS: 'Total Flights',
    AVG_DISTANCE: 'Avg Distance (mi)',
    AVG_AIR_TIME: 'Avg Air Time (min)',
    SUM_DIVERTED: 'Total Diverted',
    AVG_CANCELLED: 'Cancellation Rate (%)',
    AVG_ARR_DEL15: 'Arr. Delayed >15min (%)',
    AVG_DEP_DEL15: 'Dep. Delayed >15min (%)',
    AVG_ARR_DELAY_NEW: 'Avg Arrival Delay (min)',
    AVG_DEP_DELAY_NEW: 'Avg Departure Delay (min)',
    TAVG: 'Avg Temperature (F)',
    TMAX: 'Max Temperature (F)',
    TMIN: 'Min Temperature (F)',
    PRCP: 'Precipitation (in)',
    SNOW: 'Snowfall (in)',
    ORIGIN: 'Airport',
    ORIGIN_CITY_NAME: 'City',
    ORIGIN_STATE_ABR: 'State',
    ELEVATION: 'Elevation (ft)',
    EXPECTED_STAFFING: 'Expected Staffing',
    ACTUAL_STAFFING: 'Actual Staffing',
    STAFFING_RATIO: 'Staffing Ratio',
    YEAR: 'Year',
    MONTH: 'Month'
};

const SCATTER_VARIABLE_KEYS = [
    'PRCP',
    'SNOW',
    'TAVG',
    'TMAX',
    'TMIN',
    'ELEVATION',
    'STAFFING_RATIO',
    'EXPECTED_STAFFING',
    'ACTUAL_STAFFING',
    'AVG_CANCELLED',
    'AVG_DEP_DEL15',
    'AVG_ARR_DEL15',
    'AVG_DEP_DELAY_NEW',
    'AVG_ARR_DELAY_NEW',
    'SUM_FLIGHTS',
    'SUM_DIVERTED',
    'AVG_AIR_TIME',
    'AVG_DISTANCE'
];

const scatterVariableOptions = SCATTER_VARIABLE_KEYS.map(key => ({
    key,
    label: VARIABLE_LABELS[key] || key
}));

function getVariableLabel(key) {
    return VARIABLE_LABELS[key] || key;
}

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const response = await fetch('/data');
        const data = await response.json();
        allData = data.raw_data;
        airportList = data.airports;
        
        // Convert dates
        allData.forEach(d => {
            d.date = new Date(d.YEAR, d.MONTH - 1, 1);
        });

        filteredData = [...allData];
        
        setupControls();
        initDashboard();
        
        window.addEventListener('resize', debounce(() => {
            initDashboard();
        }, 250));

    } catch (err) {
        console.error("Error loading data:", err);
    }
});

function setupControls() {
    const airportSelect = d3.select('#airport-select');
    airportList.forEach(a => {
        airportSelect.append('option').attr('value', a).text(a);
    });

    airportSelect.on('change', applyFilters);
    d3.select('#year-select').on('change', applyFilters);
    d3.select('#hide-filtered-toggle').on('change', (event) => {
        hideFiltered = event.target.checked;
        syncBrushes();
    });
    d3.select('#reset-selections').on('click', resetSelections);
    d3.select('#reset-brushes').on('click', resetBrushes);
    d3.select('#reset-zoom').on('click', resetMapZoom);
    d3.select('#reset-all').on('click', resetAll);

    setupScatterControls();
    updateRecordCount();
    renderCategoryLegend();
}

function setupScatterControls() {
    const xSelect = d3.select('#scatter-x-select');
    const ySelect = d3.select('#scatter-y-select');
    if (xSelect.empty() || ySelect.empty()) return;

    xSelect.selectAll('option')
        .data(scatterVariableOptions)
        .enter()
        .append('option')
        .attr('value', d => d.key)
        .text(d => d.label);

    ySelect.selectAll('option')
        .data(scatterVariableOptions)
        .enter()
        .append('option')
        .attr('value', d => d.key)
        .text(d => d.label);

    xSelect.property('value', 'PRCP');
    ySelect.property('value', 'AVG_ARR_DELAY_NEW');

    function onScatterAxisChange() {
        brushes.variable = null;
        drawConfigurableScatter();
        syncBrushes();
    }

    xSelect.on('change', onScatterAxisChange);
    ySelect.on('change', onScatterAxisChange);
}

function renderCategoryLegend() {
    const legend = d3.select('#category-legend');
    if (legend.empty()) return;

    const items = [
        { key: 'small', label: 'Small' },
        { key: 'medium', label: 'Medium' },
        { key: 'large', label: 'Large' }
    ];

    legend.selectAll('*').remove();
    legend.append('span').attr('class', 'category-legend-title').text('Airport Size:');

    const item = legend.selectAll('.category-legend-item')
        .data(items)
        .enter()
        .append('span')
        .attr('class', 'category-legend-item');

    item.append('span')
        .attr('class', 'category-legend-swatch')
        .style('background-color', d => airportSizeCategoryColors[d.key]);

    item.append('span').text(d => d.label);
}

function updateRecordCount() {
    d3.select('#record-count').text(filteredData.length);
}

function applyFilters() {
    const airport = d3.select('#airport-select').property('value');
    const year = d3.select('#year-select').property('value');

    // Base filter changes (dropdown/map click) should reset any active linked brushes.
    brushes = {};
    d3.select('body').classed('pcp-filter-active', false);

    filteredData = allData.filter(d => {
        const matchAirport = airport === 'all' || d.ORIGIN === airport;
        const matchYear = year === 'all' || String(d.YEAR) === year;
        return matchAirport && matchYear;
    });

    updateRecordCount();
    initDashboard(); // Redraw everything with new base filters
}

function resetBrushes() {
    brushes = {};
    d3.selectAll('.brush').call(d3.brush().move, null);
    d3.selectAll('.brush-x').call(d3.brushX().move, null);
    syncBrushes();
}

function resetSelections() {
    d3.select('#airport-select').property('value', 'all');
    d3.select('#year-select').property('value', 'all');
    applyFilters();
}

function resetMapZoom() {
    if (!mapSvg || !mapZoomBehavior) return;
    mapSvg.transition().duration(300).call(mapZoomBehavior.transform, d3.zoomIdentity);
}

function resetAll() {
    hideFiltered = false;
    d3.select('#hide-filtered-toggle').property('checked', false);
    resetSelections();
    resetBrushes();
    resetMapZoom();
}

function initDashboard() {
    drawMap();
    drawTimeSeries();
    drawConfigurableScatter();
    drawBarChart();
    drawPCP();
}

function getAirportSizeCategoryMap(data) {
    const airportTotals = d3.rollups(
        data,
        v => d3.sum(v, d => d.SUM_FLIGHTS),
        d => d.ORIGIN
    )
        .map(([origin, totalFlights]) => ({ origin, totalFlights }))
        .sort((a, b) => a.totalFlights - b.totalFlights);

    const categoryMap = new Map();
    if (airportTotals.length === 0) return categoryMap;

    if (airportTotals.length <= 3) {
        airportTotals.forEach((d, i) => {
            const category = i === 0 ? 'small' : i === 1 ? 'medium' : 'large';
            categoryMap.set(d.origin, category);
        });
        return categoryMap;
    }

    const values = airportTotals.map(d => d.totalFlights);
    const minVal = d3.min(values);
    const maxVal = d3.max(values);

    // Deterministic 1D k-means initialization across value range.
    let centroids = [
        minVal,
        minVal + (maxVal - minVal) / 2,
        maxVal
    ];

    let assignments = new Array(values.length).fill(0);
    for (let iter = 0; iter < 30; iter++) {
        let changed = false;

        for (let i = 0; i < values.length; i++) {
            const v = values[i];
            let bestIdx = 0;
            let bestDist = Math.abs(v - centroids[0]);
            for (let c = 1; c < centroids.length; c++) {
                const dist = Math.abs(v - centroids[c]);
                if (dist < bestDist) {
                    bestDist = dist;
                    bestIdx = c;
                }
            }
            if (assignments[i] !== bestIdx) {
                assignments[i] = bestIdx;
                changed = true;
            }
        }

        const sums = [0, 0, 0];
        const counts = [0, 0, 0];
        for (let i = 0; i < values.length; i++) {
            const cluster = assignments[i];
            sums[cluster] += values[i];
            counts[cluster] += 1;
        }

        for (let c = 0; c < centroids.length; c++) {
            if (counts[c] > 0) {
                centroids[c] = sums[c] / counts[c];
            }
        }

        if (!changed) break;
    }

    // Order clusters by centroid to map them consistently to size labels.
    const orderedClusters = centroids
        .map((value, idx) => ({ idx, value }))
        .sort((a, b) => a.value - b.value);
    const clusterToCategory = new Map([
        [orderedClusters[0].idx, 'small'],
        [orderedClusters[1].idx, 'medium'],
        [orderedClusters[2].idx, 'large']
    ]);

    airportTotals.forEach((d, i) => {
        categoryMap.set(d.origin, clusterToCategory.get(assignments[i]));
    });

    return categoryMap;
}

function getAirportCategoryColor(origin, categoryMap) {
    const category = categoryMap.get(origin) || 'medium';
    return airportSizeCategoryColors[category];
}

function getAirportCategoryLabel(origin, categoryMap) {
    const category = categoryMap.get(origin) || 'medium';
    return category.charAt(0).toUpperCase() + category.slice(1);
}

function getCurrentAirportCategoryMap() {
    const selectedYear = d3.select('#year-select').property('value');
    const clusteringData = allData.filter(d => selectedYear === 'all' || String(d.YEAR) === selectedYear);
    return getAirportSizeCategoryMap(clusteringData);
}

// Linked Brushing Core
function updateHighlighting() {
    const isBrushed = Object.values(brushes).some(b => b !== null);
    
    let selectedData = filteredData;
    
    // If any brushes are active, intersect them
    if (isBrushed) {
        // This is a simplified version where we highlight points that meet ALL brush criteria
        // In a more complex version, we might want "cross-filtering"
    }

    // For simplicity in this implementation, we will update the opacity of elements 
    // across all charts based on the current brush selections.
}

// --- Visualizations ---

async function drawMap() {
    const container = d3.select('#map-viz');
    container.selectAll('*').remove();
    const width = container.node().clientWidth;
    const height = container.node().clientHeight;
    const selectedAirport = d3.select('#airport-select').property('value');
    const selectedYear = d3.select('#year-select').property('value');

    const svg = container.append('svg').attr('width', width).attr('height', height);
    const mapLayer = svg.append('g');
    
    // Load US TopoJSON
    const us = await d3.json('https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json');
    const projection = d3.geoAlbersUsa().scale(width * 1.3).translate([width / 2, height / 2]);
    const path = d3.geoPath().projection(projection);

    mapLayer.append('path')
        .datum(topojson.feature(us, us.objects.states))
        .attr('d', path)
        .attr('fill', '#f1f5f9')
        .attr('stroke', '#cbd5e1');

    // Aggregate data by airport for the map
    const airportData = d3.rollups(filteredData, 
        v => ({
            lat: v[0].LAT,
            lon: v[0].LON,
            avgDelay: d3.mean(v, d => d.AVG_ARR_DELAY_NEW),
            sumFlights: d3.sum(v, d => d.SUM_FLIGHTS),
            origin: v[0].ORIGIN
        }),
        d => d.ORIGIN
    ).map(([k, v]) => v);

    // Keep bubble sizes stable when an airport is selected by scaling against
    // the full year-filtered airport set (not the airport-filtered view).
    const mapScaleData = allData.filter(d => selectedYear === 'all' || String(d.YEAR) === selectedYear);
    const mapScaleByAirport = d3.rollups(
        mapScaleData,
        v => d3.sum(v, d => d.SUM_FLIGHTS),
        d => d.ORIGIN
    ).map(([origin, sumFlights]) => ({ origin, sumFlights }));

    const sizeScale = d3.scaleSqrt()
        .domain([0, d3.max(mapScaleByAirport, d => d.sumFlights) || 1])
        .range([2, 15]);

    mapLayer.selectAll('.airport-dot')
        .data(airportData)
        .enter()
        .append('circle')
        .attr('class', 'airport-dot')
        .attr('cx', d => projection([d.lon, d.lat])?.[0])
        .attr('cy', d => projection([d.lon, d.lat])?.[1])
        .attr('r', d => sizeScale(d.sumFlights))
        .attr('fill', d => delayColorScale(d.avgDelay))
        .attr('stroke', d => selectedAirport !== 'all' && d.origin === selectedAirport ? 'black' : 'white')
        .attr('stroke-width', d => selectedAirport !== 'all' && d.origin === selectedAirport ? 2 : 1)
        .on('mouseover', (event, d) => showTooltip(event, `<strong>${d.origin}</strong><br>Avg Arrival Delay: ${d.avgDelay.toFixed(1)}m<br>Flights: ${d.sumFlights}`))
        .on('mouseout', hideTooltip)
        .on('click', (event, d) => {
            const airportSelect = d3.select('#airport-select');
            const currentAirport = airportSelect.property('value');
            const nextAirport = currentAirport === d.origin ? 'all' : d.origin;
            airportSelect.property('value', nextAirport);
            applyFilters();
        });

    const zoom = d3.zoom()
        .scaleExtent([1, 8])
        .translateExtent([[0, 0], [width, height]])
        .on('zoom', (event) => {
            mapLayer.attr('transform', event.transform);
        });

    svg.call(zoom);
    mapSvg = svg;
    mapZoomBehavior = zoom;
}

function drawTimeSeries() {
    const container = d3.select('#ts-viz');
    container.selectAll('*').remove();
    const width = container.node().clientWidth;
    const height = container.node().clientHeight;

    const svg = container.append('svg').attr('width', width).attr('height', height);
    const innerWidth = width - margins.left - margins.right;
    const innerHeight = height - margins.top - margins.bottom;

    const g = svg.append('g').attr('transform', `translate(${margins.left},${margins.top})`);

    const selectedYear = d3.select('#year-select').property('value');
    const selectedAirport = d3.select('#airport-select').property('value');
    const airportCategoryMap = getCurrentAirportCategoryMap();
    const averageBaseData = allData.filter(d => selectedYear === 'all' || String(d.YEAR) === selectedYear);

    const aggData = d3.rollups(averageBaseData,
        v => d3.mean(v, d => d.AVG_ARR_DELAY_NEW),
        d => d.date.getTime()
    ).map(([date, val]) => ({ date: new Date(date), val }))
    .sort((a, b) => a.date - b.date);

    const airportSeries = d3.rollups(
        filteredData,
        v => d3.rollups(
            v,
            vv => d3.mean(vv, d => d.AVG_ARR_DELAY_NEW),
            d => d.date.getTime()
        )
            .map(([date, val]) => ({ date: new Date(date), val }))
            .sort((a, b) => a.date - b.date),
        d => d.ORIGIN
    ).map(([origin, values]) => ({ origin, values }));

    const x = d3.scaleTime().domain(d3.extent(aggData, d => d.date)).range([0, innerWidth]);
    const maxAverageVal = d3.max(aggData, d => d.val) || 0;
    const maxAirportVal = d3.max(airportSeries, s => d3.max(s.values, v => v.val)) || 0;
    const y = d3.scaleLinear().domain([0, Math.max(maxAverageVal, maxAirportVal) * 1.1 || 10]).range([innerHeight, 0]);

    const isAirportSelected = selectedAirport !== 'all';
    const airportOpacity = (origin) => {
        if (!isAirportSelected) return 0.2;
        return origin === selectedAirport ? 1 : 0.1;
    };
    const averageLineWidth = 2.5;
    const averageDotRadius = 3;
    const airportLineWidth = (origin) => (isAirportSelected && origin === selectedAirport ? averageLineWidth : 1.6);
    const airportPointRadius = (origin) => (isAirportSelected && origin === selectedAirport ? averageDotRadius : 2.2);

    const airportPointData = airportSeries.flatMap(series =>
        series.values.map(v => ({ ...v, origin: series.origin }))
    );

    g.append('g').attr('transform', `translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(innerWidth / 80));
    g.append('g').call(d3.axisLeft(y));

    const line = d3.line().x(d => x(d.date)).y(d => y(d.val));
    const averageLineColor = '#1f2937';

    const airportLineSelection = g.append('g')
        .attr('class', 'airport-lines')
        .selectAll('.airport-line')
        .data(airportSeries)
        .enter()
        .append('path')
        .attr('class', 'airport-line')
        .attr('fill', 'none')
        .attr('stroke', d => getAirportCategoryColor(d.origin, airportCategoryMap))
        .attr('stroke-opacity', d => airportOpacity(d.origin))
        .attr('stroke-width', d => airportLineWidth(d.origin))
        .attr('d', d => line(d.values))
        .style('pointer-events', 'stroke');

    const airportDotSelection = g.append('g')
        .attr('class', 'airport-trend-dots')
        .selectAll('.airport-trend-dot')
        .data(airportPointData)
        .enter()
        .append('circle')
        .attr('class', 'airport-trend-dot')
        .attr('cx', d => x(d.date))
        .attr('cy', d => y(d.val))
        .attr('r', d => airportPointRadius(d.origin))
        .attr('fill', d => getAirportCategoryColor(d.origin, airportCategoryMap))
        .attr('opacity', d => airportOpacity(d.origin))
        .style('pointer-events', 'all')
        .style('cursor', 'pointer')
        .on('mouseover', (event, d) => {
            setAirportTrendHighlight(d.origin);
            const category = getAirportCategoryLabel(d.origin, airportCategoryMap);
            showTooltip(event, `<strong>${d.origin}</strong><br>Size: ${category}<br>${d3.timeFormat("%b %Y")(d.date)}: ${d.val.toFixed(1)}m`);
        })
        .on('mouseout', () => {
            setAirportTrendHighlight(null);
            hideTooltip();
        });

    function setAirportTrendHighlight(origin) {
        if (!origin) {
            airportLineSelection
                .attr('stroke-opacity', d => airportOpacity(d.origin))
                .attr('stroke-width', d => airportLineWidth(d.origin));

            airportDotSelection
                .attr('opacity', d => airportOpacity(d.origin))
                .attr('r', d => airportPointRadius(d.origin));
            return;
        }

        airportLineSelection
            .attr('stroke-opacity', d => d.origin === origin ? 1 : airportOpacity(d.origin))
            .attr('stroke-width', d => d.origin === origin ? 3.4 : airportLineWidth(d.origin));

        airportDotSelection
            .attr('opacity', d => d.origin === origin ? 1 : airportOpacity(d.origin))
            .attr('r', d => d.origin === origin ? 3.6 : airportPointRadius(d.origin));
    }

    airportLineSelection
        .style('cursor', 'pointer')
        .on('mouseover', (event, d) => {
            setAirportTrendHighlight(d.origin);
        })
        .on('mouseout', () => {
            setAirportTrendHighlight(null);
        });

    g.append('path')
        .datum(aggData)
        .attr('class', 'avg-line')
        .attr('fill', 'none')
        .attr('stroke', averageLineColor)
        .attr('stroke-width', averageLineWidth)
        .attr('d', line);

    // Axis Labels
    g.append('text').attr('x', innerWidth / 2).attr('y', innerHeight + 40).attr('text-anchor', 'middle').attr('class', 'axis-label').text('Month/Year');
    g.append('text').attr('transform', 'rotate(-90)').attr('x', -innerHeight / 2).attr('y', -45).attr('text-anchor', 'middle').attr('class', 'axis-label').text('Avg Arrival Delay (min)');

    g.selectAll('.dot')
        .data(aggData)
        .enter().append('circle')
        .attr('class', 'dot')
        .attr('cx', d => x(d.date))
        .attr('cy', d => y(d.val))
        .attr('r', averageDotRadius)
        .attr('fill', averageLineColor)
        .on('mouseover', (event, d) => showTooltip(event, `<strong>${d3.timeFormat("%b %Y")(d.date)}</strong><br>Avg Arrival Delay: ${d.val.toFixed(1)}m`))
        .on('mouseout', hideTooltip);

    // Brush for time series
    const brush = d3.brushX()
        .extent([[0, 0], [innerWidth, innerHeight]])
        .on('brush end', (event) => {
            if (!event.selection) {
                brushes.ts = null;
            } else {
                const [x0, x1] = event.selection.map(x.invert);
                brushes.ts = d => d.date >= x0 && d.date <= x1;
            }
            syncBrushes();
        });

    const brushG = g.append('g').attr('class', 'brush-x').call(brush);
    brushG.lower();
}

function drawConfigurableScatter() {
    const xKey = d3.select('#scatter-x-select').property('value') || 'PRCP';
    const yKey = d3.select('#scatter-y-select').property('value') || 'AVG_ARR_DELAY_NEW';
    const xLabel = scatterVariableOptions.find(d => d.key === xKey)?.label || xKey;
    const yLabel = scatterVariableOptions.find(d => d.key === yKey)?.label || yKey;

    drawScatter('#scatter-viz', xKey, yKey, xLabel, yLabel, 'variable');
}

function drawScatter(selector, xKey, yKey, xLabel, yLabel, brushId) {
    const container = d3.select(selector);
    container.selectAll('*').remove();
    const width = container.node().clientWidth;
    const height = container.node().clientHeight;

    const svg = container.append('svg').attr('width', width).attr('height', height);
    const innerWidth = width - margins.left - margins.right;
    const innerHeight = height - margins.top - margins.bottom;
    const airportCategoryMap = getCurrentAirportCategoryMap();

    const g = svg.append('g').attr('transform', `translate(${margins.left},${margins.top})`);

    function formatMetricValue(key, value) {
        if (value == null || !Number.isFinite(+value)) return value;
        if (['SUM_FLIGHTS', 'SUM_DIVERTED', 'EXPECTED_STAFFING', 'ACTUAL_STAFFING'].includes(key)) return (+value).toFixed(0);
        if (['STAFFING_RATIO'].includes(key)) return (+value).toFixed(3);
        return (+value).toFixed(2);
    }

    const x = d3.scaleLinear().domain([0, d3.max(filteredData, d => d[xKey]) * 1.05 || 1]).range([0, innerWidth]);
    const y = d3.scaleLinear().domain([0, d3.max(filteredData, d => d[yKey]) * 1.05 || 1]).range([innerHeight, 0]);

    g.append('g').attr('transform', `translate(0,${innerHeight})`).call(d3.axisBottom(x).ticks(5));
    g.append('g').call(d3.axisLeft(y).ticks(5));

    // Labels
    g.append('text').attr('x', innerWidth / 2).attr('y', innerHeight + 40).attr('text-anchor', 'middle').attr('class', 'axis-label').text(xLabel);
    g.append('text').attr('transform', 'rotate(-90)').attr('x', -innerHeight / 2).attr('y', -45).attr('text-anchor', 'middle').attr('class', 'axis-label').text(yLabel);

    const circles = g.selectAll('circle')
        .data(filteredData)
        .enter().append('circle')
        .attr('cx', d => x(d[xKey]))
        .attr('cy', d => y(d[yKey]))
        .attr('r', 3)
        .attr('fill', d => getAirportCategoryColor(d.ORIGIN, airportCategoryMap))
        .attr('opacity', 0.6)
        .on('mouseover', (event, d) => {
            const category = getAirportCategoryLabel(d.ORIGIN, airportCategoryMap);
            const detailOrder = [
                'PRCP', 'SNOW', 'TAVG', 'TMAX', 'TMIN', 'ELEVATION',
                'EXPECTED_STAFFING', 'ACTUAL_STAFFING', 'STAFFING_RATIO',
                'AVG_CANCELLED', 'AVG_DEP_DEL15', 'AVG_ARR_DEL15',
                'AVG_DEP_DELAY_NEW', 'AVG_ARR_DELAY_NEW',
                'SUM_FLIGHTS', 'SUM_DIVERTED', 'AVG_AIR_TIME', 'AVG_DISTANCE'
            ];

            const highlightedKeys = new Set([xKey, yKey]);

            const detailsHtml = detailOrder
                .filter(key => d[key] !== undefined && d[key] !== null)
                .map(key => {
                    const row = `${getVariableLabel(key)}: ${formatMetricValue(key, d[key])}`;
                    return highlightedKeys.has(key) ? `<strong>${row}</strong>` : row;
                })
                .join('<br>');

            showTooltip(
                event,
                `<strong>${d.ORIGIN}</strong> (${d.YEAR}-${String(d.MONTH).padStart(2, '0')})<br>Size: ${category}<br>${detailsHtml}`
            );
        })
        .on('mouseout', hideTooltip);

    const brush = d3.brush()
        .extent([[0, 0], [innerWidth, innerHeight]])
        .on('brush end', (event) => {
            if (!event.selection) {
                brushes[brushId] = null;
            } else {
                const [[x0, y1], [x1, y0]] = event.selection.map(d => [x.invert(d[0]), y.invert(d[1])]);
                brushes[brushId] = d => d[xKey] >= x0 && d[xKey] <= x1 && d[yKey] >= y0 && d[yKey] <= y1;
            }
            syncBrushes();
        });

    const brushG = g.append('g').attr('class', 'brush').call(brush);
    brushG.lower();
}

function drawBarChart() {
    const topDelayContainer = d3.select('#top-delay-viz');
    const airportSizeContainer = d3.select('#airport-size-viz');
    if (topDelayContainer.empty() || airportSizeContainer.empty()) return;

    topDelayContainer.selectAll('*').remove();
    airportSizeContainer.selectAll('*').remove();

    const topDelayWidth = topDelayContainer.node().clientWidth;
    const topDelayHeight = topDelayContainer.node().clientHeight;
    const airportSizeWidth = airportSizeContainer.node().clientWidth;
    const airportSizeHeight = airportSizeContainer.node().clientHeight;

    const topDelaySvg = topDelayContainer.append('svg').attr('width', topDelayWidth).attr('height', topDelayHeight);
    const airportSizeSvg = airportSizeContainer.append('svg').attr('width', airportSizeWidth).attr('height', airportSizeHeight);

    const topDelayInnerWidth = topDelayWidth - margins.left - margins.right;
    const topDelayInnerHeight = topDelayHeight - margins.top - margins.bottom;
    const airportSizeInnerWidth = airportSizeWidth - margins.left - margins.right;
    const airportSizeInnerHeight = airportSizeHeight - margins.top - margins.bottom;
    const airportCategoryMap = getCurrentAirportCategoryMap();

    // Left chart: Top 10 by average delay
    const aggDataByDelay = d3.rollups(filteredData,
        v => ({
            avgDelay: d3.mean(v, d => d.AVG_ARR_DELAY_NEW),
            totalFlights: d3.sum(v, d => d.SUM_FLIGHTS)
        }),
        d => d.ORIGIN
    ).map(([origin, stats]) => ({ origin, val: stats.avgDelay, totalFlights: stats.totalFlights }))
    .sort((a, b) => b.val - a.val)
    .slice(0, 10);

    const gLeft = topDelaySvg.append('g').attr('transform', `translate(${margins.left},${margins.top})`);
    const yLeft = d3.scaleBand().domain(aggDataByDelay.map(d => d.origin)).range([0, topDelayInnerHeight]).padding(0.2);
    const xLeft = d3.scaleLinear().domain([0, d3.max(aggDataByDelay, d => d.val) || 10]).range([0, topDelayInnerWidth]);

    gLeft.append('g').call(d3.axisLeft(yLeft));
    gLeft.append('g').attr('transform', `translate(0,${topDelayInnerHeight})`).call(d3.axisBottom(xLeft).ticks(5));
    
    gLeft.append('text').attr('x', topDelayInnerWidth / 2).attr('y', topDelayInnerHeight + 40).attr('text-anchor', 'middle').attr('class', 'axis-label').text('Avg Arrival Delay (min)');
    gLeft.append('text').attr('transform', 'rotate(-90)').attr('x', -topDelayInnerHeight / 2).attr('y', -45).attr('text-anchor', 'middle').attr('class', 'axis-label').text('Airport');

    gLeft.selectAll('rect')
        .data(aggDataByDelay)
        .enter().append('rect')
        .attr('y', d => yLeft(d.origin))
        .attr('x', 0)
        .attr('height', yLeft.bandwidth())
        .attr('width', d => xLeft(d.val))
        .attr('fill', d => getAirportCategoryColor(d.origin, airportCategoryMap))
        .on('mouseover', (event, d) => {
            const category = getAirportCategoryLabel(d.origin, airportCategoryMap);
            showTooltip(event, `<strong>${d.origin}</strong><br>Size: ${category}<br>Avg Arrival Delay: ${d.val.toFixed(1)}m<br>Total Flights: ${d.totalFlights.toFixed(0)}`);
        })
        .on('mouseout', hideTooltip)
        .on('click', (event, d) => {
            const airportSelect = d3.select('#airport-select');
            const currentAirport = airportSelect.property('value');
            const nextAirport = currentAirport === d.origin ? 'all' : d.origin;
            airportSelect.property('value', nextAirport);
            applyFilters();
        });

    // Right chart: Airport size vs delay scatter for same-scale comparisons
    const airportScaleData = d3.rollups(filteredData,
        v => ({
            avgDelay: d3.mean(v, d => d.AVG_ARR_DELAY_NEW),
            totalFlights: d3.sum(v, d => d.SUM_FLIGHTS)
        }),
        d => d.ORIGIN
    ).map(([origin, stats]) => ({
        origin,
        avgDelay: stats.avgDelay,
        totalFlights: stats.totalFlights
    }));

    const gRight = airportSizeSvg.append('g').attr('transform', `translate(${margins.left},${margins.top})`);
    const xRight = d3.scaleLinear()
        .domain([0, d3.max(airportScaleData, d => d.totalFlights) * 1.05 || 1])
        .range([0, airportSizeInnerWidth]);
    const yRight = d3.scaleLinear()
        .domain([0, d3.max(airportScaleData, d => d.avgDelay) * 1.1 || 10])
        .range([airportSizeInnerHeight, 0]);

    const xRightAxis = d3.axisBottom(xRight)
        .ticks(3);

    gRight.append('g').attr('transform', `translate(0,${airportSizeInnerHeight})`).call(xRightAxis);
    gRight.append('g').call(d3.axisLeft(yRight).ticks(5));

    gRight.append('text').attr('x', airportSizeInnerWidth / 2).attr('y', airportSizeInnerHeight + 40).attr('text-anchor', 'middle').attr('class', 'axis-label').text('Total Flights');
    gRight.append('text').attr('transform', 'rotate(-90)').attr('x', -airportSizeInnerHeight / 2).attr('y', -45).attr('text-anchor', 'middle').attr('class', 'axis-label').text('Avg Arrival Delay (min)');

    gRight.selectAll('.airport-scale-dot')
        .data(airportScaleData)
        .enter().append('circle')
        .attr('class', 'airport-scale-dot')
        .attr('cx', d => xRight(d.totalFlights))
        .attr('cy', d => yRight(d.avgDelay))
        .attr('r', 5)
        .attr('fill', d => getAirportCategoryColor(d.origin, airportCategoryMap))
        .attr('opacity', 0.85)
        .on('mouseover', (event, d) => {
            const category = getAirportCategoryLabel(d.origin, airportCategoryMap);
            showTooltip(event, `<strong>${d.origin}</strong><br>Size: ${category}<br>Total Flights: ${d.totalFlights.toFixed(0)}<br>Avg Arrival Delay: ${d.avgDelay.toFixed(1)}m`);
        })
        .on('mouseout', hideTooltip)
        .on('click', (event, d) => {
            const airportSelect = d3.select('#airport-select');
            const currentAirport = airportSelect.property('value');
            const nextAirport = currentAirport === d.origin ? 'all' : d.origin;
            airportSelect.property('value', nextAirport);
            applyFilters();
        });

    const airportScaleBrush = d3.brush()
        .extent([[0, 0], [airportSizeInnerWidth, airportSizeInnerHeight]])
        .on('brush end', (event) => {
            if (!event.selection) {
                brushes.airportScale = null;
            } else {
                const [[sx0, sy0], [sx1, sy1]] = event.selection;
                const selectedOrigins = new Set(
                    airportScaleData
                        .filter(d => {
                            const px = xRight(d.totalFlights);
                            const py = yRight(d.avgDelay);
                            return px >= sx0 && px <= sx1 && py >= sy0 && py <= sy1;
                        })
                        .map(d => d.origin)
                );
                brushes.airportScale = d => selectedOrigins.has(d.ORIGIN || d.origin);
            }
            syncBrushes();
        });

    const airportScaleBrushG = gRight.append('g').attr('class', 'brush').call(airportScaleBrush);
    airportScaleBrushG.lower();
}

function drawPCP() {
    const container = d3.select('#pcp-viz');
    container.selectAll('*').remove();
    const width = container.node().clientWidth;
    const height = container.node().clientHeight;

    const pcpMargins = { top: margins.top, right: margins.right, bottom: 10, left: margins.left };
    const svg = container.append('svg').attr('width', width).attr('height', height);
    const innerWidth = width - pcpMargins.left - pcpMargins.right;
    const innerHeight = height - pcpMargins.top - pcpMargins.bottom;

    const g = svg.append('g').attr('transform', `translate(${pcpMargins.left},${pcpMargins.top})`);

    const airportCategoryMap = getCurrentAirportCategoryMap();

    const dimensions = ['AVG_CANCELLED', 'PRCP', 'SNOW', 'ELEVATION', 'STAFFING_RATIO', 'AVG_DEP_DELAY_NEW', 'AVG_ARR_DELAY_NEW', 'TAVG'];
    const pcpAxisShortLabels = {
        AVG_CANCELLED: 'Cancel Rate (%)',
        PRCP: 'Precip (in)',
        SNOW: 'Snow (in)',
        ELEVATION: 'Elevation (ft)',
        STAFFING_RATIO: 'Staffing Ratio',
        AVG_DEP_DELAY_NEW: 'Avg Dep Delay (min)',
        AVG_ARR_DELAY_NEW: 'Avg Arr Delay (min)',
        TAVG: 'Avg Temp (F)'
    };
    const y = {};
    dimensions.forEach(d => {
        y[d] = d3.scaleLinear()
            .domain(d3.extent(filteredData, p => +p[d]))
            .range([innerHeight, 0]);
    });

    const x = d3.scalePoint().range([0, innerWidth]).domain(dimensions);
    const dragging = {};

    function position(dim) {
        return dragging[dim] == null ? x(dim) : dragging[dim];
    }

    function path(d) {
        return d3.line()(dimensions.map(p => [position(p), y[p](d[p])]));
    }

    function pcpTooltipHtml(d) {
        const monthLabel = String(d.MONTH).padStart(2, '0');
        const category = getAirportCategoryLabel(d.ORIGIN, airportCategoryMap);
        const valueRows = dimensions.map(key => {
            const value = Number.isFinite(+d[key]) ? (+d[key]).toFixed(2) : d[key];
            return `${getVariableLabel(key)}: ${value}`;
        }).join('<br>');

        return `<strong>${d.ORIGIN}</strong> (${d.YEAR}-${monthLabel})<br>Size: ${category}<br>${valueRows}`;
    }

    const paths = g.append('g')
        .attr('class', 'pcp-paths')
        .selectAll(".pcp-path")
        .data(filteredData)
        .enter().append("path")
        .attr("class", "pcp-path")
        .attr("d", path)
        .style("fill", "none")
        .style("stroke", d => getAirportCategoryColor(d.ORIGIN, airportCategoryMap))
        .style('pointer-events', 'stroke')
        .on('mouseover', (event, d) => {
            d3.select(event.currentTarget)
                .classed('hovered', true);
            showTooltip(event, pcpTooltipHtml(d));
        })
        .on('mousemove', (event, d) => showTooltip(event, pcpTooltipHtml(d)))
        .on('mouseout', (event) => {
            d3.select(event.currentTarget)
                .classed('hovered', false);
            hideTooltip();
        });

    const pcpPointData = filteredData.flatMap(record =>
        dimensions.map(dimension => ({
            record,
            dimension,
            value: record[dimension]
        }))
    );

    const pcpPoints = g.append('g')
        .attr('class', 'pcp-points')
        .selectAll('.pcp-point')
        .data(pcpPointData)
        .enter()
        .append('circle')
        .attr('class', 'pcp-point')
        .attr('cx', d => position(d.dimension))
        .attr('cy', d => y[d.dimension](d.value))
        .attr('r', 1.6)
        .attr('fill', d => getAirportCategoryColor(d.record.ORIGIN, airportCategoryMap))
        .attr('opacity', 0.35)
        .style('pointer-events', 'none');

    const axis = g.append('g')
        .attr('class', 'pcp-axes')
        .selectAll('.pcp-axis')
        .data(dimensions, d => d)
        .enter()
        .append('g')
        .attr('class', 'pcp-axis')
        .attr('transform', d => `translate(${x(d)},0)`)
        .style('cursor', 'grab')
        .call(d3.drag()
            .on('start', (event, d) => {
                dragging[d] = x(d);
                d3.select(event.currentTarget).style('cursor', 'grabbing');
            })
            .on('drag', (event, d) => {
                dragging[d] = Math.max(0, Math.min(innerWidth, event.x));
                dimensions.sort((a, b) => position(a) - position(b));
                x.domain(dimensions);

                axis.attr('transform', p => `translate(${position(p)},0)`);
                paths.attr('d', path);
                pcpPoints.attr('cx', p => position(p.dimension));
            })
            .on('end', (event, d) => {
                delete dragging[d];
                d3.select(event.currentTarget).style('cursor', 'grab');

                axis.transition()
                    .duration(200)
                    .attr('transform', p => `translate(${x(p)},0)`);

                paths.transition()
                    .duration(200)
                    .attr('d', path);

                pcpPoints.transition()
                    .duration(200)
                    .attr('cx', p => position(p.dimension));
            })
        );

    axis.each(function(d) {
        d3.select(this).call(d3.axisLeft(y[d]).ticks(5));
    });

    axis.append('text')
        .style('text-anchor', 'middle')
        .attr('y', -10)
        .style('fill', 'black')
        .style('font-size', '10px')
        .text(d => pcpAxisShortLabels[d] || getVariableLabel(d));
}

// Global brushing sync
function syncBrushes() {
    const activeFilters = Object.entries(brushes)
        .filter(([id, f]) => f !== null)
        .map(([id, f]) => f);
    const hasActiveFilters = activeFilters.length > 0;
    d3.select('body').classed('pcp-filter-active', hasActiveFilters);
    
    // Select all markers from all charts
    const circles = d3.selectAll('circle');
    const paths = d3.selectAll('.pcp-path');
    const airportLines = d3.selectAll('.airport-line');
    const rects = d3.selectAll('rect');

    function applyHideMode() {
        circles.style('display', function() {
            const isFiltered = d3.select(this).classed('filtered');
            return hideFiltered && isFiltered ? 'none' : null;
        });
        paths.style('display', function() {
            const isFiltered = d3.select(this).classed('filtered');
            return hideFiltered && isFiltered ? 'none' : null;
        });
        airportLines.style('display', function() {
            const isFiltered = d3.select(this).classed('filtered');
            return hideFiltered && isFiltered ? 'none' : null;
        });
        rects.style('display', function() {
            const isFiltered = d3.select(this).classed('filtered');
            return hideFiltered && isFiltered ? 'none' : null;
        });
    }

    if (activeFilters.length === 0) {
        circles.classed('filtered', false);
        paths.classed('filtered', false);
        airportLines.classed('filtered', false);
        rects.classed('filtered', false);
        applyHideMode();
        return;
    }

    // Individual records (scatter, PCP)
    circles.filter(function() {
        return d3.select(this).classed('airport-dot') === false
            && d3.select(this).classed('dot') === false
            && d3.select(this).classed('airport-scale-dot') === false
            && d3.select(this).classed('airport-trend-dot') === false;
    })
        .each(function(d) {
            const datum = d && d.record ? d.record : d;
            if (!datum) return;
            const isSelected = activeFilters.every(f => f(datum));
            d3.select(this).classed('filtered', !isSelected);
        });

    paths.each(function(d) {
        if (!d) return;
        const isSelected = activeFilters.every(f => f(d));
        d3.select(this).classed('filtered', !isSelected);
    });

    const selectedOrigins = new Set(
        filteredData
            .filter(d => activeFilters.every(f => f(d)))
            .map(d => d.ORIGIN)
    );

    circles.filter(function() {
        return d3.select(this).classed('airport-dot')
            || d3.select(this).classed('airport-scale-dot')
            || d3.select(this).classed('airport-trend-dot');
    })
        .each(function(d) {
            const origin = d?.ORIGIN || d?.origin;
            if (!origin) return;
            d3.select(this).classed('filtered', !selectedOrigins.has(origin));
        });

    airportLines.each(function(d) {
        if (!d || !d.origin) return;
        d3.select(this).classed('filtered', !selectedOrigins.has(d.origin));
    });

    applyHideMode();

    // Aggregated points (Map, Bar, TS) - Highlight if ANY record matches? 
    // Or just let them be for now to avoid confusion.
    // Actually, it's better if they stay as they are or we could aggregate the selection.
}

// Helpers
function showTooltip(event, html) {
    const tooltip = d3.select('#tooltip');
    tooltip.style('opacity', 1)
        .html(html)
        .style('left', (event.pageX + 10) + 'px')
        .style('top', (event.pageY - 10) + 'px');
}

function hideTooltip() {
    d3.select('#tooltip').style('opacity', 0);
}

function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}
