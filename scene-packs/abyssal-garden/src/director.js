// Desktop wallpaper camera director for Abyssal Garden.
// Handles smooth entrance fade, slow underwater breathing idle motion,
// and rock-safe exposure cross-fade transitions between curated viewpoints.

const ENTRANCE_SECONDS = 4.6;
const FADE_IN_SECONDS = 2.0;
const HOLD_SECONDS = 32;
const FADE_OUT_SECONDS = 0.9;
const FADE_BACK_SECONDS = 1.3;

const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const smoothstep = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - (1 - t) ** 3;

export const SHOTS = [
  { id: 'whale-fluke', poseIndex: 0, swayX: 0.75, swayY: 0.35, lookSway: 0.55 },
  { id: 'shipwreck', poseIndex: 1, swayX: 0.85, swayY: 0.4, lookSway: 0.7 },
  { id: 'kelp-canopy', poseIndex: 2, swayX: 0.7, swayY: 0.35, lookSway: 0.6 },
  { id: 'light-rays', poseIndex: 4, swayX: 0.8, swayY: 0.38, lookSway: 0.65 },
  { id: 'purple-grotto', poseIndex: 5, swayX: 0.75, swayY: 0.35, lookSway: 0.6 },
];

export class Director {
  constructor(poses, { entrance = true, shot = 0, onShotChange } = {}) {
    this.poses = poses;
    this.current = ((shot % SHOTS.length) + SHOTS.length) % SHOTS.length;
    this.entranceTime = entrance ? 0 : ENTRANCE_SECONDS;
    this.holdTime = 0;
    this.transition = null; // { to, phase: 'out'|'in', time }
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

  _poseFor(shotIdx, time, glide = 0) {
    const shot = SHOTS[shotIdx];
    const p = this.poses[shot.poseIndex];
    const dx = p[3] - p[0];
    const dy = p[4] - p[1];
    const dz = p[5] - p[2];
    const hLen = Math.hypot(dx, dz) || 1;
    const fx = dx / hLen;
    const fz = dz / hLen;
    const rx = -fz;
    const rz = fx;

    const sx = Math.sin(time * 0.21) * shot.swayX;
    const sy = Math.sin(time * 0.34 + 0.8) * shot.swayY;
    const lx = Math.sin(time * 0.17 + 1.4) * shot.lookSway;
    const ly = Math.cos(time * 0.23) * (shot.lookSway * 0.45);

    const cx = p[0] + rx * sx - fx * glide;
    const cy = Math.min(-1.6, p[1] + sy + glide * 0.16);
    const cz = p[2] + rz * sx - fz * glide;
    const tx = p[3] + rx * lx;
    const ty = p[4] + ly;
    const tz = p[5] + rz * lx;
    return [cx, cy, cz, tx, ty, tz];
  }

  update(dt, time) {
    let fade = 1;
    let glide = 0;

    if (this.entranceTime < ENTRANCE_SECONDS) {
      this.entranceTime = Math.min(ENTRANCE_SECONDS, this.entranceTime + dt);
      const u = clamp01(this.entranceTime / ENTRANCE_SECONDS);
      glide = (1 - easeOut(u)) * 1.9;
      fade = smoothstep(clamp01(this.entranceTime / FADE_IN_SECONDS));
    } else if (this.transition) {
      this.transition.time += dt;
      if (this.transition.phase === 'out') {
        const u = clamp01(this.transition.time / FADE_OUT_SECONDS);
        fade = 1 - smoothstep(u);
        glide = -u * 0.9;
        if (u >= 1) {
          this.current = this.transition.to;
          this.transition.phase = 'in';
          this.transition.time = 0;
        }
      } else {
        const u = clamp01(this.transition.time / FADE_BACK_SECONDS);
        fade = smoothstep(u);
        glide = (1 - easeOut(u)) * 1.3;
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

    const cam = this._poseFor(this.current, time, glide);
    return { cam, fade };
  }
}
