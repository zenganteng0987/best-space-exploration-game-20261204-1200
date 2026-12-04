// audio.js — tiny WebAudio synth for bleeps and chimes. No audio files, no network.
// One job: every sound the game makes.
'use strict';

/** A sound board that stays silent until the player first presses a key. */
function createAudio() {
  const board = {
    ctx: null,
    master: null,
    thrustNodes: null,
    /** Create the AudioContext on first user input (browsers require a gesture). */
    ensure() {
      try {
        if (!board.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return false;
          board.ctx = new AC();
          board.master = board.ctx.createGain();
          board.master.gain.value = 0.25;
          board.master.connect(board.ctx.destination);
        }
        if (board.ctx.state === 'suspended') void board.ctx.resume();
        return true;
      } catch {
        return false;
      }
    },
    /** One short tone, volume clamped so stacked chimes never clip. */
    tone(freq, dur, type, vol, when) {
      if (!board.ensure()) return;
      try {
        const t0 = board.ctx.currentTime + (when || 0);
        const osc = board.ctx.createOscillator();
        const gain = board.ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(Math.min(0.8, vol || 0.5), t0 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        osc.connect(gain);
        gain.connect(board.master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      } catch {
        // Sound is garnish: never let it break the game.
      }
    },
    /** Scan finished: two rising notes. */
    scanDone() {
      board.tone(660, 0.12, 'sine', 0.5);
      board.tone(990, 0.18, 'sine', 0.5, 0.1);
    },
    /** Rare discovery: a little four-note chime. */
    discovery() {
      board.tone(523, 0.16, 'triangle', 0.6);
      board.tone(659, 0.16, 'triangle', 0.6, 0.12);
      board.tone(784, 0.16, 'triangle', 0.6, 0.24);
      board.tone(1046, 0.34, 'triangle', 0.6, 0.36);
    },
    /** Docked at the station: a soft low note. */
    dock() {
      board.tone(220, 0.25, 'sine', 0.5);
      board.tone(330, 0.3, 'sine', 0.4, 0.14);
    },
    /** A quiet engine hum while thrusting. */
    thrustStart() {
      if (!board.ensure() || board.thrustNodes) return;
      try {
        const osc = board.ctx.createOscillator();
        const gain = board.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 55;
        gain.gain.value = 0.05;
        osc.connect(gain);
        gain.connect(board.master);
        osc.start();
        board.thrustNodes = { osc, gain };
      } catch {
        board.thrustNodes = null;
      }
    },
    thrustStop() {
      if (!board.thrustNodes) return;
      try {
        board.thrustNodes.gain.gain.setTargetAtTime(0, board.ctx.currentTime, 0.05);
        board.thrustNodes.osc.stop(board.ctx.currentTime + 0.3);
      } catch {
        // Already stopped.
      }
      board.thrustNodes = null;
    },
  };
  return board;
}
