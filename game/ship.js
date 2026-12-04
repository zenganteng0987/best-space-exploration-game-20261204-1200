// ship.js — the survey ship "Prospect": thrust, drift, fuel, and its drawing.
// One job: how the ship moves and what it looks like.
'use strict';

const SHIP = {
  accel: 300,
  maxSpeed: 430,
  drag: 0.25,
  fuelDrain: 3.2,
};

/** A fresh ship at the home station. */
function createShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2,
    fuel: 100,
    thrusting: false,
    trail: [],
  };
}

/** Step the ship one frame: keys thrust, space drags, fuel burns while thrusting. */
function updateShip(ship, input, dt) {
  let ax = 0;
  let ay = 0;
  if (input.up) ay -= 1;
  if (input.down) ay += 1;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;
  const mag = Math.hypot(ax, ay);
  ship.thrusting = false;
  if (mag > 0 && ship.fuel > 0) {
    ax /= mag;
    ay /= mag;
    ship.vx += ax * SHIP.accel * dt;
    ship.vy += ay * SHIP.accel * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
    ship.thrusting = true;
    ship.angle = Math.atan2(ay, ax);
    ship.trail.push({ x: ship.x - Math.cos(ship.angle) * 20, y: ship.y - Math.sin(ship.angle) * 20, life: 0.45 });
    if (ship.trail.length > 48) ship.trail.splice(0, ship.trail.length - 48);
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  // Gentle drag so the ship glides instead of stopping dead.
  const dragFactor = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // Soft bounce off the survey region's edge.
  if (ship.x < 30) { ship.x = 30; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 30) { ship.x = WORLD.width - 30; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 30) { ship.y = 30; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 30) { ship.y = WORLD.height - 30; ship.vy = -Math.abs(ship.vy) * 0.5; }
  // Face the way we drift when nobody is thrusting.
  if (!ship.thrusting && speed > 40) {
    const target = Math.atan2(ship.vy, ship.vx);
    let diff = target - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += diff * Math.min(1, 6 * dt);
  }
  for (const p of ship.trail) p.life -= dt;
  ship.trail = ship.trail.filter((p) => p.life > 0);
}

/** Draw the trail, the engine flame, and the ship's silhouette. */
function drawShip(ctx, ship, time) {
  for (const p of ship.trail) {
    ctx.fillStyle = `rgba(255, 170, 80, ${(p.life * 1.4).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5 + p.life * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 16 + 6 * Math.sin(time * 0.05) + Math.random() * 5;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    flame.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a swept survey skiff with a glass cockpit and twin pods.
  ctx.fillStyle = '#d8dee8';
  ctx.strokeStyle = '#5a6a80';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(-6, -12);
  ctx.lineTo(-16, -16);
  ctx.lineTo(-12, 0);
  ctx.lineTo(-16, 16);
  ctx.lineTo(-6, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7ad8f0';
  ctx.beginPath();
  ctx.ellipse(8, 0, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e05a3a';
  ctx.fillRect(-16, -18, 5, 4);
  ctx.fillRect(-16, 14, 5, 4);
  ctx.restore();
}
