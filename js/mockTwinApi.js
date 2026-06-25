/**
 * Mock “backend” for the Smart Seminar Hall Digital Twin dashboard.
 * Returns realistic JSON snapshots (no server required).
 */
;(function (global) {
  const MAX_OCCUPANCY = 120

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n))
  }

  function round(n, decimals) {
    const p = 10 ** decimals
    return Math.round(n * p) / p
  }

  function toOnOff(on) {
    return on ? "ON" : "OFF"
  }

  /**
   * @param {object} prev - previous snapshot
   * @param {{ acManual: boolean|null, lightsManual: boolean|null }} controls
   */
  function getTwinSnapshot(prev, controls) {
    const acManual = controls && controls.acManual
    const lightsManual = controls && controls.lightsManual

    const occupancyDrift = (Math.random() - 0.45) * 6
    const occupancyNext = clamp(prev.occupancy + occupancyDrift, 0, MAX_OCCUPANCY)

    const tempInfluence = (occupancyNext / MAX_OCCUPANCY) * 0.35
    const acOnAuto = prev.temperature > 29.2 ? true : Math.random() > 0.85
    const lightsAuto = occupancyNext > 12 ? true : Math.random() > 0.65

    const acOn = acManual === null || acManual === undefined ? acOnAuto : acManual
    const lightsOn =
      lightsManual === null || lightsManual === undefined ? lightsAuto : lightsManual

    const temperatureNext =
      prev.temperature +
      tempInfluence +
      (acOn ? -0.45 : 0.18) +
      (Math.random() - 0.5) * 0.45

    const lightsPowerAdd = lightsOn ? 130 : 25
    const acPowerAdd = acOn ? 210 : 65

    const powerNext =
      360 +
      acPowerAdd +
      lightsPowerAdd +
      (occupancyNext / MAX_OCCUPANCY) * 140 +
      (Math.random() - 0.5) * 60

    return {
      temperature: round(clamp(temperatureNext, 16, 38), 1),
      power: Math.round(clamp(powerNext, 180, 900)),
      occupancy: Math.round(occupancyNext),
      ac_status: toOnOff(acOn),
      lights_status: toOnOff(lightsOn),
      updatedAt: Date.now(),
    }
  }

  function getDailyEnergyUsage(days) {
    const d = days || 7
    const labels = []
    const now = new Date()
    for (let i = d - 1; i >= 0; i--) {
      const dt = new Date(now)
      dt.setDate(now.getDate() - i)
      labels.push(dt.toLocaleDateString(undefined, { weekday: "short" }))
    }
    const base = 4200
    const values = labels.map(function (_, idx) {
      const weekdayFactor = (idx % 7 === 0 ? 1.15 : 1) * (1 + (Math.random() - 0.5) * 0.22)
      return Math.round(base * weekdayFactor)
    })
    return labels.map(function (day, i) {
      return { day: day, value: values[i] }
    })
  }

  global.MockTwinApi = {
    MAX_OCCUPANCY: MAX_OCCUPANCY,
    getTwinSnapshot: getTwinSnapshot,
    getDailyEnergyUsage: getDailyEnergyUsage,
  }
})(typeof window !== "undefined" ? window : global)
