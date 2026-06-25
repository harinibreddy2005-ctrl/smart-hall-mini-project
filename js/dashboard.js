/**
 * Smart Seminar Hall Digital Twin — dashboard controller
 * (charts, mock simulation, alerts, digital twin UI)
 */
/* global Chart, MockTwinApi */

var OPEN_METEO_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=13.0827&longitude=80.2707&current=temperature_2m,relative_humidity_2m"

var MAX_POINTS = 45
var MIN_REFRESH_MS = 2000
var MAX_REFRESH_MS = 5000

// ——— Auth ———
if (localStorage.getItem("smartHallAuth") !== "true") {
  window.location.href = "login.html"
}

// ——— State ———
var twinState = {
  temperature: 26,
  power: 450,
  occupancy: 35,
  ac_status: "ON",
  lights_status: "ON",
  updatedAt: Date.now(),
}

var acManual = null
var lightsManual = null
var powerHistory = []
var temperatureHistory = []
var dailyEnergyUsage = []
var labelsB = []
var occupancyOverride = null
var simulationTimer = null
var charts = { power: null, temp: null, bar: null }

function $(id) {
  return document.getElementById(id)
}

function randBetween(min, max) {
  return Math.floor(min + Math.random() * (max - min + 1))
}

function isON(s) {
  return s === "ON"
}

function predictNextLinear(values, stepsAhead, lookback) {
  stepsAhead = stepsAhead || 1
  lookback = lookback || 12
  if (!values || values.length < 2) return values && values.length ? values[values.length - 1] : 0
  var slice = values.slice(-lookback)
  var n = slice.length
  var xMean = (n - 1) / 2
  var yMean = slice.reduce(function (s, v) {
    return s + v
  }, 0) / n
  var num = 0
  var den = 0
  for (var i = 0; i < n; i++) {
    var dx = i - xMean
    num += dx * (slice[i] - yMean)
    den += dx * dx
  }
  var b = den === 0 ? 0 : num / den
  var a = yMean - b * xMean
  var nextX = n - 1 + stepsAhead
  return a + b * nextX
}

function avg(arr) {
  if (!arr || !arr.length) return 0
  return arr.reduce(function (s, v) {
    return s + v
  }, 0) / arr.length
}

function initHistories() {
  var now = Date.now()
  var pb = 450
  var tb = 26
  for (var i = 0; i < 18; i++) {
    powerHistory.push({ t: now - (18 - i) * 1000, v: pb + (i - 9) * 5 + (Math.random() - 0.5) * 20 })
    temperatureHistory.push({ t: now - (18 - i) * 1000, v: tb + (i - 9) * 0.1 + (Math.random() - 0.5) * 0.5 })
  }
  dailyEnergyUsage = MockTwinApi.getDailyEnergyUsage(7)
}

function getDisplayOccupancy(twin) {
  if (occupancyOverride !== null && occupancyOverride !== undefined) {
    return Math.max(0, Math.min(MockTwinApi.MAX_OCCUPANCY, occupancyOverride))
  }
  return twin.occupancy
}

function computeAlerts(twin, displayOcc) {
  var list = []
  if (twin.power >= 650) list.push("High Power Consumption")
  if (twin.temperature >= 31) list.push("Temperature too high")
  if (!isON(twin.ac_status) && twin.temperature >= 29.5) {
    list.push("AC is OFF while temperature is high")
  }
  if (!isON(twin.lights_status) && displayOcc >= 30) {
    list.push("Lights are OFF for a crowded hall")
  }
  return list
}

