// All sound is synthesized with WebAudio: no audio files, no network, and
// nothing to load. Every effect is a short oscillator or filtered-noise burst.
// The context is created on the first user gesture (browsers block audio
// before that) and every call is guarded, so headless screenshot runs that
// never gesture simply stay silent.
let ctx = null;
let master = null;
let bumperTier = 0; // cycles 0-1-2 so consecutive bumper hits step up in pitch

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return true;
  }
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return false;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.35;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

function tone({ freq, freqEnd, seconds, type = 'sine', gain = 0.5, delay = 0 }) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + seconds);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
  osc.connect(amp);
  amp.connect(master);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.02);
}

function noise({ seconds, freq = 1200, gain = 0.4, delay = 0 }) {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.connect(filter);
  filter.connect(amp);
  amp.connect(master);
  source.start(t0);
}

/** One named effect; unknown names are ignored. */
export function playSound(name) {
  if (!ctx) return;
  switch (name) {
    case 'flipper':
      noise({ seconds: 0.06, freq: 900, gain: 0.5 });
      tone({ freq: 180, freqEnd: 90, seconds: 0.08, type: 'square', gain: 0.25 });
      break;
    case 'bumper': {
      const tiers = [
        { freq: 620, freqEnd: 180 },
        { freq: 740, freqEnd: 220 },
        { freq: 880, freqEnd: 260 },
      ];
      const tier = tiers[bumperTier % tiers.length];
      bumperTier += 1;
      tone({ freq: tier.freq, freqEnd: tier.freqEnd, seconds: 0.12, type: 'triangle', gain: 0.6 });
      noise({ seconds: 0.05, freq: 2400, gain: 0.3 });
      break;
    }
    case 'sling':
      tone({ freq: 300, freqEnd: 140, seconds: 0.09, type: 'square', gain: 0.35 });
      break;
    case 'target':
      tone({ freq: 880, seconds: 0.07, type: 'square', gain: 0.4 });
      tone({ freq: 1320, seconds: 0.09, type: 'square', gain: 0.3, delay: 0.05 });
      break;
    case 'rollover':
      tone({ freq: 1046, seconds: 0.1, type: 'sine', gain: 0.45 });
      tone({ freq: 1568, seconds: 0.12, type: 'sine', gain: 0.35, delay: 0.06 });
      break;
    case 'spinner':
      tone({ freq: 1500, freqEnd: 2200, seconds: 0.06, type: 'sine', gain: 0.3 });
      break;
    case 'ramp':
      tone({ freq: 392, seconds: 0.1, type: 'triangle', gain: 0.4 });
      tone({ freq: 523, seconds: 0.1, type: 'triangle', gain: 0.4, delay: 0.09 });
      tone({ freq: 659, seconds: 0.14, type: 'triangle', gain: 0.4, delay: 0.18 });
      break;
    case 'launch':
      noise({ seconds: 0.25, freq: 500, gain: 0.4 });
      tone({ freq: 220, freqEnd: 880, seconds: 0.28, type: 'sawtooth', gain: 0.2 });
      break;
    case 'wall':
      noise({ seconds: 0.03, freq: 700, gain: 0.12 });
      break;
    case 'drain':
      tone({ freq: 330, freqEnd: 55, seconds: 0.5, type: 'sawtooth', gain: 0.35 });
      break;
    case 'save':
      tone({ freq: 523, seconds: 0.1, type: 'sine', gain: 0.45 });
      tone({ freq: 784, seconds: 0.16, type: 'sine', gain: 0.45, delay: 0.09 });
      break;
    case 'jackpot':
      // A rising arpeggio: C E G C E G, the table's big moment.
      [523, 659, 784, 1046, 1318, 1568].forEach((freq, i) => {
        tone({ freq, seconds: 0.16, type: 'triangle', gain: 0.5, delay: i * 0.09 });
      });
      noise({ seconds: 0.4, freq: 3200, gain: 0.2, delay: 0.1 });
      break;
    case 'countdown':
      tone({ freq: 660, seconds: 0.09, type: 'sine', gain: 0.4 });
      break;
    case 'go':
      tone({ freq: 880, seconds: 0.18, type: 'sine', gain: 0.5 });
      tone({ freq: 1320, seconds: 0.22, type: 'sine', gain: 0.4, delay: 0.05 });
      break;
    case 'gameover':
      [392, 330, 262, 196].forEach((freq, i) => {
        tone({ freq, seconds: 0.22, type: 'triangle', gain: 0.4, delay: i * 0.16 });
      });
      break;
    case 'click':
      tone({ freq: 1200, seconds: 0.04, type: 'square', gain: 0.25 });
      break;
    default:
      break;
  }
}
