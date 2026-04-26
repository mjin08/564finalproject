// Basic app scaffolding and placeholder drawing functions
let globalData = null;
let correlationDefaultOrder = [];
let selectedAxisOrder = [];
let selectedSet = new Set();
let lastClickedVariable = null;
let selectedDi = 1;
let selectedK = 2;

fetch("/data")
    .then(response => response.json())
    .then(data => {
        globalData = data;
        console.log('loaded /data', data);

        // populate airport select
        populateAirportSelect(data.raw_data || []);

        // initialize correlation/default orders
        correlationDefaultOrder = buildCorrelationOrder(data);
        selectedAxisOrder = [];
        selectedSet = new Set();
        lastClickedVariable = null;

        // Ensure month filter limits match dataset timeframe (2022-01 to 2023-12)
        const monthInput = document.getElementById('month-filter');
        if (monthInput) {
            monthInput.min = '2022-01';
            monthInput.max = '2023-12';
        }

        // Draw all visualizations using full dataset (no filters)
        redrawForFilters('', '');

        attachUIHandlers();
    })
    .catch(err => {
        console.error("Failed to load /data:", err);
    });

function populateAirportSelect(rows) {
    const sel = document.getElementById('airport-select');
    const codes = Array.from(new Set(rows.map(r => r.ORIGIN))).sort();
    codes.forEach(c => {
        if (!c) return;
        const opt = document.createElement('option');
        opt.value = c;
        opt.text = c;
        sel.appendChild(opt);
    });
}

function attachUIHandlers() {
    document.getElementById('airport-select').addEventListener('change', (e) => {
        const code = e.target.value;
        redrawForFilters(code, document.getElementById('month-filter').value);
    });

    document.getElementById('month-filter').addEventListener('change', (e) => {
        const month = e.target.value; // format YYYY-MM
        redrawForFilters(document.getElementById('airport-select').value, month);
    });

    document.getElementById('reset-filters').addEventListener('click', () => {
        document.getElementById('airport-select').value = '';
        document.getElementById('month-filter').value = '';
        redrawForFilters('', '');
    });
}

function redrawForFilters(airportCode, monthStr) {
    let rows = globalData.raw_data || [];
    if (airportCode) rows = rows.filter(r => (r.ORIGIN || '').toUpperCase() === airportCode.toUpperCase());
    if (monthStr) {
        const [y,m] = monthStr.split('-');
        rows = rows.filter(r => String(r.YEAR) === y && String(r.MONTH).padStart(2,'0') === m);
    }
    const subset = { ...globalData, raw_data: rows };
    drawMap(subset);
    drawTimeSeries(subset);
    drawWeatherScatter(subset);
    drawStaffingScatter(subset);
    drawRankedBar(subset);
    drawPCP(subset, selectedK, selectedAxisOrder);
}

function drawMap(data) {
    const container = document.getElementById('map');
    container.innerHTML = '';
    const rows = data.raw_data || [];

    // detect lat/lon columns
    const latKeys = ['LAT', 'LATITUDE', 'ORIGIN_LAT', 'latitude', 'lat'];
    const lonKeys = ['LON', 'LONG', 'LONGITUDE', 'ORIGIN_LON', 'longitude', 'lon'];
    const latKey = latKeys.find(k => rows.length && k in rows[0]);
    const lonKey = lonKeys.find(k => rows.length && k in rows[0]);

    if (latKey && lonKey) {
        // draw simple US map using geoAlbersUsa if topojson/world not available: draw points using projection
        const svg = d3.create('svg').attr('width', 600).attr('height', 350);
        const projection = d3.geoAlbersUsa().scale(1000).translate([300,175]);
        // compute color by avg arrival delay
        const delays = rows.map(r => +r.AVG_ARR_DELAY_NEW || 0);
        const delayScale = d3.scaleSequential(d3.interpolateReds).domain([0, d3.max(delays) || 1]);
        const sizeScale = d3.scaleSqrt().domain([0, d3.max(rows.map(r=>+r.SUM_FLIGHTS||0)) || 1]).range([2,12]);
        rows.forEach(r => {
            const lon = +r[lonKey], lat = +r[latKey];
            const pt = projection([lon, lat]);
            if (!pt) return; // outside projection
            svg.append('circle')
                .attr('cx', pt[0])
                .attr('cy', pt[1])
                .attr('r', sizeScale(+r.SUM_FLIGHTS||0))
                .attr('fill', delayScale(+r.AVG_ARR_DELAY_NEW||0))
                .attr('stroke', '#222')
                .attr('stroke-width', 0.5)
                .attr('opacity', 0.8)
                .append('title').text(`${r.ORIGIN}: delay ${r.AVG_ARR_DELAY_NEW} min, flights ${r.SUM_FLIGHTS}`);
        });
        container.appendChild(svg.node());
    } else {
        // fallback: show ranked list colored by average delay
        const list = document.createElement('div');
        list.className = 'placeholder';
        list.textContent = 'No lat/lon available in dataset. Airport list (color=size/delay):';
        const grouped = d3.rollups(rows, v => d3.mean(v, d => +d.AVG_ARR_DELAY_NEW || 0), d => d.ORIGIN)
            .sort((a,b)=>d3.descending(a[1], b[1]));
        grouped.slice(0,25).forEach(([code,avg]) => {
            const item = document.createElement('div');
            item.textContent = `${code}: avg arr delay ${avg.toFixed(2)} min`;
            list.appendChild(item);
        });
        container.appendChild(list);
    }
}

