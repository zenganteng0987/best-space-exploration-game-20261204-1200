// main.js — bootstrap and game loop for STARLIGHT PROSPECT.
// One job: own the frame — input, camera, the clock, and drawing order.
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VIEW = { w: 1280, h: 960 };
const MISSION_SECONDS = 300;

const world = createWorld();
const audio = createAudio();
let ship = createShip(1800, 1330);
let scan = createScan();
let state;
let cam = { x: ship.x, y: ship.y, zoom: 1, locked: false };
let navTarget = null;
let keys = {};
let lastTime = performance.now();

/** Fresh mission state. */
function newState() {
  return {
    credits: 0,
    elapsed: 0,
    timeLeft: MISSION_SECONDS,
    score: 0,
    banner: null,
    bannerUntil: 0,
    gameOver: false,
  };
}
state = newState();

/** Restart the mission from the home station. */
function restart() {
  ship = createShip(1800, 1330);
  scan = createScan();
  state = newState();
  cam = { x: ship.x, y: ship.y, zoom: 1, locked: false };
  navTarget = null;
}

/** Keyboard: thrust keys, E to scan, R to restart after the mission ends. */
window.addEventListener('keydown', (event) => {
  audio.ensure();
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  keys[k] = true;
  if (k === 'e' && !state.gameOver) {
    const outcome = tryScan(scan, ship, world, state);
    if (outcome === 'none') addLog(scan, state.elapsed, 'No site in scan range — fly closer.');
    if (outcome === 'fuel') addLog(scan, state.elapsed, 'Not enough fuel to run the scanner.');
    if (outcome === 'ok') audio.tone(440, 0.08, 'square', 0.3);
  }
  if (k === 'r' && state.gameOver) restart();
});
window.addEventListener('keyup', (event) => {
  keys[event.key.toLowerCase()] = false;
});

/** Mouse: click a site to set a course line to it. */
canvas.addEventListener('click', (event) => {
  audio.ensure();
  const rect = canvas.getBoundingClientRect();
  const sx = ((event.clientX - rect.left) / rect.width) * VIEW.w;
  const sy = ((event.clientY - rect.top) / rect.height) * VIEW.h;
  const wx = cam.x + (sx - VIEW.w / 2) / cam.zoom;
  const wy = cam.y + (sy - VIEW.h / 2) / cam.zoom;
  navTarget = nearestSite(world, wx, wy, 90 / cam.zoom);
});

/** Current thrust input from the keys. */
function readInput() {
  return {
    up: keys['w'] || keys['arrowup'] || false,
    down: keys['s'] || keys['arrowdown'] || false,
    left: keys['a'] || keys['arrowleft'] || false,
    right: keys['d'] || keys['arrowright'] || false,
  };
}

/** One frame: advance the mission, then draw everything. */
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  if (!state.gameOver) {
    state.elapsed += dt;
    state.timeLeft -= dt;
    updateShip(ship, readInput(), dt);
    updateScan(scan, ship, world, state, dt, audio);
    if (ship.thrusting) audio.thrustStart();
    else audio.thrustStop();
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.score = state.credits + scan.discoveries * 50 + Math.floor(scan.cargo);
      state.gameOver = true;
      audio.thrustStop();
      audio.discovery();
    }
  }
  if (!cam.locked) {
    cam.x += (ship.x - cam.x) * Math.min(1, 4 * dt);
    cam.y += (ship.y - cam.y) * Math.min(1, 4 * dt);
  }
  draw(now);
  requestAnimationFrame(frame);
}

