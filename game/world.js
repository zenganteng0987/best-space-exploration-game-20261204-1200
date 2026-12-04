// world.js — the star map: seeded generation of stars and survey sites, and their drawing.
// One job: own everything about the map (where things are, what they look like).
'use strict';

/** Seeded random generator (mulberry32): the same seed always builds the same map. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convert '#rrggbb' to [r, g, b] for building rgba() strings. */
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const WORLD = { width: 3600, height: 2400, seed: 20261204 };

/** Every place worth flying to. Names, resources and flavour are original to this game. */
const SITE_DEFS = [
  { id: 'helios', name: 'HELIOS GATE', kind: 'station', x: 1800, y: 1200, radius: 46, color: '#9fb4d8', color2: '#3d5a80', resource: 'Fuel depot', amount: 0, value: 0, flavor: 'Home station. Dock here to refuel.' },
  { id: 'velmira', name: 'VELMIRA', kind: 'desert', x: 820, y: 760, radius: 78, color: '#e0a458', color2: '#8a5a2b', resource: 'Ferrite', amount: 240, value: 3, flavor: 'Dune seas hide rich ferrite veins.' },
  { id: 'korvax', name: 'KORVAX-3', kind: 'ice', x: 2680, y: 560, radius: 54, color: '#bfe3f2', color2: '#5d8fa8', resource: 'Cryo Ice', amount: 180, value: 4, flavor: 'Glacier cracks vent frozen volatiles.', ring: true },
  { id: 'threnody', name: 'THRENODY', kind: 'gas', x: 3100, y: 1650, radius: 130, color: '#d8b48a', color2: '#7a5a8a', resource: 'Helium-3', amount: 320, value: 5, flavor: 'Storm bands churn helium-3 upward.', ring: true },
  { id: 'emberfall', name: 'EMBERFALL', kind: 'volcanic', x: 1150, y: 1750, radius: 66, color: '#e05a3a', color2: '#4a1a12', resource: 'Magma Ore', amount: 200, value: 6, flavor: 'Lava flows carry raw magma ore.' },
  { id: 'choir', name: 'SILENT CHOIR', kind: 'derelict', x: 2950, y: 1150, radius: 42, color: '#c9b8e8', color2: '#4a3a6a', resource: 'Ancient Relic', amount: 1, value: 900, flavor: 'A dead ship sings on a loop. Something answers.', rare: true },
  { id: 'lumen', name: 'LUMEN DRIFT', kind: 'nebula', x: 560, y: 1750, radius: 110, color: '#7ad8c8', color2: '#1a4a5a', resource: 'Starlight Shards', amount: 60, value: 12, flavor: 'The nebula glows where no star shines.', rare: true },
  { id: 'orpheus', name: 'GRAVE OF ORPHEUS', kind: 'asteroids', x: 2050, y: 420, radius: 120, color: '#a8a29a', color2: '#5a5550', resource: 'Titanium', amount: 260, value: 4, flavor: 'A shattered world, still worth mining.' },
  { id: 'nixie', name: "NIXIE'S LANTERN", kind: 'ocean', x: 1500, y: 2100, radius: 58, color: '#4a9ad8', color2: '#123a5a', resource: 'Bio Samples', amount: 150, value: 7, flavor: 'Warm vents bloom with alien life.' },
];

/** Surface details for one site, drawn from the map seed so the art never changes. */
function makeDetails(rng, def) {
  const details = [];
  if (def.kind === 'gas') {
    for (let i = 0; i < 7; i++) {
      details.push({ y: (rng() - 0.5) * def.radius * 1.5, w: def.radius * (0.9 + rng() * 0.5), a: 0.12 + rng() * 0.2, ph: rng() * Math.PI * 2 });
    }
  } else if (def.kind === 'asteroids') {
    for (let i = 0; i < 26; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = rng() * def.radius;
      details.push({ dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, r: 3 + rng() * 11 });
    }
  } else if (def.kind === 'nebula') {
    for (let i = 0; i < 9; i++) {
      details.push({ dx: (rng() - 0.5) * def.radius * 1.4, dy: (rng() - 0.5) * def.radius * 1.4, r: 22 + rng() * 46 });
    }
  } else if (def.kind !== 'station' && def.kind !== 'derelict') {
    for (let i = 0; i < 9; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = rng() * def.radius * 0.75;
      details.push({ k: 'crater', dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, r: 4 + rng() * (def.radius * 0.16) });
    }
    // One surface signature per world type, so no two planets read the same.
    if (def.kind === 'desert') {
      for (let i = 0; i < 4; i++) {
        details.push({ k: 'dune', y: (rng() - 0.5) * def.radius * 1.1, w: def.radius * (0.5 + rng() * 0.4), a: 0.15 + rng() * 0.2 });
      }
    } else if (def.kind === 'ice') {
      for (let i = 0; i < 5; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = rng() * def.radius * 0.6;
        details.push({ k: 'crack', dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, ang: rng() * Math.PI, len: 12 + rng() * 26 });
      }
    } else if (def.kind === 'volcanic') {
      for (let i = 0; i < 4; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = rng() * def.radius * 0.6;
        details.push({ k: 'vent', dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, r: 4 + rng() * 7, ph: rng() * Math.PI * 2 });
      }
    } else if (def.kind === 'ocean') {
      for (let i = 0; i < 5; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = rng() * def.radius * 0.6;
        details.push({ k: 'wave', dx: Math.cos(ang) * dist, dy: Math.sin(ang) * dist, r: 8 + rng() * 14, ph: rng() * Math.PI * 2 });
      }
    }
  }
  return details;
}