function computePredictions(powerHist, tempHist, twin) {
  var pVals = powerHist.map(function (p) {
    return p.v
  })
  var predictedPower = Math.round(predictNextLinear(pVals, 2))
  var avgTempLast10 = avg(
    tempHist.slice(-10).map(function (p) {
      return p.v
    })
  )
  var predictedHigh = predictedPower >= 650
  var tempRisk = avgTempLast10 >= 28.8
  var acRunning = isON(twin.ac_status)
  var maintenance = "AC performance looks normal"
  if (acRunning && tempRisk && predictedHigh) maintenance = "AC may need servicing"
  else if (acRunning && tempRisk && !predictedHigh) maintenance = "Monitor AC performance"

  var score =
    (acRunning ? 0.35 : 0.05) + (tempRisk ? 0.4 : 0.15) + (predictedHigh ? 0.35 : 0.15)
  var riskPct = Math.round(Math.max(0, Math.min(1, score)) * 100)
  return { predictedPower: predictedPower, maintenance: maintenance, riskPct: riskPct }
}

function chartOptionsLine() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: "#cbd5e1" } },
    },
    scales: {
      x: { ticks: { color: "#94a3b8", maxTicksLimit: 8 }, grid: { color: "rgba(51,65,85,0.25)" } },
      y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(51,65,85,0.25)" } },
    },
  }
}

function chartOptionsBar() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(51,65,85,0.15)" } },
      y: { ticks: { color: "#94a3b8" }, grid: { color: "rgba(51,65,85,0.25)" } },
    },
  }
}

function initCharts(alertMode) {
  var powerCtx = $("chartPower")
  var tempCtx = $("chartTemp")
  var barCtx = $("chartBar")
  if (!powerCtx || !tempCtx || !barCtx || typeof Chart === "undefined") return

  var pColor = alertMode ? "rgba(248, 113, 113, 0.95)" : "rgba(129, 140, 248, 0.95)"
  var pFill = alertMode ? "rgba(248, 113, 113, 0.15)" : "rgba(129, 140, 248, 0.15)"
  var tColor = alertMode ? "rgba(248, 113, 113, 0.95)" : "rgba(34, 211, 238, 0.95)"
  var tFill = alertMode ? "rgba(248, 113, 113, 0.15)" : "rgba(34, 211, 238, 0.15)"

  var labelsP = powerHistory.map(function (p) {
    return new Date(p.t).toLocaleTimeString(undefined, { minute: "2-digit", second: "2-digit" })
  })
  var valsP = powerHistory.map(function (p) {
    return p.v
  })
  var labelsT = temperatureHistory.map(function (p) {
    return new Date(p.t).toLocaleTimeString(undefined, { minute: "2-digit", second: "2-digit" })
  })
  var valsT = temperatureHistory.map(function (p) {
    return p.v
  })

  labelsB = dailyEnergyUsage.map(function (d) {
    return d.day
  })
  var valsB = dailyEnergyUsage.map(function (d) {
    return d.value
  })
  var palette = [
    "rgba(56, 189, 248, 0.85)",
    "rgba(99, 102, 241, 0.85)",
    "rgba(52, 211, 153, 0.85)",
    "rgba(251, 191, 36, 0.85)",
    "rgba(244, 114, 182, 0.85)",
    "rgba(168, 85, 247, 0.85)",
    "rgba(34, 197, 94, 0.85)",
  ]
  var barColors = valsB.map(function (_, i) {
    return palette[i % palette.length]
  })

  charts.power = new Chart(powerCtx, {
    type: "line",
    data: {
      labels: labelsP,
      datasets: [
        {
          label: "Power (W)",
          data: valsP,
          borderColor: pColor,
          backgroundColor: pFill,
          fill: true,
          tension: 0.35,
          pointRadius: 2,
        },
      ],
    },
    options: chartOptionsLine(),
  })

  charts.temp = new Chart(tempCtx, {
    type: "line",
    data: {
      labels: labelsT,
      datasets: [
        {
          label: "Temperature (°C)",
          data: valsT,
          borderColor: tColor,
          backgroundColor: tFill,
          fill: true,
          tension: 0.35,
          pointRadius: 2,
        },
      ],
    },
    options: chartOptionsLine(),
  })

  charts.bar = new Chart(barCtx, {
    type: "bar",
    data: {
      labels: labelsB,
      datasets: [
        {
          label: "Energy (kWh)",
          data: valsB,
          backgroundColor: barColors,
          borderColor: barColors,
          borderWidth: 1,
        },
      ],
    },
    options: chartOptionsBar(),
  })
}