/** Draw the frame: space, route line, ship, then the HUD. */
function draw(now) {
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#070b1a');
  bg.addColorStop(0.6, '#05070f');
  bg.addColorStop(1, '#0a0616');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  ctx.translate(VIEW.w / 2, VIEW.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, world, cam, VIEW, now);
  if (navTarget) {
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.6)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(navTarget.x, navTarget.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(navTarget.x, navTarget.y, navTarget.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawShip(ctx, ship, now);
  ctx.restore();
  drawHud(ctx, state, ship, scan, world, cam, navTarget);
}

// ---- screenshot presets: ?shot=cover|scan|discovery|map --------------------
// The game itself renders each staged moment from its own code: the query only
// sets the starting position, the log, and the credits, like a saved game.
function applyShot(shot) {
  const at = (x, y) => {
    ship.x = x;
    ship.y = y;
    ship.vx = 0;
    ship.vy = 0;
    cam.x = x;
    cam.y = y;
  };
  const byId = (id) => world.sites.find((s) => s.id === id);
  const markScanned = (id) => {
    const site = byId(id);
    site.scanned = true;
    return site;
  };
  if (shot === 'scan') {
    at(1150, 1590);
    ship.angle = Math.PI / 2;
    ship.fuel = 74;
    state.credits = 1680;
    state.timeLeft = 208;
    state.elapsed = 92;
    const velmira = markScanned('velmira');
    velmira.resourceLeft = 196;
    const korvax = markScanned('korvax');
    korvax.resourceLeft = 150;
    scan.discoveries = 2;
    scan.cargo = 44;
    addLog(scan, 18, 'Scanned VELMIRA — Ferrite found (+150 cr)');
    addLog(scan, 41, 'Harvested 44u Ferrite from VELMIRA (+132 cr)');
    addLog(scan, 79, 'Scanned KORVAX-3 — Cryo Ice found (+150 cr)');
    const ember = markScanned('emberfall');
    ember.resourceLeft = 200;
    scan.result = {
      site: ember,
      survey: 150,
      firstTime: true,
      lines: [
        'Magma Ore — 200u in reach',
        'Value 6 cr/u · survey paid 150 cr',
        'Lava flows carry raw magma ore.',
      ],
    };
    scan.resultUntil = performance.now() + 600000;
    navTarget = ember;
  } else if (shot === 'discovery') {
    at(2810, 1060);
    ship.angle = 0.3;
    ship.fuel = 52;
    state.credits = 3860;
    state.timeLeft = 141;
    state.elapsed = 159;
    markScanned('velmira').resourceLeft = 120;
    markScanned('korvax').resourceLeft = 90;
    markScanned('emberfall').resourceLeft = 140;
    markScanned('threnody').resourceLeft = 260;
    const choir = markScanned('choir');
    choir.resourceLeft = 1;
    scan.discoveries = 5;
    scan.cargo = 118;
    addLog(scan, 22, 'Scanned VELMIRA — Ferrite found (+150 cr)');
    addLog(scan, 64, 'Scanned THRENODY — Helium-3 found (+150 cr)');
    addLog(scan, 101, 'Scanned EMBERFALL — Magma Ore found (+150 cr)');
    addLog(scan, 133, 'Docked at HELIOS GATE — tanks refilling');
    addLog(scan, 159, 'Scanned SILENT CHOIR — Ancient Relic found (+550 cr)');
    state.banner = 'ANOMALY FOUND — SILENT CHOIR';
    state.bannerUntil = performance.now() + 600000;
    scan.result = {
      site: choir,
      survey: 550,
      firstTime: true,
      lines: [
        'Ancient Relic — 1u in reach',
        'Value 900 cr/u · survey paid 550 cr',
        'A dead ship sings on a loop. Something answers.',
      ],
    };
    scan.resultUntil = performance.now() + 600000;
    navTarget = byId('threnody');
  } else if (shot === 'map') {
    // Parked just outside the station's dock ring, so the tanks stay as staged.
    at(1800, 1500);
    ship.angle = -Math.PI / 2;
    ship.fuel = 88;
    state.credits = 2140;
    state.timeLeft = 246;
    state.elapsed = 54;
    markScanned('velmira').resourceLeft = 200;
    markScanned('orpheus').resourceLeft = 210;
    scan.discoveries = 2;
    scan.cargo = 62;
    addLog(scan, 14, 'Scanned VELMIRA — Ferrite found (+150 cr)');
    addLog(scan, 37, 'Scanned GRAVE OF ORPHEUS — Titanium found (+150 cr)');
    addLog(scan, 54, 'Course set for THRENODY — Helium-3 pays best');
    cam.x = 1800;
    cam.y = 1200;
    cam.zoom = 0.32;
    cam.locked = true;
    navTarget = byId('threnody');
  } else {
    // cover: pulled-back framing — the ship mid-frame with VELMIRA, HELIOS GATE,
    // EMBERFALL and LUMEN DRIFT all named in one shot, route line to EMBERFALL.
    at(1250, 1150);
    ship.angle = -0.5;
    ship.fuel = 68;
    state.credits = 1240;
    state.timeLeft = 222;
    state.elapsed = 78;
    markScanned('velmira').resourceLeft = 196;
    markScanned('korvax').resourceLeft = 150;
    scan.discoveries = 2;
    scan.cargo = 44;
    addLog(scan, 18, 'Scanned VELMIRA — Ferrite found (+150 cr)');
    addLog(scan, 41, 'Harvested 44u Ferrite from VELMIRA (+132 cr)');
    addLog(scan, 66, 'Scanned KORVAX-3 — Cryo Ice found (+150 cr)');
    cam.x = 1058;
    cam.y = 1181;
    cam.zoom = 0.65;
    cam.locked = true;
    navTarget = byId('emberfall');
  }
}

const params = new URLSearchParams(window.location.search);
applyShot(params.get('shot') || 'cover');
requestAnimationFrame(frame);