function drawTimeSeries(data) {
    const container = document.getElementById('timeseries');
    container.innerHTML = '';
    const rows = data.raw_data || [];
    if (!rows.length) { container.appendChild(spanEmpty('No data')); return; }

    // aggregate by year-month
    const parseKey = r => `${r.YEAR}-${String(r.MONTH).padStart(2,'0')}`;
    const agg = d3.rollups(rows, v => d3.mean(v, d => +d.AVG_ARR_DELAY_NEW || 0), parseKey)
        .map(([k,v])=>({date: new Date(k + '-01'), value: v}))
        .sort((a,b)=>a.date - b.date);

    const w = 600, h = 200, margin = {top:10,right:20,bottom:30,left:40};
    const svg = d3.create('svg').attr('width', w).attr('height', h);
    const x = d3.scaleTime().domain(d3.extent(agg, d=>d.date)).range([margin.left, w - margin.right]);
    const y = d3.scaleLinear().domain([0, d3.max(agg, d=>d.value)||1]).nice().range([h - margin.bottom, margin.top]);
    const line = d3.line().x(d=>x(d.date)).y(d=>y(d.value));
    svg.append('path').datum(agg).attr('fill','none').attr('stroke','#0ea5a1').attr('stroke-width',2).attr('d',line);
    // axes
    svg.append('g').attr('transform',`translate(0,${h - margin.bottom})`).call(d3.axisBottom(x).ticks(6));
    svg.append('g').attr('transform',`translate(${margin.left},0)`).call(d3.axisLeft(y));
    container.appendChild(svg.node());
}

function drawWeatherScatter(data) {
    const container = document.getElementById('weather-scatter');
    container.innerHTML = '';
    const rows = data.raw_data || [];
    if (!rows.length) { container.appendChild(spanEmpty('No data')); return; }

    const xVals = rows.map(r=>+r.PRCP||0);
    const yVals = rows.map(r=>+r.AVG_ARR_DELAY_NEW||0);
    const w = 380, h = 220, margin={top:10,right:10,bottom:30,left:40};
    const svg = d3.create('svg').attr('width', w).attr('height', h);
    const x = d3.scaleLinear().domain([0,d3.max(xVals)||1]).nice().range([margin.left,w-margin.right]);
    const y = d3.scaleLinear().domain([0,d3.max(yVals)||1]).nice().range([h-margin.bottom,margin.top]);
    svg.append('g').attr('transform',`translate(0,${h-margin.bottom})`).call(d3.axisBottom(x));
    svg.append('g').attr('transform',`translate(${margin.left},0)`).call(d3.axisLeft(y));
    svg.selectAll('circle').data(rows).join('circle')
        .attr('cx',d=>x(+d.PRCP||0)).attr('cy',d=>y(+d.AVG_ARR_DELAY_NEW||0))
        .attr('r',4).attr('fill','#2563eb').attr('opacity',0.7)
        .append('title').text(d=>`${d.ORIGIN}: PRCP ${d.PRCP}, delay ${d.AVG_ARR_DELAY_NEW}`);
    container.appendChild(svg.node());
}

function drawStaffingScatter(data) {
    const container = document.getElementById('staffing-scatter');
    container.innerHTML = '';
    const rows = data.raw_data || [];
    if (!rows.length) { container.appendChild(spanEmpty('No data')); return; }
    if (!('STAFFING_RATIO' in rows[0])) { container.appendChild(spanEmpty('No staffing data available')); return; }

    const xVals = rows.map(r=>+r.STAFFING_RATIO||0);
    const yVals = rows.map(r=>+r.AVG_ARR_DELAY_NEW||0);
    const w = 380, h = 220, margin={top:10,right:10,bottom:30,left:40};
    const svg = d3.create('svg').attr('width', w).attr('height', h);
    const x = d3.scaleLinear().domain([d3.min(xVals)||0, d3.max(xVals)||1]).nice().range([margin.left,w-margin.right]);
    const y = d3.scaleLinear().domain([0,d3.max(yVals)||1]).nice().range([h-margin.bottom,margin.top]);
    svg.append('g').attr('transform',`translate(0,${h-margin.bottom})`).call(d3.axisBottom(x));
    svg.append('g').attr('transform',`translate(${margin.left},0)`).call(d3.axisLeft(y));
    svg.selectAll('circle').data(rows).join('circle')
        .attr('cx',d=>x(+d.STAFFING_RATIO||0)).attr('cy',d=>y(+d.AVG_ARR_DELAY_NEW||0))
        .attr('r',4).attr('fill','#ef4444').attr('opacity',0.7)
        .append('title').text(d=>`${d.ORIGIN}: staff ratio ${d.STAFFING_RATIO}, delay ${d.AVG_ARR_DELAY_NEW}`);
    container.appendChild(svg.node());
}