function updateCharts(alertMode) {
  if (!charts.power || !charts.temp || !charts.bar) return

  var pColor = alertMode ? "rgba(248, 113, 113, 0.95)" : "rgba(129, 140, 248, 0.95)"
  var pFill = alertMode ? "rgba(248, 113, 113, 0.15)" : "rgba(129, 140, 248, 0.15)"
  var tColor = alertMode ? "rgba(248, 113, 113, 0.95)" : "rgba(34, 211, 238, 0.95)"
  var tFill = alertMode ? "rgba(248, 113, 113, 0.15)" : "rgba(34, 211, 238, 0.15)"

  var labelsP = powerHistory.map(function (p) {
    return new Date(p.t).toLocaleTimeString(undefined, { minute: "2-digit", second: "2-digit" })
  })
  var valsP = powerHistory.map(function (p) {
    return p.v
  })
  charts.power.data.labels = labelsP
  charts.power.data.datasets[0].data = valsP
  charts.power.data.datasets[0].borderColor = pColor
  charts.power.data.datasets[0].backgroundColor = pFill
  charts.power.update("none")

  var labelsT = temperatureHistory.map(function (p) {
    return new Date(p.t).toLocaleTimeString(undefined, { minute: "2-digit", second: "2-digit" })
  })
  var valsT = temperatureHistory.map(function (p) {
    return p.v
  })
  charts.temp.data.labels = labelsT
  charts.temp.data.datasets[0].data = valsT
  charts.temp.data.datasets[0].borderColor = tColor
  charts.temp.data.datasets[0].backgroundColor = tFill
  charts.temp.update("none")

  labelsB = dailyEnergyUsage.map(function (d) {
    return d.day
  })
  var valsB = dailyEnergyUsage.map(function (d) {
    return d.value
  })
  var palette = [
    "rgba(56, 189, 248, 0.85)",
    "rgba(99, 102, 241, 0.85)",
    "rgba(52, 211, 153, 0.85)",
    "rgba(251, 191, 36, 0.85)",
    "rgba(244, 114, 182, 0.85)",
    "rgba(168, 85, 247, 0.85)",
    "rgba(34, 197, 94, 0.85)",
  ]
  var barColors = valsB.map(function (_, i) {
    return palette[i % palette.length]
  })
  charts.bar.data.labels = labelsB
  charts.bar.data.datasets[0].data = valsB
  charts.bar.data.datasets[0].backgroundColor = barColors
  charts.bar.data.datasets[0].borderColor = barColors
  charts.bar.update("none")
}

function renderMonitoringCards(twin, alertMode) {
  $("cardTemp").textContent = twin.temperature + " °C"
  $("cardPower").textContent = twin.power + " W"
  $("cardOcc").textContent = getDisplayOccupancy(twin) + " / " + MockTwinApi.MAX_OCCUPANCY
  $("cardAc").textContent = twin.ac_status
  $("cardLights").textContent = twin.lights_status

  $("cardTemp").className = "monitor-card__value" + (twin.temperature >= 31 ? " text-alert" : "")
  $("cardPower").className = "monitor-card__value" + (twin.power >= 650 ? " text-alert" : "")
  $("cardOcc").className = "monitor-card__value"
  $("cardAc").className = "monitor-card__value" + (alertMode && isON(twin.ac_status) ? " text-alert" : "")
  $("cardLights").className = "monitor-card__value" + (alertMode && isON(twin.lights_status) ? " text-alert" : "")
}

function renderAlerts(alerts) {
  var box = $("alertsList")
  if (!box) return
  box.innerHTML = ""
  if (!alerts.length) {
    var empty = document.createElement("div")
    empty.className = "alert-item alert-item--ok"
    empty.textContent = "No warnings right now."
    box.appendChild(empty)
    return
  }
  alerts.forEach(function (msg) {
    var el = document.createElement("div")
    el.className = "alert-item alert-item--warn"
    el.textContent = msg
    box.appendChild(el)
  })
}

