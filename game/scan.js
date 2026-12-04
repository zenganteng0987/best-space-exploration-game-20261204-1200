// scan.js — scanning, harvesting, refuelling, and the discovery log.
// One job: everything the player finds out there, and what it is worth.
'use strict';

const SCAN = {
  range: 240,
  duration: 1.4,
  fuelCost: 5,
  harvestRange: 150,
  harvestRate: 14,
  surveyValue: 150,
  rareBonus: 400,
  refuelRange: 230,
  refuelRate: 45,
};

/** Fresh scan state: nothing scanned, log empty, market at base prices. */
function createScan() {
  return {
    active: null,
    progress: 0,
    result: null,
    resultUntil: 0,
    log: [],
    discoveries: 0,
    cargo: 0,
    docked: false,
    prices: {},
  };
}

/** Price record for one site: multiplier plus which threshold logs already fired. */
function priceOf(scan, site) {
  let entry = scan.prices[site.id];
  if (!entry) entry = scan.prices[site.id] = { mult: 1, drop: 0, rise: 0 };
  return entry;
}

/** Current market value of one unit of a site's resource, in credits. */
function effValue(scan, site) {
  return site.value * priceOf(scan, site).mult;
}

/** Price change of a site's resource vs its base value, in percent. */
function priceChangePct(scan, site) {
  return Math.round((priceOf(scan, site).mult - 1) * 100);
}

/** Format a market value without a trailing '.0'. */
function fmtValue(v) {
  return v.toFixed(1).replace(/\.0$/, '');
}

/** Add one line to the discovery log, newest last, capped at six. */
function addLog(scan, elapsed, text) {
  const mm = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(elapsed % 60)).padStart(2, '0');
  scan.log.push({ at: `T+${mm}:${ss}`, text });
  if (scan.log.length > 6) scan.log.shift();
}

/** Try to start a scan of the nearest scannable site (the station is for fuel, not scans). */
function tryScan(scan, ship, world, state) {
  if (scan.active) return 'busy';
  let site = null;
  let bestD = SCAN.range;
  for (const candidate of world.sites) {
    if (candidate.kind === 'station') continue;
    const d = Math.hypot(candidate.x - ship.x, candidate.y - ship.y);
    if (d < bestD) {
      bestD = d;
      site = candidate;
    }
  }
  if (!site) return 'none';
  if (ship.fuel < SCAN.fuelCost) return 'fuel';
  ship.fuel -= SCAN.fuelCost;
  scan.active = site;
  scan.progress = 0;
  return 'ok';
}

/** Finish a scan: mark the site, pay survey credits, log the discovery. */
function finishScan(scan, state, audio) {
  const site = scan.active;
  scan.active = null;
  scan.progress = 0;
  const firstTime = !site.scanned;
  site.scanned = true;
  const survey = SCAN.surveyValue + (site.rare ? SCAN.rareBonus : 0);
  if (firstTime) {
    scan.discoveries += 1;
    state.credits += survey;
    addLog(scan, state.elapsed, `Scanned ${site.name} — ${site.resource} found (+${survey} cr)`);
    if (site.rare) {
      state.banner = `ANOMALY FOUND — ${site.name}`;
      state.bannerUntil = performance.now() + 5000;
      if (audio) audio.discovery();
    } else if (audio) {
      audio.scanDone();
    }
  } else {
    addLog(scan, state.elapsed, `Re-scanned ${site.name} — data already logged`);
    if (audio) audio.scanDone();
  }
  const mult = priceOf(scan, site).mult;
  const lines = [
    `${site.resource} — ${Math.max(0, Math.floor(site.resourceLeft))}u in reach`,
    `Value ${fmtValue(effValue(scan, site))} cr/u · survey paid ${survey} cr`,
    site.flavor,
  ];
  if (mult <= 0.95) lines.push(`${site.resource} market ${Math.round((mult - 1) * 100)}% — heavy harvest cooled prices`);
  else if (mult >= 1.05) lines.push(`${site.resource} demand rising +${Math.round((mult - 1) * 100)}%`);
  scan.result = {
    site,
    survey,
    firstTime,
    lines,
  };
  scan.resultUntil = performance.now() + 7000;
}

/** Step scanning, harvesting and refuelling one frame. */
function updateScan(scan, ship, world, state, dt, audio) {
  if (scan.active) {
    scan.progress += dt / SCAN.duration;
    if (scan.progress >= 1) finishScan(scan, state, audio);
  }
  // Harvest: hold close to a scanned site and the beam pulls ore in.
  const near = nearestSite(world, ship.x, ship.y, SCAN.harvestRange);
  if (near && near.scanned && near.amount > 0 && near.resourceLeft > 0) {
    const take = Math.min(near.resourceLeft, SCAN.harvestRate * dt);
    near.resourceLeft -= take;
    const earned = Math.floor(take * effValue(scan, near));
    state.credits += earned;
    scan.cargo += take;
    // Dynamic market: harvesting floods the market for this resource, so its
    // price falls; buyers turn to the other resources, so their prices rise.
    // The optimal route can no longer be computed once and repeated.
    const entry = priceOf(scan, near);
    entry.mult = Math.max(0.5, entry.mult - take * 0.0015);
    const drops = [0.9, 0.75, 0.6];
    while (entry.drop < drops.length && entry.mult <= drops[entry.drop]) {
      entry.drop += 1;
      addLog(scan, state.elapsed, `${near.resource} price falling ${Math.round((entry.mult - 1) * 100)}% — market saturated`);
    }
    for (const other of world.sites) {
      if (other === near || other.amount <= 0) continue;
      const otherEntry = priceOf(scan, other);
      otherEntry.mult = Math.min(1.5, otherEntry.mult + take * 0.0008);
      const rises = [1.1, 1.25, 1.4];
      while (otherEntry.rise < rises.length && otherEntry.mult >= rises[otherEntry.rise]) {
        otherEntry.rise += 1;
        addLog(scan, state.elapsed, `${other.resource} demand rising +${Math.round((otherEntry.mult - 1) * 100)}%`);
      }
    }
    if (near.resourceLeft <= 0) {
      addLog(scan, state.elapsed, `${near.name} depleted — ${near.resource} exhausted`);
    }
  }
  // Refuel: drift into the station's dock ring and the tanks fill.
  const station = world.sites.find((s) => s.kind === 'station');
  const dStation = Math.hypot(ship.x - station.x, ship.y - station.y);
  if (dStation < SCAN.refuelRange) {
    if (ship.fuel < 100) {
      ship.fuel = Math.min(100, ship.fuel + SCAN.refuelRate * dt);
      if (!scan.docked) {
        scan.docked = true;
        addLog(scan, state.elapsed, 'Docked at HELIOS GATE — tanks refilling');
        if (audio) audio.dock();
      }
    }
  } else {
    scan.docked = false;
  }
}
