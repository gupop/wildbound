'use strict';
// Lightweight procedural Web Audio SFX & Mobile Haptics (no external audio files required).
window.WBAudio = (() => {
  let ctx = null;
  let enabled = true;
  let haptics = true;

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, endFreq, dur, type = 'triangle', vol = 0.14, delay = 0) {
    const c = ensure();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur = 0.08, vol = 0.1, delay = 0) {
    const c = ensure();
    if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const gain = c.createGain();
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(c.destination);
    src.start(c.currentTime + delay);
  }

  function vibrate(ms) {
    if (!haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch {}
  }

  function play(kind) {
    if (!enabled) return;
    switch (kind) {
      case 'chop':
        tone(190, 95, 0.09, 'square', 0.11);
        noise(0.06, 0.09);
        vibrate(14);
        break;
      case 'mine':
        tone(680, 320, 0.09, 'triangle', 0.13);
        tone(960, 520, 0.07, 'sine', 0.08, 0.02);
        vibrate(16);
        break;
      case 'sword':
        noise(0.07, 0.1);
        tone(420, 180, 0.1, 'sawtooth', 0.09);
        vibrate(12);
        break;
      case 'hit':
        tone(280, 120, 0.11, 'square', 0.13);
        tone(520, 680, 0.08, 'triangle', 0.09, 0.03);
        vibrate(22);
        break;
      case 'crit':
        tone(520, 880, 0.12, 'sawtooth', 0.13);
        tone(880, 1180, 0.12, 'triangle', 0.12, 0.06);
        vibrate([18, 25, 22]);
        break;
      case 'hurt':
        tone(170, 75, 0.16, 'sawtooth', 0.16);
        vibrate([25, 20, 30]);
        break;
      case 'build':
        tone(240, 330, 0.08, 'triangle', 0.12);
        tone(330, 440, 0.09, 'triangle', 0.11, 0.05);
        vibrate(14);
        break;
      case 'hammer':
        tone(170, 95, 0.06, 'square', 0.1);
        tone(360, 220, 0.05, 'triangle', 0.09, 0.03);
        break;
      case 'door_open':
        tone(220, 310, 0.1, 'triangle', 0.09);
        tone(310, 370, 0.08, 'sine', 0.06, 0.05);
        break;
      case 'door_close':
        tone(290, 165, 0.09, 'triangle', 0.09);
        break;
      case 'demolish':
        tone(260, 130, 0.11, 'square', 0.1);
        noise(0.08, 0.08);
        vibrate(18);
        break;
      case 'plant':
        tone(310, 420, 0.08, 'sine', 0.1);
        break;
      case 'harvest':
        tone(440, 660, 0.09, 'triangle', 0.12);
        tone(660, 880, 0.1, 'triangle', 0.1, 0.06);
        vibrate(12);
        break;
      case 'eat':
        tone(340, 460, 0.07, 'sine', 0.1);
        tone(420, 560, 0.08, 'sine', 0.1, 0.08);
        break;
      case 'craft':
      case 'cook':
        tone(392, 523, 0.09, 'triangle', 0.12);
        tone(523, 659, 0.1, 'triangle', 0.12, 0.07);
        tone(659, 784, 0.13, 'triangle', 0.12, 0.14);
        vibrate(18);
        break;
      case 'quest':
        tone(523, 659, 0.11, 'triangle', 0.14);
        tone(659, 784, 0.11, 'triangle', 0.14, 0.09);
        tone(784, 1046, 0.22, 'triangle', 0.15, 0.18);
        vibrate([20, 30, 30]);
        break;
      case 'ui':
        tone(520, 620, 0.04, 'sine', 0.06);
        break;
    }
  }

  return {
    play,
    vibrate,
    setEnabled(v) { enabled = !!v; },
    setHaptics(v) { haptics = !!v; },
    isEnabled() { return enabled; },
    isHaptics() { return haptics; }
  };
})();
