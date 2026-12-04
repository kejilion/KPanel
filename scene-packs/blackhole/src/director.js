// Smooth orbital camera and optical regime director for Event Horizon.

const ENTRANCE_SECONDS = 4.2;
const FADE_IN_SECONDS = 2.0;
const HOLD_SECONDS = 30;
const TRANSITION_SECONDS = 6.5;

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smoothstep = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - (1 - t) ** 3;
const lerp = (a, b, t) => a + (b - a) * t;

export const SHOTS = [
  {
    id: 'gargantua',
    radius: 0.138,
    incl: 1.44,
    roll: 0.20,
    inner: 2.0,
    outer: 9.8,
    temp: 4400,
    gain: 1.35,
    opac: 0.90,
    dopp: 0.65,
    beam: 2.4,
    speed: 1.15,
    wind: 7.5,
    contr: 2.5,
    expo: 0.95,
    skyYaw: 0.0,
  },
  {
    id: 'quasar',
    radius: 0.125,
    incl: 1.06,
    roll: -0.28,
    inner: 2.15,
    outer: 10.8,
    temp: 16000,
    gain: 1.18,
    opac: 0.84,
    dopp: 0.90,
    beam: 2.9,
    speed: 1.35,
    wind: 8.8,
    contr: 2.7,
    expo: 0.92,
    skyYaw: 1.5,
  },
  {
    id: 'm87-ring',
    radius: 0.118,
    incl: 0.56,
    roll: 0.14,
    inner: 2.3,
    outer: 8.4,
    temp: 3600,
    gain: 1.48,
    opac: 0.92,
    dopp: 0.55,
    beam: 2.2,
    speed: 0.95,
    wind: 6.8,
    contr: 2.4,
    expo: 0.96,
    skyYaw: 2.9,
  },
  {
    id: 'event-horizon',
    radius: 0.182,
    incl: 1.49,
    roll: -0.15,
    inner: 1.85,
    outer: 10.2,
    temp: 5000,
    gain: 1.32,
    opac: 0.92,
    dopp: 0.76,
    beam: 2.6,
    speed: 1.05,
    wind: 8.0,
    contr: 2.6,
    expo: 0.95,
    skyYaw: 4.3,
  },
];

const KEYS = ['radius', 'incl', 'roll', 'inner', 'outer', 'temp', 'gain', 'opac', 'dopp', 'beam', 'speed', 'wind', 'contr', 'expo', 'skyYaw'];

export class Director {
  constructor({ entrance = true, shot = 0, onShotChange } = {}) {
    this.current = ((shot % SHOTS.length) + SHOTS.length) % SHOTS.length;
    this.entranceTime = entrance ? 0 : ENTRANCE_SECONDS;
    this.holdTime = 0;
    this.transition = null;
    this.onShotChange = onShotChange;
    this.state = { ...SHOTS[this.current] };
  }

  get shotIndex() {
    return this.transition ? this.transition.to : this.current;
  }

  cut(index = (this.shotIndex + 1) % SHOTS.length) {
    if (this.entranceTime < ENTRANCE_SECONDS) {
      this.entranceTime = ENTRANCE_SECONDS;
    }
    const target = ((index % SHOTS.length) + SHOTS.length) % SHOTS.length;
    if (target === this.shotIndex) return;
    this.transition = { from: { ...this.state }, to: target, time: 0 };
    this.holdTime = 0;
    if (this.onShotChange) this.onShotChange(target);
  }

  update(dt, time) {
    let fade = 1;
    let radiusBoost = 1;

    if (this.entranceTime < ENTRANCE_SECONDS) {
      this.entranceTime = Math.min(ENTRANCE_SECONDS, this.entranceTime + dt);
      const u = clamp01(this.entranceTime / ENTRANCE_SECONDS);
      radiusBoost = lerp(0.84, 1.0, easeOut(u));
      fade = smoothstep(clamp01(this.entranceTime / FADE_IN_SECONDS));
      this.state = { ...SHOTS[this.current] };
    } else if (this.transition) {
      this.transition.time += dt;
      const u = clamp01(this.transition.time / TRANSITION_SECONDS);
      const k = smoothstep(u);
      const a = this.transition.from;
      const b = SHOTS[this.transition.to];
      const next = { id: b.id };
      for (const key of KEYS) next[key] = lerp(a[key], b[key], k);
      this.state = next;
      if (u >= 1) {
        this.current = this.transition.to;
        this.transition = null;
      }
    } else {
      this.state = { ...SHOTS[this.current] };
      this.holdTime += dt;
      if (this.holdTime >= HOLD_SECONDS) {
        this.cut();
      }
    }

    const inclIdle = Math.sin(time * 0.14) * 0.045;
    const rollIdle = Math.sin(time * 0.09 + 1.2) * 0.035;
    const skyDrift = time * 0.014;

    return {
      ...this.state,
      radius: this.state.radius * radiusBoost,
      incl: this.state.incl + inclIdle,
      roll: this.state.roll + rollIdle,
      skyYaw: this.state.skyYaw + skyDrift,
      fade,
    };
  }
}
