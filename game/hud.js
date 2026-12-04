// hud.js — everything on screen that is not the world itself:
// the top bar, the discovery log, the minimap, scan panels and banners.
// One job: tell the player what they have, where they are, and what they found.
'use strict';

const VIEW_W = 1280;
const VIEW_H = 960;

function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Top bar: credits, fuel gauge, mission clock, discoveries, cargo. */
function drawTopBar(ctx, state, ship, scan) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
  ctx.fillRect(0, 0, VIEW_W, 56);
  ctx.strokeStyle = 'rgba(140, 180, 240, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 56.5);
  ctx.lineTo(VIEW_W, 56.5);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#ffd27a';
  ctx.textAlign = 'left';
  ctx.fillText(`◈ ${state.credits.toLocaleString('en-US')} cr`, 18, 29);
  // Fuel gauge.
  const fx = 250;
  const fw = 190;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(fx, 18, fw, 20);
  const fuelFrac = ship.fuel / 100;
  ctx.fillStyle = fuelFrac > 0.5 ? '#5ad88a' : fuelFrac > 0.2 ? '#ffb84a' : '#ff5a4a';
  ctx.fillRect(fx, 18, fw * fuelFrac, 20);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.strokeRect(fx + 0.5, 18.5, fw, 20);
  ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#e8ecf4';
  ctx.fillText(`FUEL ${Math.floor(ship.fuel)}%`, fx + 6, 29);
  ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = state.timeLeft <= 60 ? '#ff7a6a' : '#e8ecf4';
  ctx.textAlign = 'center';
  ctx.fillText(`⏱ ${fmtTime(state.timeLeft)}`, VIEW_W / 2, 29);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fe8c8';
  ctx.fillText(`✦ ${scan.discoveries}/9 found`, VIEW_W - 292, 29);
  ctx.fillStyle = '#bfe3f2';
  ctx.fillText(`▣ ${Math.floor(scan.cargo)}u cargo`, VIEW_W - 24, 29);
  ctx.restore();
  if (ship.fuel <= 0) {
    ctx.save();
    ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff7a6a';
    ctx.fillText('FUEL EMPTY — drift to HELIOS GATE to refuel', VIEW_W / 2, 78);
    ctx.restore();
  }
}

/** Bottom-left panel: the discovery log, newest last. */
function drawLog(ctx, scan) {
  ctx.save();
  const x = 16;
  const y = VIEW_H - 178;
  ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
  ctx.fillRect(x, y, 470, 162);
  ctx.strokeStyle = 'rgba(140, 180, 240, 0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, 470, 162);
  ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#9fe8c8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('DISCOVERY LOG', x + 12, y + 22);
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  if (scan.log.length === 0) {
    ctx.fillStyle = 'rgba(232, 236, 244, 0.65)';
    ctx.fillText('Nothing found yet — fly to a site and press E to scan.', x + 12, y + 48);
  } else {
    scan.log.slice(-5).forEach((entry, i) => {
      ctx.fillStyle = '#8aa0c0';
      ctx.fillText(entry.at, x + 12, y + 48 + i * 22);
      ctx.fillStyle = '#e8ecf4';
      ctx.fillText(entry.text, x + 74, y + 48 + i * 22);
    });
  }
  ctx.restore();
}

/** Bottom-right panel: live market prices for every resource site. */
function drawMarket(ctx, scan, world) {
  ctx.save();
  const x = VIEW_W - 316;
  const y = VIEW_H - 214;
  ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
  ctx.fillRect(x, y, 300, 198);
  ctx.strokeStyle = 'rgba(140, 180, 240, 0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, 300, 198);
  ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#ffd27a';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('MARKET', x + 12, y + 22);
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  const rows = world.sites.filter((s) => s.amount > 0);
  rows.forEach((site, i) => {
    const ry = y + 46 + i * 20;
    ctx.fillStyle = '#e8ecf4';
    ctx.textAlign = 'left';
    ctx.fillText(site.resource, x + 12, ry);
    ctx.textAlign = 'right';
    if (!site.scanned) {
      ctx.fillStyle = 'rgba(232, 236, 244, 0.5)';
      ctx.fillText('? cr/u', x + 288, ry);
    } else {
      const pct = priceChangePct(scan, site);
      ctx.fillStyle = pct >= 5 ? '#5ad88a' : pct <= -5 ? '#ff7a6a' : '#e8ecf4';
      const arrow = pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '— ';
      ctx.fillText(`${fmtValue(effValue(scan, site))} cr/u ${arrow}${pct === 0 ? '' : Math.abs(pct) + '%'}`, x + 288, ry);
    }
  });
  ctx.restore();
}