/** Build the whole map once: stars, nebula clouds and the nine sites. */
function createWorld() {
  const rng = mulberry32(WORLD.seed);
  const stars = [];
  for (let i = 0; i < 520; i++) {
    stars.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, r: 0.5 + rng() * 1.6, a: 0.3 + rng() * 0.7, tw: rng() * Math.PI * 2 });
  }
  const clouds = [];
  for (let i = 0; i < 7; i++) {
    clouds.push({ x: rng() * WORLD.width, y: rng() * WORLD.height, r: 260 + rng() * 320, hue: rng() });
  }
  const sites = SITE_DEFS.map((def) => ({
    ...def,
    scanned: false,
    resourceLeft: def.amount,
    details: makeDetails(rng, def),
  }));
  return { sites, stars, clouds };
}

/** The nearest site to (x, y) within maxDist, or null. */
function nearestSite(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const site of world.sites) {
    const d = Math.hypot(site.x - x, site.y - y);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

/** Draw one site: body, surface detail, glow, and its name label. */
function drawSite(ctx, site, time) {
  ctx.save();
  ctx.translate(site.x, site.y);
  if (site.kind === 'nebula') {
    for (const blob of site.details) {
      const pulse = 0.14 + 0.08 * Math.sin(time * 0.001 + blob.dx * 0.01 + blob.dy * 0.01);
      const g = ctx.createRadialGradient(blob.dx, blob.dy, 0, blob.dx, blob.dy, blob.r);
      g.addColorStop(0, `rgba(122, 216, 200, ${pulse.toFixed(3)})`);
      g.addColorStop(1, 'rgba(122, 216, 200, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(blob.dx, blob.dy, blob.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // A slow-breathing bright core, the anomaly at the drift's heart.
    const core = 0.5 + 0.5 * Math.sin(time * 0.0008);
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, site.radius * 0.5);
    cg.addColorStop(0, `rgba(190, 255, 240, ${(0.10 + 0.08 * core).toFixed(3)})`);
    cg.addColorStop(1, 'rgba(190, 255, 240, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, site.radius * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawSiteLabel(ctx, site);
    return;
  }
  if (site.kind === 'asteroids') {
    for (const rock of site.details) {
      ctx.fillStyle = rock.r > 9 ? '#8a847c' : '#6a655e';
      ctx.beginPath();
      ctx.arc(rock.dx, rock.dy, rock.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.stroke();
    }
    ctx.restore();
    drawSiteLabel(ctx, site);
    return;
  }
  if (site.kind === 'station') {
    const [sr, sg, sb] = hexRgb(site.color);
    const halo = ctx.createRadialGradient(0, 0, site.radius * 0.6, 0, 0, site.radius * 1.9);
    halo.addColorStop(0, `rgba(${sr}, ${sg}, ${sb}, 0.20)`);
    halo.addColorStop(1, `rgba(${sr}, ${sg}, ${sb}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, site.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c8d8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#2a3a55';
    ctx.fill();
    ctx.fillStyle = '#9fb4d8';
    ctx.fillRect(-26, -8, 52, 16);
    ctx.fillRect(-8, -26, 16, 52);
    const blink = 0.5 + 0.5 * Math.sin(time * 0.004);
    ctx.fillStyle = `rgba(255, 90, 90, ${0.4 + 0.6 * blink})`;
    ctx.beginPath();
    ctx.arc(site.radius + 10, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawSiteLabel(ctx, site);
    return;
  }
  if (site.kind === 'derelict') {
    ctx.rotate(0.6 + 0.05 * Math.sin(time * 0.0006));
    ctx.strokeStyle = '#c9b8e8';
    ctx.lineWidth = 3;
    ctx.strokeRect(-30, -9, 60, 18);
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(52, -12);
    ctx.moveTo(30, 0);
    ctx.lineTo(52, 12);
    ctx.stroke();
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.003);
    ctx.fillStyle = `rgba(201, 184, 232, ${0.25 + 0.45 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, 0, site.radius + 10 + 8 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawSiteLabel(ctx, site);
    return;
  }
  // Planets and moons: atmosphere halo, gradient body, rim, surface marks, ring.
  const [ar, ag, ab] = hexRgb(site.color);
  const halo = ctx.createRadialGradient(0, 0, site.radius * 0.7, 0, 0, site.radius * 1.7);
  halo.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, 0.28)`);
  halo.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, site.radius * 1.7, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(-site.radius * 0.35, -site.radius * 0.4, site.radius * 0.1, 0, 0, site.radius);
  g.addColorStop(0, site.color);
  g.addColorStop(1, site.color2);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = site.kind === 'gas' ? 'rgba(216, 180, 138, 0.5)' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (site.kind === 'gas') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
    ctx.clip();
    for (const band of site.details) {
      // Storm bands drift slowly, each on its own phase.
      const drift = Math.sin(time * 0.00015 + band.ph) * 7;
      ctx.fillStyle = `rgba(240, 220, 190, ${band.a})`;
      ctx.fillRect(-site.radius, band.y + drift - 6, site.radius * 2, 12);
    }
    ctx.restore();
  } else {
    // Surface marks, clipped to the disc so nothing spills past the rim.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
    ctx.clip();
    for (const c of site.details) {
      if (c.k === 'crater') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.beginPath();
        ctx.arc(c.dx, c.dy, c.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(c.dx, c.dy, c.r, Math.PI * 0.9, Math.PI * 1.7);
        ctx.stroke();
      } else if (c.k === 'vent') {
        const glow = 0.5 + 0.5 * Math.sin(time * 0.002 + c.ph);
        ctx.fillStyle = `rgba(255, 110, 30, ${(0.3 + 0.45 * glow).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(c.dx, c.dy, c.r * (0.7 + 0.3 * glow), 0, Math.PI * 2);
        ctx.fill();
      } else if (c.k === 'wave') {
        const sway = Math.sin(time * 0.001 + c.ph) * 3;
        ctx.strokeStyle = 'rgba(190, 230, 255, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.dx, c.dy + sway, c.r, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (c.k === 'dune') {
        ctx.strokeStyle = `rgba(255, 220, 160, ${c.a})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, c.y, c.w, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else if (c.k === 'crack') {
        ctx.strokeStyle = 'rgba(220, 240, 250, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(c.dx, c.dy);
        ctx.lineTo(c.dx + Math.cos(c.ang) * c.len, c.dy + Math.sin(c.ang) * c.len);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  if (site.ring) {
    ctx.strokeStyle = site.kind === 'gas' ? 'rgba(220, 200, 160, 0.55)' : 'rgba(190, 225, 240, 0.6)';
    ctx.lineWidth = site.kind === 'gas' ? 5 : 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.7, site.radius * 0.34, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    if (site.kind !== 'gas') {
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, site.radius * 1.95, site.radius * 0.42, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  if (site.kind === 'volcanic') {
    const glow = 0.5 + 0.5 * Math.sin(time * 0.002 + 1);
    ctx.fillStyle = `rgba(255, 120, 40, ${0.25 + 0.3 * glow})`;
    ctx.beginPath();
    ctx.arc(site.radius * 0.3, site.radius * 0.25, site.radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  drawSiteLabel(ctx, site);
}

/** Name + resource line above a site, so every place reads as a place. */
function drawSiteLabel(ctx, site) {
  ctx.save();
  ctx.translate(site.x, site.y - site.radius - 16);
  ctx.font = 'bold 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = site.scanned ? '#9fe8c8' : '#e8ecf4';
  ctx.fillText(site.name, 0, 0);
  if (site.scanned && site.amount > 0) {
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffd27a';
    const left = Math.max(0, Math.floor(site.resourceLeft));
    ctx.fillText(`${site.resource} · ${left}u left`, 0, 16);
  } else if (site.kind === 'station') {
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 210, 122, 0.75)';
    ctx.fillText('Fuel depot · dock to refuel', 0, 16);
  } else if (!site.scanned) {
    ctx.font = '12px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = 'rgba(232, 236, 244, 0.6)';
    ctx.fillText('unscanned — press E nearby', 0, 16);
  }
  ctx.restore();
}

/** Draw the whole map: background clouds, stars, survey-region border, then every site. */
function drawWorld(ctx, world, cam, view, time) {
  const left = cam.x - view.w / 2 / cam.zoom - 60;
  const top = cam.y - view.h / 2 / cam.zoom - 60;
  const right = cam.x + view.w / 2 / cam.zoom + 60;
  const bottom = cam.y + view.h / 2 / cam.zoom + 60;
  for (const cloud of world.clouds) {
    if (cloud.x + cloud.r < left || cloud.x - cloud.r > right || cloud.y + cloud.r < top || cloud.y - cloud.r > bottom) continue;
    const hue = cloud.hue > 0.66 ? '122, 120, 216' : cloud.hue > 0.33 ? '80, 140, 200' : '200, 90, 120';
    const g = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.r);
    g.addColorStop(0, `rgba(${hue}, 0.07)`);
    g.addColorStop(1, `rgba(${hue}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cloud.x, cloud.y, cloud.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const star of world.stars) {
    if (star.x < left || star.x > right || star.y < top || star.y > bottom) continue;
    const twinkle = 0.7 + 0.3 * Math.sin(time * 0.002 + star.tw);
    ctx.fillStyle = `rgba(255, 255, 255, ${(star.a * twinkle).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(120, 160, 220, 0.25)';
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, WORLD.width, WORLD.height);
  ctx.setLineDash([]);
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(160, 190, 240, 0.55)';
  ctx.textAlign = 'left';
  ctx.fillText('SURVEY REGION · SECTOR K-7', 24, 30);
  for (const site of world.sites) drawSite(ctx, site, time);
}
