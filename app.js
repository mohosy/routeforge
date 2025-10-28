const stopsInput = document.getElementById("stops");
const vehiclesInput = document.getElementById("vehicles");
const passesInput = document.getElementById("passes");
const trafficInput = document.getElementById("traffic");
const regenerateBtn = document.getElementById("regenerate");
const optimizeBtn = document.getElementById("optimize");
const metricsEl = document.getElementById("metrics");

const mapCanvas = document.getElementById("map");
const mapCtx = mapCanvas.getContext("2d");
const historyCanvas = document.getElementById("history");
const historyCtx = historyCanvas.getContext("2d");

const depot = { x: 0.5, y: 0.5 };
let points = [];
let routes = [];
let history = [];

function updateLabels() {
  document.getElementById("stopsValue").textContent = stopsInput.value;
  document.getElementById("vehiclesValue").textContent = vehiclesInput.value;
  document.getElementById("passesValue").textContent = passesInput.value;
  document.getElementById("trafficValue").textContent = Number(trafficInput.value).toFixed(2);
}

function resize(canvas, ctx) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * dpr);
  canvas.height = Math.floor(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function regeneratePoints() {
  const n = Number(stopsInput.value);
  points = Array.from({ length: n }, () => ({ x: Math.random(), y: Math.random() }));
  routes = [];
  history = [];
}

function dist(a, b) {
  const traffic = Number(trafficInput.value);
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const base = Math.hypot(dx, dy);
  const congestion = 1 + traffic * (0.4 + Math.sin((a.x + b.x) * 10) * 0.2 + Math.cos((a.y + b.y) * 12) * 0.2);
  return base * congestion;
}

function routeCost(route) {
  let cost = 0;
  let prev = depot;
  route.forEach((idx) => {
    const p = points[idx];
    cost += dist(prev, p);
    prev = p;
  });
  cost += dist(prev, depot);
  return cost;
}

function totalCost(solution) {
  return solution.reduce((sum, r) => sum + routeCost(r), 0);
}

function initialSolution() {
  const k = Number(vehiclesInput.value);
  const buckets = Array.from({ length: k }, () => []);

  const sorted = points
    .map((p, i) => ({ i, angle: Math.atan2(p.y - depot.y, p.x - depot.x) }))
    .sort((a, b) => a.angle - b.angle);

  sorted.forEach((item, idx) => {
    buckets[idx % k].push(item.i);
  });

  return buckets;
}

function twoOpt(route) {
  let best = route.slice();
  let improved = true;

  while (improved) {
    improved = false;
    for (let i = 0; i < best.length - 2; i += 1) {
      for (let j = i + 1; j < best.length - 1; j += 1) {
        const candidate = best.slice();
        const reversed = candidate.slice(i, j + 1).reverse();
        candidate.splice(i, reversed.length, ...reversed);

        if (routeCost(candidate) < routeCost(best)) {
          best = candidate;
          improved = true;
        }
      }
    }
  }

  return best;
}

function optimize() {
  routes = initialSolution();
  history = [];

  const passes = Number(passesInput.value);
  let bestCost = totalCost(routes);

  for (let iter = 0; iter < passes; iter += 1) {
    routes = routes.map((r) => twoOpt(r));

    if (Math.random() < 0.45 && routes.length > 1) {
      const a = Math.floor(Math.random() * routes.length);
      const b = Math.floor(Math.random() * routes.length);
      if (a !== b && routes[a].length && routes[b].length) {
        const ia = Math.floor(Math.random() * routes[a].length);
        const ib = Math.floor(Math.random() * routes[b].length);
        const t = routes[a][ia];
        routes[a][ia] = routes[b][ib];
        routes[b][ib] = t;
      }
    }

    const c = totalCost(routes);
    if (c < bestCost) bestCost = c;
    history.push({ iter, cost: c, best: bestCost });
  }

  drawAll();
}

function drawMap() {
  resize(mapCanvas, mapCtx);
  const w = mapCanvas.clientWidth;
  const h = mapCanvas.clientHeight;

  mapCtx.fillStyle = "#08111b";
  mapCtx.fillRect(0, 0, w, h);

  mapCtx.strokeStyle = "#173149";
  for (let x = 0; x <= w; x += 44) {
    mapCtx.beginPath();
    mapCtx.moveTo(x, 0);
    mapCtx.lineTo(x, h);
    mapCtx.stroke();
  }
  for (let y = 0; y <= h; y += 44) {
    mapCtx.beginPath();
    mapCtx.moveTo(0, y);
    mapCtx.lineTo(w, y);
    mapCtx.stroke();
  }

  const colors = ["#84f0c6", "#7fc8ff", "#ffd37a", "#fca5a5", "#c4b5fd", "#93c5fd", "#f9a8d4", "#86efac"];

  routes.forEach((route, i) => {
    const color = colors[i % colors.length];
    mapCtx.strokeStyle = color;
    mapCtx.lineWidth = 2;
    mapCtx.beginPath();

    const dx = depot.x * w;
    const dy = depot.y * h;
    mapCtx.moveTo(dx, dy);

    route.forEach((idx) => {
      const p = points[idx];
      mapCtx.lineTo(p.x * w, p.y * h);
    });

    mapCtx.lineTo(dx, dy);
    mapCtx.stroke();
  });

  points.forEach((p) => {
    mapCtx.fillStyle = "#d6e5f8";
    mapCtx.beginPath();
    mapCtx.arc(p.x * w, p.y * h, 3, 0, Math.PI * 2);
    mapCtx.fill();
  });

  mapCtx.fillStyle = "#ff8b7b";
  mapCtx.beginPath();
  mapCtx.arc(depot.x * w, depot.y * h, 6, 0, Math.PI * 2);
  mapCtx.fill();
}

function drawHistory() {
  resize(historyCanvas, historyCtx);
  const w = historyCanvas.clientWidth;
  const h = historyCanvas.clientHeight;
  const pad = { t: 18, r: 16, b: 24, l: 44 };

  historyCtx.fillStyle = "#09121b";
  historyCtx.fillRect(0, 0, w, h);

  if (!history.length) return;

  const max = Math.max(...history.map((x) => x.cost));
  const min = Math.min(...history.map((x) => x.best));
  const range = Math.max(1e-6, max - min);

  function x(i) {
    return pad.l + (i / Math.max(1, history.length - 1)) * (w - pad.l - pad.r);
  }

  function y(v) {
    return h - pad.b - ((v - min) / range) * (h - pad.t - pad.b);
  }

  historyCtx.strokeStyle = "#203851";
  for (let i = 0; i <= 4; i += 1) {
    const yy = pad.t + (i / 4) * (h - pad.t - pad.b);
    historyCtx.beginPath();
    historyCtx.moveTo(pad.l, yy);
    historyCtx.lineTo(w - pad.r, yy);
    historyCtx.stroke();
  }

  historyCtx.beginPath();
  history.forEach((v, i) => {
    if (i === 0) historyCtx.moveTo(x(i), y(v.cost));
    else historyCtx.lineTo(x(i), y(v.cost));
  });
  historyCtx.strokeStyle = "#7fc8ff";
  historyCtx.lineWidth = 1.7;
  historyCtx.stroke();

  historyCtx.beginPath();
  history.forEach((v, i) => {
    if (i === 0) historyCtx.moveTo(x(i), y(v.best));
    else historyCtx.lineTo(x(i), y(v.best));
  });
  historyCtx.strokeStyle = "#84f0c6";
  historyCtx.lineWidth = 2;
  historyCtx.stroke();

  historyCtx.fillStyle = "#d6e5f8";
  historyCtx.font = "11px Outfit, sans-serif";
  historyCtx.fillText("Iteration cost (blue) / best cost (green)", 8, 14);
}

function updateMetrics() {
  if (!routes.length) {
    metricsEl.innerHTML = "<strong>Status:</strong> generate and optimize routes";
    return;
  }

  const total = totalCost(routes);
  const avgRoute = total / routes.length;
  const maxStops = Math.max(...routes.map((r) => r.length));
  const minStops = Math.min(...routes.map((r) => r.length));

  metricsEl.innerHTML = [
    `<strong>Total Route Cost:</strong> ${total.toFixed(3)}`,
    `<strong>Avg Vehicle Cost:</strong> ${avgRoute.toFixed(3)}`,
    `<strong>Vehicles:</strong> ${routes.length}`,
    `<strong>Stops Balance:</strong> min ${minStops}, max ${maxStops}`,
    `<strong>Optimization Passes:</strong> ${history.length}`
  ].join("<br>");
}

function drawAll() {
  drawMap();
  drawHistory();
  updateMetrics();
}

regenerateBtn.addEventListener("click", () => {
  regeneratePoints();
  drawAll();
});

optimizeBtn.addEventListener("click", optimize);
stopsInput.addEventListener("input", updateLabels);
vehiclesInput.addEventListener("input", updateLabels);
passesInput.addEventListener("input", updateLabels);
trafficInput.addEventListener("input", updateLabels);
window.addEventListener("resize", drawAll);

updateLabels();
regeneratePoints();
optimize();