/** Top-right minimap: the whole sector, sites, and the ship. */
function drawMinimap(ctx, world, ship, navTarget) {
  ctx.save();
  const mw = 220;
  const mh = 146;
  const x = VIEW_W - mw - 16;
  const y = 72;
  ctx.fillStyle = 'rgba(6, 12, 24, 0.78)';
  ctx.fillRect(x, y, mw, mh);
  ctx.strokeStyle = 'rgba(140, 180, 240, 0.35)';
  ctx.strokeRect(x + 0.5, y + 0.5, mw, mh);
  const sx = (wx) => x + 8 + (wx / WORLD.width) * (mw - 16);
  const sy = (wy) => y + 8 + (wy / WORLD.height) * (mh - 16);
  for (const site of world.sites) {
    ctx.fillStyle = site.kind === 'station' ? '#ffd27a' : site.scanned ? '#9fe8c8' : site.rare ? '#c9b8e8' : '#7a8aa0';
    ctx.beginPath();
    ctx.arc(sx(site.x), sy(site.y), site.kind === 'station' ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (navTarget) {
    ctx.strokeStyle = '#ffd27a';
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(sx(ship.x), sy(ship.y));
    ctx.lineTo(sx(navTarget.x), sy(navTarget.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = '#ffffff';
  ctx.save();
  ctx.translate(sx(ship.x), sy(ship.y));
  ctx.rotate(ship.angle);
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = 'bold 11px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#9fb4d8';
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR MAP', x + 8, y + mh - 8);
  ctx.restore();
}

/** Scan progress ring above the ship, and the scan result panel. */
function drawScan(ctx, scan, ship, cam) {
  if (scan.active) {
    ctx.save();
    const sx = (ship.x - cam.x) * cam.zoom + VIEW_W / 2;
    const sy = (ship.y - cam.y) * cam.zoom + VIEW_H / 2 - 44;
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fe8c8';
    ctx.fillText(`SCANNING ${scan.active.name}…`, sx, sy - 14);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(sx - 70, sy - 6, 140, 10);
    ctx.fillStyle = '#9fe8c8';
    ctx.fillRect(sx - 70, sy - 6, 140 * Math.min(1, scan.progress), 10);
    ctx.restore();
    return;
  }
  if (scan.result && performance.now() < scan.resultUntil) {
    const r = scan.result;
    ctx.save();
    const x = VIEW_W - 470;
    const y = 240;
    ctx.fillStyle = 'rgba(6, 12, 24, 0.85)';
    ctx.fillRect(x, y, 454, 168);
    ctx.strokeStyle = r.site.rare ? '#c9b8e8' : 'rgba(140, 180, 240, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, 452, 166);
    ctx.textAlign = 'left';
    ctx.font = 'bold 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = r.site.rare ? '#d8c8f8' : '#e8ecf4';
    ctx.fillText(`SCAN: ${r.site.name}`, x + 16, y + 30);
    ctx.font = '14px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffd27a';
    r.lines.forEach((line, i) => {
      ctx.fillText(line, x + 16, y + 58 + i * 24);
    });
    ctx.fillStyle = '#9fe8c8';
    ctx.font = 'bold 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(r.firstTime ? `+${r.survey} cr survey data — fly close to harvest` : 'Already in the log', x + 16, y + 140);
    ctx.restore();
  }
}

/** Big centre banner for rare discoveries. */
function drawBanner(ctx, state) {
  if (!state.banner || performance.now() >= state.bannerUntil) return;
  ctx.save();
  ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = '#c9b8e8';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#efe8ff';
  ctx.fillText(state.banner, VIEW_W / 2, 150);
  ctx.restore();
}

/** Controls hint along the bottom, and the mission-end screen. */
function drawHints(ctx, state) {
  if (state.gameOver) return;
  ctx.save();
  ctx.font = '13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232, 236, 244, 0.75)';
  ctx.fillText('WASD / arrows — thrust · E — scan · click a site — set course · fly close to harvest · dock at HELIOS GATE to refuel', VIEW_W / 2, VIEW_H - 14);
  ctx.restore();
}

/** Mission-end overlay with the final score breakdown. */
function drawGameOver(ctx, state, scan) {
  if (!state.gameOver) return;
  ctx.save();
  ctx.fillStyle = 'rgba(4, 6, 14, 0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8ecf4';
  ctx.font = 'bold 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('MISSION COMPLETE', VIEW_W / 2, 330);
  ctx.font = '20px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#ffd27a';
  ctx.fillText(`Final score: ${state.score.toLocaleString('en-US')}`, VIEW_W / 2, 400);
  ctx.fillStyle = '#e8ecf4';
  ctx.font = '18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Credits ${state.credits.toLocaleString('en-US')}  ·  Discoveries ${scan.discoveries}/9  ·  Cargo ${Math.floor(scan.cargo)}u`, VIEW_W / 2, 448);
  const best = scan.log.length > 0 ? scan.log[scan.log.length - 1].text : 'No discoveries logged.';
  ctx.fillStyle = '#9fe8c8';
  ctx.font = '16px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(`Last find: ${best}`, VIEW_W / 2, 496);
  ctx.fillStyle = 'rgba(232, 236, 244, 0.7)';
  ctx.fillText('Press R to fly again', VIEW_W / 2, 560);
  ctx.restore();
}

/** Draw every HUD layer in order. */
function drawHud(ctx, state, ship, scan, world, cam, navTarget) {
  drawTopBar(ctx, state, ship, scan);
  drawMinimap(ctx, world, ship, navTarget);
  drawLog(ctx, scan);
  drawMarket(ctx, scan, world);
  drawScan(ctx, scan, ship, cam);
  drawBanner(ctx, state);
  drawHints(ctx, state);
  drawGameOver(ctx, state, scan);
}