function renderPredictions(pred) {
  $("predictedPower").textContent = pred.predictedPower + " W"
  $("maintenanceText").textContent = pred.maintenance
  var bar = $("riskBarFill")
  if (bar) {
    bar.style.width = pred.riskPct + "%"
    bar.className = "risk-bar__fill" + (pred.riskPct >= 60 ? " risk-bar__fill--high" : "")
  }
  $("riskPct").textContent = pred.riskPct + "%"
}

function renderStatus(twin, displayOcc) {
  var active =
    displayOcc > 5 || isON(twin.ac_status) || isON(twin.lights_status)
  $("statusDot").className = "status-pill__dot " + (active ? "is-active" : "is-idle")
  $("statusLabel").textContent = active ? "Active" : "Idle"
  $("lastUpdated").textContent = "Last updated: " + new Date(twin.updatedAt).toLocaleTimeString()
}

function updateDigitalTwin(twin, alertMode, displayOcc) {
  var stage = document.querySelector("#twinRoot .twin-stage")
  if (!stage) return
  stage.className = "twin-stage" + (alertMode ? " twin-stage--alert" : "")

  $("twinAc").className = "twin-ac" + (isON(twin.ac_status) ? (alertMode ? " is-alert" : " is-on") : " is-off")
  $("twinAcLabel").textContent = twin.ac_status

  var lightsOn = isON(twin.lights_status)
  var bulbs = document.querySelectorAll(".twin-light")
  bulbs.forEach(function (b) {
    b.className =
      "twin-light" +
      (lightsOn ? (alertMode ? " is-alert" : " is-on") : " is-off")
  })

  var maxSeats = 60
  var occVisual = Math.max(0, Math.min(maxSeats, Math.round((displayOcc / MockTwinApi.MAX_OCCUPANCY) * maxSeats)))
  $("twinOccLabel").textContent = displayOcc + " / " + MockTwinApi.MAX_OCCUPANCY + " people · seating view (60)"
  var seats = document.querySelectorAll(".twin-seat")
  seats.forEach(function (seat, idx) {
    seat.className =
      "twin-seat" +
      (idx < occVisual ? (alertMode ? " is-occupied-alert" : " is-occupied") : "")
  })
}

function renderComfortFromWeather(temp, humidity) {
  var scoreEl = $("comfortScore")
  var labelEl = $("comfortLabel")
  var dotEl = $("comfortDot")
  if (!scoreEl || !labelEl || !dotEl) return

  var score = 0
  if (temp < 26) score += 80
  if (humidity < 60) score += 20

  var label = "Poor"
  var cls = "poor"
  if (score >= 80) {
    label = "Good"
    cls = "good"
  } else if (score >= 50) {
    label = "Moderate"
    cls = "moderate"
  }
  scoreEl.textContent = score + " / 100"
  labelEl.textContent = label
  labelEl.className = "comfort-label " + cls
  dotEl.className = "comfort-dot " + cls
}

function tick() {
  twinState = MockTwinApi.getTwinSnapshot(twinState, {
    acManual: acManual,
    lightsManual: lightsManual,
  })

  var t = twinState.updatedAt
  powerHistory.push({ t: t, v: twinState.power })
  powerHistory = powerHistory.slice(-MAX_POINTS)
  temperatureHistory.push({ t: t, v: twinState.temperature })
  temperatureHistory = temperatureHistory.slice(-MAX_POINTS)

  if (Math.random() > 0.7) {
    dailyEnergyUsage = dailyEnergyUsage.map(function (d) {
      return {
        day: d.day,
        value: Math.max(1200, Math.round(d.value * (1 + (Math.random() - 0.5) * 0.05))),
      }
    })
  }

  var displayOcc = getDisplayOccupancy(twinState)
  var alerts = computeAlerts(twinState, displayOcc)
  var alertMode = alerts.length > 0
  var pred = computePredictions(powerHistory, temperatureHistory, twinState)

  renderStatus(twinState, displayOcc)
  renderMonitoringCards(twinState, alertMode)
  renderAlerts(alerts)
  renderPredictions(pred)
  updateDigitalTwin(twinState, alertMode, displayOcc)
  updateCharts(alertMode)

  if (simulationTimer) clearTimeout(simulationTimer)
  simulationTimer = setTimeout(tick, randBetween(MIN_REFRESH_MS, MAX_REFRESH_MS))
}