function drawRankedBar(data) {
    const container = document.getElementById('ranked-bar');
    container.innerHTML = '';
    const rows = data.raw_data || [];
    if (!rows.length) { container.appendChild(spanEmpty('No data')); return; }

    const grouped = d3.rollups(rows, v => d3.mean(v, d => +d.AVG_ARR_DELAY_NEW || 0), d => d.ORIGIN)
        .map(([k,v])=>({origin:k, value:v})).sort((a,b)=>d3.descending(a.value,b.value));
    const top = grouped.slice(0,15);
    const w = 400, h = Math.max(200, top.length*20 + 40), margin={top:10,right:20,bottom:30,left:100};
    const svg = d3.create('svg').attr('width', w).attr('height', h);
    const x = d3.scaleLinear().domain([0, d3.max(top, d=>d.value)||1]).range([margin.left, w-margin.right]);
    const y = d3.scaleBand().domain(top.map(d=>d.origin)).range([margin.top, h-margin.bottom]).padding(0.1);
    svg.append('g').selectAll('rect').data(top).join('rect')
        .attr('x', margin.left).attr('y', d=>y(d.origin)).attr('height', y.bandwidth())
        .attr('width', d=>x(d.value)-margin.left).attr('fill','#0ea5a1');
    svg.append('g').attr('transform',`translate(0,${h-margin.bottom})`).call(d3.axisBottom(x).ticks(5));
    svg.append('g').attr('transform',`translate(${margin.left},0)`).call(d3.axisLeft(y));
    container.appendChild(svg.node());
}

function drawPCP(data, k, axisOrder) {
    const container = document.getElementById('pcp');
    container.innerHTML = '';
    const rows = data.raw_data || [];
    if (!rows.length) { container.appendChild(spanEmpty('No data')); return; }

    const candidate = ['PRCP','SNOW','STAFFING_RATIO','ELEVATION','AVG_ARR_DELAY_NEW','AVG_DEP_DELAY_NEW'];
    const attrs = (axisOrder && axisOrder.length) ? axisOrder : candidate.filter(a=>a in rows[0]);
    if (!attrs.length) { container.appendChild(spanEmpty('No numeric attributes for PCP')); return; }

    // normalize each attr
    const scales = {};
    attrs.forEach(a=>{
        const vals = rows.map(r=>+r[a]||0);
        scales[a] = d3.scaleLinear().domain([d3.min(vals), d3.max(vals)]).range([200,10]);
    });

    const svg = d3.create('svg').attr('width', 700).attr('height', 220);
    const x = d3.scalePoint().domain(attrs).range([50,650]);

    // draw axes
    attrs.forEach(a=>{
        const gx = x(a);
        // axis line
        svg.append('line').attr('x1',gx).attr('x2',gx).attr('y1',10).attr('y2',200).attr('stroke','#ccc');
        // label
        svg.append('text').attr('x',gx).attr('y',10).attr('dy',-4).attr('text-anchor','middle').text(a).attr('font-size','11px');
    });

    // draw polylines
    svg.append('g').selectAll('path').data(rows).join('path')
        .attr('d', d => {
            return d3.line()(attrs.map(a=>[x(a), scales[a](+d[a]||0)]));
        })
        .attr('fill','none').attr('stroke','#2563eb').attr('stroke-opacity',0.15);

    container.appendChild(svg.node());
}

function spanEmpty(msg) { const s = document.createElement('div'); s.className='placeholder'; s.textContent = msg; return s; }

// remove old MDS/PCP placeholders functions (they are no longer used)
// ...existing helper functions kept: buildCorrelationOrder, findElbow

function buildCorrelationOrder(data) {
    return (data.numeric_attributes || []).slice();
}

function findElbow(values) {
    if (!values || values.length < 3) return 1;
    const diffs = [];
    for (let i = 1; i < values.length; i++) diffs.push(Math.abs(values[i] - values[i-1]));
    let maxIdx = 0;
    let maxVal = -Infinity;
    for (let i = 0; i < diffs.length-1; i++) {
        const sec = Math.abs(diffs[i+1] - diffs[i]);
        if (sec > maxVal) { maxVal = sec; maxIdx = i; }
    }
    return Math.max(1, maxIdx+1);
}