// Desktop wallpaper camera director for Atlantis.
// Provides 5 curated golden-hour viewpoints with centered landmarks,
// gentle hover/orbit breathing motion, and clean TAA-reset cross-fade transitions.

const ENTRANCE_SECONDS = 4.6;
const FADE_IN_SECONDS = 2.0;
const HOLD_SECONDS = 32;
const FADE_OUT_SECONDS = 0.85;
const FADE_BACK_SECONDS = 1.25;

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smoothstep = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - (1 - t) ** 3;

export const SHOTS = [
  // 0: Iconic elevated three-quarter view over the stepped crystal podium, lotus, domes & spiral towers
  { id: 'crystal-podium', cam: [118, 128, 282, 0, 52, 0], orbitRad: 0.065, bob: 2.2, glideDist: 28 },
  // 1: Lush flowering garden quarter looking through domes and towers toward the master crystal
  { id: 'garden-sanctuary', cam: [215, 34, 285, 0, 22, 0], orbitRad: 0.035, bob: 1.0, glideDist: 16 },
  // 2: High sweeping aerial of the entire concentric marble city, harbour and limestone mountains
  { id: 'hero-aerial', cam: [90, 262, 770, 0, 20, 0], orbitRad: 0.055, bob: 4.0, glideDist: 55 },
  // 3: Symmetrical low approach along the grand south marble causeway toward the crystal lotus
  { id: 'axis-approach', cam: [0, 15, 258, 0, 48, 0], orbitRad: 0.018, bob: 0.65, glideDist: 18 },
  // 4: Water-level mirror canal lined with flowering bougainvillea, marble quays and crystal towers
  { id: 'canal-mirror', cam: [241, 8.5, 42, 164, 14, 76], orbitRad: 0.012, bob: 0.32, glideDist: 7 },
];

export class Director {
  constructor({ entrance = true, shot = 0, onShotChange } = {}) {
    this.current = ((shot % SHOTS.length) + SHOTS.length) % SHOTS.length;
    this.entranceTime = entrance ? 0 : ENTRANCE_SECONDS;
    this.holdTime = 0;
    this.transition = null;
    this.onShotChange = onShotChange;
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
    this.transition = { to: target, phase: 'out', time: 0 };
    this.holdTime = 0;
    if (this.onShotChange) this.onShotChange(target);
  }

  _poseFor(shotIdx, time, glideFrac = 0) {
    const s = SHOTS[shotIdx];
    const [px, py, pz, tx, ty, tz] = s.cam;
    const ox = px - tx;
    const oz = pz - tz;
    const ang = Math.sin(time * 0.065) * s.orbitRad;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const rx = ox * ca - oz * sa;
    const rz = ox * sa + oz * ca;

    const hLen = Math.hypot(rx, rz) || 1;
    const pull = glideFrac * s.glideDist;
    const cx = tx + rx + (rx / hLen) * pull;
    const cy = py + Math.sin(time * 0.16 + 0.5) * s.bob + pull * 0.12;
    const cz = tz + rz + (rz / hLen) * pull;
    return [cx, cy, cz, tx, ty, tz];
  }

  update(dt, time) {
    let fade = 1;
    let glideFrac = 0;
    let resetHistory = false;

    if (this.entranceTime < ENTRANCE_SECONDS) {
      this.entranceTime = Math.min(ENTRANCE_SECONDS, this.entranceTime + dt);
      const u = clamp01(this.entranceTime / ENTRANCE_SECONDS);
      glideFrac = 1 - easeOut(u);
      fade = smoothstep(clamp01(this.entranceTime / FADE_IN_SECONDS));
    } else if (this.transition) {
      this.transition.time += dt;
      if (this.transition.phase === 'out') {
        const u = clamp01(this.transition.time / FADE_OUT_SECONDS);
        fade = 1 - smoothstep(u);
        glideFrac = -u * 0.35;
        if (u >= 1) {
          this.current = this.transition.to;
          this.transition.phase = 'in';
          this.transition.time = 0;
          resetHistory = true;
        }
      } else {
        const u = clamp01(this.transition.time / FADE_BACK_SECONDS);
        fade = smoothstep(u);
        glideFrac = (1 - easeOut(u)) * 0.5;
        if (u >= 1) {
          this.transition = null;
        }
      }
    } else {
      this.holdTime += dt;
      if (this.holdTime >= HOLD_SECONDS) {
        this.cut();
      }
    }

    return {
      cam: this._poseFor(this.current, time, glideFrac),
      fade,
      resetHistory,
    };
  }
}