function fetchWeather() {
  var loading = $("weatherLoading")
  var err = $("weatherError")
  var tempEl = $("outdoorTemp")
  var humEl = $("outdoorHumidity")
  if (!tempEl || !humEl) return

  if (loading) loading.classList.remove("hidden")
  if (err) err.classList.add("hidden")

  fetch(OPEN_METEO_URL)
    .then(function (r) {
      if (!r.ok) throw new Error(String(r.status))
      return r.json()
    })
    .then(function (data) {
      var c = data && data.current
      if (!c) throw new Error("no current")
      var temperature = Number(c.temperature_2m)
      var humidity = Number(c.relative_humidity_2m)
      tempEl.textContent = temperature.toFixed(1) + " °C"
      humEl.textContent = humidity.toFixed(0) + " %"
      renderComfortFromWeather(temperature, humidity)
    })
    .catch(function () {
      if (err) err.classList.remove("hidden")
      tempEl.textContent = "—"
      humEl.textContent = "—"
      renderComfortFromWeather(27.2, 63)
    })
    .finally(function () {
      if (loading) loading.classList.add("hidden")
    })
}

function setupControls() {
  var acOn = $("btnAcOn")
  var acOff = $("btnAcOff")
  var acAuto = $("btnAcAuto")
  var lightsOn = $("btnLightsOn")
  var lightsOff = $("btnLightsOff")
  var lightsAuto = $("btnLightsAuto")

  if (acOn)
    acOn.addEventListener("click", function () {
      acManual = true
    })
  if (acOff)
    acOff.addEventListener("click", function () {
      acManual = false
    })
  if (acAuto)
    acAuto.addEventListener("click", function () {
      acManual = null
    })
  if (lightsOn)
    lightsOn.addEventListener("click", function () {
      lightsManual = true
    })
  if (lightsOff)
    lightsOff.addEventListener("click", function () {
      lightsManual = false
    })
  if (lightsAuto)
    lightsAuto.addEventListener("click", function () {
      lightsManual = null
    })
}

function setupOccupancySlider() {
  var slider = $("simOccupancy")
  if (!slider) return

  var stored = Number(localStorage.getItem("simulatedOccupancy"))
  if (Number.isFinite(stored) && stored >= 0) {
    occupancyOverride = stored
    slider.value = String(stored)
  }

  slider.addEventListener("input", function () {
    occupancyOverride = Number(slider.value)
    localStorage.setItem("simulatedOccupancy", String(occupancyOverride))
  })
}

function setupLogout() {
  var btn = $("logoutBtn")
  if (btn)
    btn.addEventListener("click", function () {
      localStorage.removeItem("smartHallAuth")
      window.location.href = "login.html"
    })
}

function buildTwinSeats() {
  var grid = $("twinSeats")
  if (!grid || grid.children.length) return
  for (var i = 0; i < 60; i++) {
    var d = document.createElement("div")
    d.className = "twin-seat"
    grid.appendChild(d)
  }
}

function boot() {
  buildTwinSeats()
  initHistories()
  var initialAlerts = computeAlerts(twinState, getDisplayOccupancy(twinState))
  initCharts(initialAlerts.length > 0)

  setupLogout()
  setupControls()
  setupOccupancySlider()
  fetchWeather()
  setInterval(fetchWeather, 60000)

  tick()
}

document.addEventListener("DOMContentLoaded", boot)
