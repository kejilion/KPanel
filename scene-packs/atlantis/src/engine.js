// Atlantis WebGPU procedural world & renderer, adapted for KPanel desktop scene packs.
// Original project: https://github.com/Noniv/atlantis (MIT License).
// Non-essential interactive controls, audio synthesis, localStorage and menu UI are omitted.

export async function startAtlantis({ canvas, params, director, cameraIds, onProgress, onReady, onError, onHostCommand }) {
  const yieldTick = () => new Promise((r) => setTimeout(r, 0));

  // ---- math ----
// maths, random numbers, noise and the mesh builder
const { sin, cos, tan, atan2, sqrt, abs, min, max, floor, ceil, round, PI, hypot, exp, pow, asin } = Math;
const TAU = PI * 2, DEG = PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// seeded RNG (mulberry32): fixed seeds, so every run builds the same city
const RNG = (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const h2 = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
const vnoise = (x, y) => {
  const xi = floor(x), yi = floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(h2(xi, yi), h2(xi + 1, yi), a), mix(h2(xi, yi + 1), h2(xi + 1, yi + 1), a), b);
};
const fbm = (x, y, o) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); const t = x * 1.6 + y * 1.2 + 17.1; y = y * 1.6 - x * 1.2 + 9.7; x = t; a *= 0.5; } return s / (1 - a * 2); };
// ridged noise for mountains: sharp crests, smooth valleys
const ridge = (x, y, o) => { let s = 0, a = 0.5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - abs(2 * vnoise(x, y) - 1); n *= n * w; w = clamp(n * 2, 0, 1); s += a * n; const t = x * 1.6 + y * 1.2 + 31.7; y = y * 1.6 - x * 1.2 + 5.3; x = t; a *= 0.5; } return s; };

// quaternions (x, y, z, w); load time only
const qAxis = (x, y, z, a) => { const s = sin(a / 2) / hypot(x, y, z); return [x * s, y * s, z * s, cos(a / 2)]; };
const qYaw = (a) => [0, sin(a / 2), 0, cos(a / 2)];
const qMul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
// quaternion turning the unit axes into the orthonormal right-handed basis x, y, z
const qBasis = (x, y, z) => {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
};
const vnorm = (v) => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// mesh builder
// vertex, 20 bytes: position (3 floats), normal + baked occlusion (4 snorm8), material id + 3 params (4 unorm8).
// build() winds triangles to match their vertex normals.
class MB {
  constructor(cap = 4096) {
    this.vb = new ArrayBuffer(cap * 20); this.f = new Float32Array(this.vb); this.b = new Uint8Array(this.vb); this.sb = new Int8Array(this.vb);
    this.ib = new Uint32Array(cap * 3); this.nv = 0; this.ni = 0;
    this.mat = 0; this.ao = 1; this.ea = 0; this.eb = 0; this.ec = 0; // material, occlusion, parameters
    this.fr = null; // optional frame [ox, oy, oz, yaw-cos, yaw-sin, scale] applied to everything added
  }
  v(x, y, z, nx, ny, nz, ao = this.ao) {
    if (this.nv * 20 >= this.vb.byteLength) { const n = new ArrayBuffer(this.vb.byteLength * 2); new Uint8Array(n).set(this.b); this.vb = n; this.f = new Float32Array(n); this.b = new Uint8Array(n); this.sb = new Int8Array(n); }
    const fr = this.fr;
    if (fr) { const c = fr[3], s = fr[4], k = fr[5], X = x * k, Z = z * k; x = fr[0] + X * c + Z * s; y = fr[1] + y * k; z = fr[2] - X * s + Z * c; const NX = nx; nx = NX * c + nz * s; nz = -NX * s + nz * c; }
    const i = this.nv++, o = i * 5, q = i * 20, l = 127 / (hypot(nx, ny, nz) || 1);
    this.f[o] = x; this.f[o + 1] = y; this.f[o + 2] = z;
    this.sb[q + 12] = round(nx * l); this.sb[q + 13] = round(ny * l); this.sb[q + 14] = round(nz * l); this.sb[q + 15] = round(clamp(ao, 0, 1) * 127);
    this.b[q + 16] = this.mat; this.b[q + 17] = this.ea; this.b[q + 18] = this.eb; this.b[q + 19] = this.ec;
    return i;
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.ib.length) { const n = new Uint32Array(this.ib.length * 2); n.set(this.ib); this.ib = n; }
    this.ib[this.ni++] = a; this.ib[this.ni++] = b; this.ib[this.ni++] = c;
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // flat polygon fan (convex or star-shaped around its first point) with normal n
  poly(pts, n, ao) { const i0 = this.nv; for (const p of pts) this.v(p[0], p[1], p[2], n[0], n[1], n[2], ao); for (let i = 1; i < pts.length - 1; i++) this.tri(i0, i0 + i, i0 + i + 1); }
  // surface of revolution around y at (cx, cz). prof = [[r, y, mat?], ...] runs up the outside; corners sharper than
  // `crease` stay sharp. o: seg, a0, a1 (angles, or functions of r), flat (facets), ao(r, y), cx, cy, cz, crease (degrees)
  lathe(prof, o = {}) {
    const seg = o.seg || 24, cx = o.cx || 0, cy = o.cy || 0, cz = o.cz || 0, cr = cos((o.crease || 50) * DEG), n = prof.length;
    const A0 = typeof o.a0 === 'function' ? o.a0 : () => o.a0 || 0, A1 = typeof o.a1 === 'function' ? o.a1 : () => (o.a1 === undefined ? TAU : o.a1);
    const sn = []; // segment normals in the (r, y) plane
    for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = hypot(dr, dy) || 1; sn.push([dy / l, -dr / l]); }
    const m0 = this.mat;
    for (let i = 0; i < n - 1; i++) {
      if (prof[i][0] === prof[i + 1][0] && prof[i][1] === prof[i + 1][1]) continue;
      if (prof[i][2] !== undefined) this.mat = prof[i][2];
      const en = (j, k) => { const a = sn[i], b = sn[k]; if (k < 0 || k >= n - 1 || a[0] * b[0] + a[1] * b[1] < cr) return a; const x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y) || 1; return [x / l, y / l]; };
      // o.up: segments of that material are steps drawn as ramps, shaded as level treads and marked for the shader
      const up = o.up === this.mat, n0 = up ? [0, 1] : en(i, i - 1), n1 = up ? [0, 1] : en(i + 1, i + 1), p0 = prof[i], p1 = prof[i + 1], eb0 = this.eb;
      if (up) this.eb = 255;
      const ring = (p, nn, s, flatA) => {
        const a0 = A0(p[0]), a1 = A1(p[0]), a = a0 + (a1 - a0) * s / seg, c = cos(a), sa = sin(a), fa = flatA === undefined ? a : flatA, fc = cos(fa), fs = sin(fa);
        return this.v(cx + p[0] * c, cy + p[1], cz + p[0] * sa, nn[0] * fc, nn[1], nn[0] * fs, o.ao ? o.ao(p[0], p[1]) : this.ao);
      };
      if (o.flat) {
        for (let s = 0; s < seg; s++) {
          const am = A0(p0[0]) + (A1(p0[0]) - A0(p0[0])) * (s + 0.5) / seg, k = cos(PI / seg), f0 = [sn[i][0], sn[i][1] * k], l = hypot(f0[0], f0[1]), fn = [f0[0] / l, f0[1] / l];
          this.quad(ring(p0, fn, s, am), ring(p0, fn, s + 1, am), ring(p1, fn, s + 1, am), ring(p1, fn, s, am));
        }
      } else {
        let a = ring(p0, n0, 0), b = ring(p1, n1, 0);
        for (let s = 1; s <= seg; s++) { const c = ring(p0, n0, s), d = ring(p1, n1, s); this.quad(a, c, d, b); a = c; b = d; }
      }
      this.eb = eb0;
    }
    this.mat = m0;
  }
  // box with chamfered edges (bv) that shade round; bot=false leaves out the bottom
  box(x0, y0, z0, x1, y1, z1, bv = 0, bot = true) {
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], h = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], id = [];
    bv = min(bv, h[0] * 0.49, h[1] * 0.49, h[2] * 0.49);
    // 24 vertices: each face's four corners pulled in by the chamfer
    for (let a = 0; a < 3; a++) for (let s = -1; s <= 1; s += 2) for (let u = -1; u <= 1; u += 2) for (let w = -1; w <= 1; w += 2) {
      const p = [0, 0, 0], n = [0, 0, 0], b = (a + 1) % 3, d = (a + 2) % 3;
      p[a] = c[a] + s * h[a]; p[b] = c[b] + u * (h[b] - bv); p[d] = c[d] + w * (h[d] - bv); n[a] = s;
      id.push(this.v(p[0], p[1], p[2], n[0], n[1], n[2]));
    }
    const F = (a, s, u, w) => id[a * 8 + (s > 0 ? 4 : 0) + (u > 0 ? 2 : 0) + (w > 0 ? 1 : 0)];
    for (let a = 0; a < 3; a++) for (let s = -1; s <= 1; s += 2) { if (a === 1 && s < 0 && !bot) continue; this.quad(F(a, s, -1, -1), F(a, s, 1, -1), F(a, s, 1, 1), F(a, s, -1, 1)); }
    if (bv > 0) {
      // edges between faces (a, s) and (b, t)
      for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; for (let s = -1; s <= 1; s += 2) for (let t = -1; t <= 1; t += 2) {
        this.quad(F(a, s, t, -1), F(a, s, t, 1), F(b, t, 1, s), F(b, t, -1, s));
      } }
      for (let s = -1; s <= 1; s += 2) for (let t = -1; t <= 1; t += 2) for (let r = -1; r <= 1; r += 2) this.tri(F(0, s, t, r), F(1, t, r, s), F(2, r, s, t));
    }
  }
  // tube along [[x,y,z,radius], ...] (trunks, branches, rails), capped with a cone
  tube(pts, sides, capEnd = true) {
    let up = [0.13, 0.97, 0.2], prev = null;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], a = pts[max(i - 1, 0)], b = pts[min(i + 1, pts.length - 1)], t = vnorm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      const x = vnorm(vcross(up, t)), y = vcross(t, x), ring = this.nv; up = y;
      for (let s = 0; s <= sides; s++) { const an = s / sides * TAU, c = cos(an), sn = sin(an), nx = x[0] * c + y[0] * sn, ny = x[1] * c + y[1] * sn, nz = x[2] * c + y[2] * sn; this.ec = round(s / sides * 255); this.v(p[0] + nx * p[3], p[1] + ny * p[3], p[2] + nz * p[3], nx, ny, nz); }
      if (prev !== null) for (let s = 0; s < sides; s++) this.quad(prev + s, prev + s + 1, ring + s + 1, ring + s);
      prev = ring;
    }
    if (capEnd) { const p = pts[pts.length - 1], a = pts[pts.length - 2], t = vnorm([p[0] - a[0], p[1] - a[1], p[2] - a[2]]), tip = this.v(p[0] + t[0] * p[3], p[1] + t[1] * p[3], p[2] + t[2] * p[3], t[0], t[1], t[2]); for (let s = 0; s < sides; s++) this.tri(prev + s, prev + s + 1, tip); }
    this.ec = 0;
  }
  // leaf card at c spanned by half-axes r and u; n is the canopy's shading normal
  card(c, r, u, n, ao) {
    const m = this.eb, w = this.ec;
    const P = (sx, sy, a, b) => { this.ea = a; this.eb = b; return this.v(c[0] + r[0] * sx + u[0] * sy, c[1] + r[1] * sx + u[1] * sy, c[2] + r[2] * sx + u[2] * sy, n[0], n[1], n[2], ao); };
    this.ec = w; const a = P(-1, -1, 0, 255), b = P(1, -1, 255, 255), d = P(1, 1, 255, 0), e = P(-1, 1, 0, 0);
    this.ea = 0; this.eb = m; this.quad(a, b, d, e);
  }
  // append mesh m placed by [x, y, z, yaw, scale]
  add(m, x = 0, y = 0, z = 0, yaw = 0, k = 1) {
    const c = cos(yaw), s = sin(yaw), i0 = this.nv, f = new Float32Array(m.vb), sb = new Int8Array(m.vb), b = new Uint8Array(m.vb), sm = this.mat, sa = this.ea, sB = this.eb, sc = this.ec, fr = this.fr; this.fr = null;
    for (let i = 0; i < m.nv; i++) {
      const o = i * 5, q = i * 20, X = f[o] * k, Z = f[o + 2] * k, nx = sb[q + 12], nz = sb[q + 14];
      this.mat = b[q + 16]; this.ea = b[q + 17]; this.eb = b[q + 18]; this.ec = b[q + 19];
      this.v(x + X * c + Z * s, y + f[o + 1] * k, z - X * s + Z * c, nx * c + nz * s, sb[q + 13], -nx * s + nz * c, sb[q + 15] / 127);
    }
    for (let i = 0; i < m.ib.length; i += 3) this.tri(i0 + m.ib[i], i0 + m.ib[i + 1], i0 + m.ib[i + 2]);
    this.mat = sm; this.ea = sa; this.eb = sB; this.ec = sc; this.fr = fr;
  }
  // finished mesh { vb, ib, nv, rad }: triangles facing against their normals are flipped; rad = bounding radius
  build() {
    const f = this.f, sb = this.sb, ib = this.ib.slice(0, this.ni); let rad = 0;
    for (let i = 0; i < this.ni; i += 3) {
      const a = ib[i] * 5, b = ib[i + 1] * 5, c = ib[i + 2] * 5;
      const ux = f[b] - f[a], uy = f[b + 1] - f[a + 1], uz = f[b + 2] - f[a + 2], vx = f[c] - f[a], vy = f[c + 1] - f[a + 1], vz = f[c + 2] - f[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A = a * 4 + 12, B = b * 4 + 12, C = c * 4 + 12;
      if (nx * (sb[A] + sb[B] + sb[C]) + ny * (sb[A + 1] + sb[B + 1] + sb[C + 1]) + nz * (sb[A + 2] + sb[B + 2] + sb[C + 2]) < 0) { const t = ib[i + 1]; ib[i + 1] = ib[i + 2]; ib[i + 2] = t; }
    }
    for (let i = 0; i < this.nv * 5; i += 5) rad = max(rad, f[i] * f[i] + f[i + 1] * f[i + 1] + f[i + 2] * f[i + 2]);
    return { vb: this.vb.slice(0, this.nv * 20), ib, nv: this.nv, rad: sqrt(rad) };
  }
}


  // ---- quality & WebGPU adapter (no localStorage) ----
  const QP = params;
  const AUTO = false;
  const mob = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
  const mem = navigator.deviceMemory;

  if (!navigator.gpu) {
    onError('webgpu_unavailable');
    return;
  }
  let adapter = null;
  for (const p of QP.get('gpu') === 'low' ? ['low-power'] : ['high-performance', '', 'low-power']) {
    adapter ||= await navigator.gpu.requestAdapter(p ? { powerPreference: p } : {}).catch(() => null);
  }
  if (!adapter || !adapter.features.has('indirect-first-instance')) {
    onError('webgpu_unavailable');
    return;
  }
  const IGPU = adapter.info?.vendor === 'intel' && !/hp/.test(adapter.info?.architecture || '');
  let LV = mob ? (mem > 7 ? 1 : 2) : (mem && mem <= 4) || IGPU ? 2 : 0;
  if (QP.has('lv')) LV = clamp(+QP.get('lv') | 0, 0, 2);

  const QL = (h, m, l) => (LV > 1 ? l : LV ? m : h);
  const SHN = QL([2048, 8192, 4096, 2048], [1024, 4096, 2048, 1024], [0, 4096, 2048, 1024]);
  const SH32 = LV < 2;
  const CASC = SHN[0];
  const LODK = QL(1, 1.3, 2);
  const LEAFK = QL(1, 1, 0.74);
  const LEAFT = QL(0, 0, 0.1);
  const INV = LV > 1 ? '@invariant ' : '';
  const SEAK = QL(1, 1, 2);
  const LEAFPX = QL(512, 512, 256);
  const NOISEPX = QL(1024, 1024, 512);
  const MAPPX = QL(2048, 2048, 1024);
  const TOPPX = QL(2048, 1024, 1024);
  const WAVEPX = QL(512, 512, 128);
  const TOPL = Math.log2(2048 / TOPPX);
  const MIRROR = LV < 2;
  const SSAO = LV < 2;
  const SHAFTS = LV < 2;
  const POLISH = LV < 2;
  const NBLOOM = QL(6, 6, 4);
  const SSRN = QL(22, 14, 14);

  // ---- layout ----
// world layout: shared by the meshes, the planting and the shaders
// metres, +Y up, city centre at the origin, +Z south (harbour), -Z north (mountains); x = r cos t, z = r sin t
const WATER = 6.5, LAND = 10, POD_Y = 40, TIP_Y = 145;
const PULSE = 12; // seconds between beats of the city's energy pulse
const SEA_GROW = 1.034; // each sea ring this much wider than the last (meshSea, and the swell's fade in the shader)
const SUN = vnorm([-0.91, 0.171, -0.33]); // towards the sun: 10 degrees up, west-north-west (golden hour)
const SPOKES = [0, 1, 2, 3, 4, 5].map((k) => PI / 2 + k * PI / 3); // south first
const TOWERS = [0, 1, 2, 3, 4, 5].map((k) => k * PI / 3); // east first
const TOWER_R = 190, SPOKE_W = 7; // tower distance from centre; half width of a spoke
const PT = [[58, 40], [70.5, 30], [85, 20]]; // podium tiers: outer radius, top height
const angd = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const bump = (x) => (abs(x) < 1 ? cos(x * PI / 2) ** 2 : 0);
// mountains: an arc from north-north-west to east-north-east; the west stays open sea so no ridge hides the low sun
const northOf = (x, z) => { const az = atan2(x, -z) / DEG; return sstep(-52, -30, az) * (1 - sstep(62, 88, az)); };
// every ring radius wobbles by a few percent
const wob = (t) => 0.036 * sin(2 * t + 0.7) + 0.024 * sin(3 * t + 2.1) + 0.013 * sin(5 * t + 4.0) + 0.006 * sin(11 * t + 1.3);
// each tower on an island in a round bay of the middle canal; the east bay is a wide lagoon
const bays = (t) => { let b = 0; for (let k = 0; k < 6; k++) b = max(b, (k ? 46 + 5 * sin(k * 2.4) : 66) * bump(angd(t, TOWERS[k]) / ((k ? 10.5 : 17) * DEG)) ** (k ? 0.8 : 0.6)); return b; };
// garden channel through the garden quarter, opening into a basin on the south spoke
const chw = (t) => 9 + 3 * sin(7 * t + 1) + 2 * sin(13 * t + 2) + 25 * bump(angd(t, PI / 2) / (10 * DEG));
// ring boundaries, centre outwards
const RB = {
  moat: (t) => 125 * (1 + 0.5 * wob(t)), // moat | civic ring
  civ: (t) => 215 * (1 + wob(t)) - bays(t), // civic ring | middle canal
  mid: (t) => 250 * (1 + wob(t)) + 40 * bump(angd(t, 12 * DEG) / (21 * DEG)), // middle canal | garden quarter
  chi: (t) => 311 * (1 + 1.2 * wob(t)) - chw(t) / 2, // garden quarter | channel
  cho: (t) => 311 * (1 + 1.2 * wob(t)) + chw(t) / 2,
  gar: (t) => 380 * (1 + wob(t)) - 5 * sin(4 * t + 1), // garden quarter | outer canal
  out: (t) => 415 * (1 + wob(t)) + 7 * sin(3 * t + 2.5) + 5, // outer canal | outer shelf
};
// 0 podium, 1 moat, 2 civic ring, 3 middle canal, 4 garden (inner), 5 channel, 6 garden (outer), 7 outer canal, 8 beyond
const zoneOf = (x, z) => { const r = hypot(x, z), t = atan2(z, x); return r < 85 ? 0 : r < RB.moat(t) ? 1 : r < RB.civ(t) ? 2 : r < RB.mid(t) ? 3 : r < RB.chi(t) ? 4 : r < RB.cho(t) ? 5 : r < RB.gar(t) ? 6 : r < RB.out(t) ? 7 : 8; };
// distance to the nearest spoke's centre line
const spokeLat = (x, z) => { const r = hypot(x, z), t = atan2(z, x); let d = 1e9; for (const s of SPOKES) { const a = angd(t, s); if (abs(a) < PI / 2) d = min(d, abs(r * sin(a))); } return d; };
// distance to the nearest water edge in the city (negative on water)
const edgeDist = (x, z) => {
  const r = hypot(x, z), t = atan2(z, x);
  return min(RB.civ(t) - r, r - RB.moat(t)) > 0 ? min(RB.civ(t) - r, r - RB.moat(t))
    : min(RB.chi(t) - r, r - RB.mid(t)) > 0 ? min(RB.chi(t) - r, r - RB.mid(t))
      : min(RB.gar(t) - r, r - RB.cho(t)) > 0 ? min(RB.gar(t) - r, r - RB.cho(t)) : r > RB.out(t) ? r - RB.out(t) : -1;
};

// terrain beyond the outer canal
// coast about 900 m out, with capes and coves; the harbour is a bay cut into the south side
const HARB_R = 452, WQ = [-852, 146]; // land's end at the harbour; centre of the west quay's bastion
const coastR = (t) => {
  const c = 900 + 90 * sin(3 * t + 1.9) + 60 * sin(5 * t + 0.4) + 40 * sin(9 * t + 2.2) + 22 * sin(17 * t + 5.1);
  const hb = sstep(64 * DEG, 42 * DEG, abs(angd(t, PI / 2)));
  return mix(c, HARB_R, hb) + 2600 * northOf(cos(t), sin(t));
};
// tabulated coastR, for the many lookups in coastD
const CTN = 4096, CTAB = new Float32Array(CTN + 1); for (let i = 0; i <= CTN; i++) CTAB[i] = coastR(i / CTN * TAU);
const coastT = (t) => { let u = t / TAU; u = (u - floor(u)) * CTN; const i = min(u | 0, CTN - 1); return CTAB[i] + (CTAB[i + 1] - CTAB[i]) * (u - i); };
const CD = [0.25, 0.5, 1, 1.75, 2.75, 4, 6, 9, 13, 18, 24].flatMap((d) => [d * DEG, -d * DEG]), CDC = CD.map((d) => cos(d));
// signed distance to the coast (positive on land) in any direction, so the land slopes down where the coast
// runs towards the centre instead of ending in a wall
const coastD = (r, t, rc) => {
  let d2 = (rc - r) ** 2;
  for (let i = 0; i < CD.length; i++) { const R = coastT(t + CD[i]), q = r * r + R * R - 2 * r * R * CDC[i]; if (q < d2) d2 = q; }
  return (rc > r ? 1 : -1) * sqrt(d2);
};
// the river: from the foothills to the outer canal, meeting it north-north-east
const riverX = (z) => 112 + sstep(-430, -620, z) * (150 * sin(z / 140) + 60 * sin(z / 53 + 1)) + (z + 400) * -0.12;
// land before the river and the sea shape it: shelf, terraced fields, mountains
const landH = (x, z, r, ro, rc, north, dC) => {
  const und = (fbm(x / 260 + 3, z / 260 + 7, 4) - 0.5) * 2;
  // the shelf: rolls gently, tilts down to the coast, rises towards the northern mountains
  const k = sstep(0, 1, (r - ro) / 240);
  let h = LAND + k * (und * 7 + 3.5 - 5.5 * sstep(0, 1, (r - ro) / (rc - ro)) * (1 - north)) + north * sstep(520, 1000, r) * 34 * sstep(20, 420, dC);
  // terraced fields along the contours of gentle slopes
  const terr = sstep(40, 120, r - ro) * (1 - sstep(700, 1000, r) * north);
  const st = h / 1.5, sf = st - floor(st); h = mix(h, (floor(st) + sstep(0.72, 0.96, sf)) * 1.5, terr * 0.85);
  // mountains: ridged limestone falling to the sea over a kilometre or more; crags only where a patchy noise allows
  const ms = sstep(40, 1300, dC), mk = north * sstep(1250, 2700, r) * (0.75 + 0.5 * fbm(x / 900 + 9, z / 900 + 2, 2)) * ms * (0.3 + 0.7 * ms);
  if (mk > 0) {
    let m = ridge(x / 720 + 5.2, z / 720 + 1.7, 7) * 620 + (ridge(x / 150 + 2, z / 150 + 9, 4) - 0.3) * 60 + fbm(x / 60, z / 60, 3) * 18;
    // limestone beds ~90 m apart weathered into face-bench-face steps; they dip across the range and show only in parts
    const cb = fbm(x / 340 + 3.3, z / 340 + 8.1, 2), dip = 150 * (fbm(x / 520 + 1.9, z / 520 + 6.4, 2) - 0.5) + 30 * (fbm(x / 95 + 4.4, z / 95 + 0.7, 2) - 0.5);
    const k = (m + dip) / 92, bench = (floor(k) + sstep(0.22, 0.6, k - floor(k))) * 92 - dip;
    m = mix(m, bench, 0.85 * sstep(0.4, 0.62, cb) * sstep(70, 170, m)) * 0.86;
    h += mk * m;
  }
  return h;
};
const landRaw = (x, z) => { const r = hypot(x, z), t = atan2(z, x), rc = coastR(t); return landH(x, z, r, RB.out(t), rc, northOf(x, z), coastD(r, t, rc)); };
// river water level every 3 m north from z = -350 (inside the outer canal): traced up from the mouth to where the
// mountain steepens (the source), then back down, never rising, so the water always lies below its valley
const RIV_Z0 = -350, RIV_DZ = 3, RIV_N = 650;
let RIV = null;
const river = () => {
  if (RIV) return RIV;
  const y = new Float32Array(RIV_N + 1), b = new Float32Array(RIV_N + 1);
  for (let i = 0; i <= RIV_N; i++) { const z = RIV_Z0 - i * RIV_DZ, x = riverX(z); b[i] = min(landRaw(x - 9, z), landRaw(x, z), landRaw(x + 9, z)); }
  let head = 12, hi = -1e9;
  for (let i = 12; i <= RIV_N; i++) { if (b[i] > hi) { hi = b[i]; head = i; } if (b[i] < hi - 40 || b[i] > 150) break; }
  y[head] = b[head] - 0.8;
  for (let i = head - 1; i >= 0; i--) y[i] = max(WATER, min(y[i + 1], b[i] - 0.8, WATER + max(0, i * RIV_DZ - 100) * 0.06));
  for (let k = 0; k < 2; k++) { let p = y[0]; for (let i = 1; i < head; i++) { const c = y[i]; y[i] = (p + 2 * c + y[i + 1]) / 4; p = c; } }
  for (let i = head + 1; i <= RIV_N; i++) y[i] = y[head];
  return (RIV = { y, head, zh: RIV_Z0 - head * RIV_DZ });
};
const riverLevel = (z) => { const R = river(), u = clamp((RIV_Z0 - z) / RIV_DZ, 0, RIV_N - 1e-3), i = u | 0; return R.y[i] + (R.y[i + 1] - R.y[i]) * (u - i); };
// harbour quay section (city.js): top terrace, flight, landing, flight, lower landing
const QUAY_END = 43 * DEG + 3e-4; // half the angle the quays span around due south
const quayY = (r) => (r < 454 ? 10 : r < 461.2 ? mix(10, 5.68, (r - 454) / 7.2) : r < 472 ? 5.68 : r < 479.2 ? mix(5.68, 1.36, (r - 472) / 7.2) : 1.36);
// distance to the river's centre line (1e9 where there is none)
const riverDist = (x, z) => { if (z > RIV_Z0 || z < river().zh) return 1e9; const xr = riverX(z); return abs(x - xr) / hypot(riverX(z - 1) - xr, 1); };
// river mouth: its centre line on the outer canal's outer edge. The quay is open RIV_GAP m either side (meshCityGround),
// under a one-arched bridge (city.js). RIV_SHELF: how far the river's low banks reach from its centre line.
const RIV_GAP = 8.4, RIV_SHELF = 12;
const RIV_MOUTH = (() => { let a = -440, b = RIV_Z0; for (let i = 0; i < 40; i++) { const z = (a + b) / 2, x = riverX(z); if (hypot(x, z) > RB.out(atan2(z, x))) a = z; else b = z; } const x = riverX(a); return { x, z: a, t: atan2(a, x), r: hypot(x, a) }; })();
// height of the land (and sea bed) outside the outer canal
const terrainH = (x, z) => {
  const r = hypot(x, z), t = atan2(z, x), ro = RB.out(t), rc = coastR(t), north = northOf(x, z), d = coastD(r, t, rc);
  let h = landH(x, z, r, ro, rc, north, d);
  // river valley: a 9 m bed, a slope, a low shelf of gravel and grass, then a V cut into higher ground; a levee where
  // the land falls away. Banks wander a metre or two (not at the mouth, under the quay).
  const rd = riverDist(x, z);
  if (rd < 420) {
    const L = riverLevel(z), q = rd + (fbm(x / 23 + 7.7, z / 23 + 3.1, 2) - 0.5) * 3.2 * sstep(RIV_MOUTH.z - 4, RIV_MOUTH.z - 40, z);
    // over its last 30 m the bed sinks to the canal's floor, so the waters meet at one depth and colour
    const dp = mix(1.6, WATER - FLOOR_Y.out, sstep(RIV_MOUTH.z - 30, RIV_MOUTH.z - 2, z));
    const g = q < 4.5 ? L - dp : q < 8 ? L - dp + (q - 4.5) * (dp / 3.5) : q < RIV_SHELF ? L + (q - 8) * 0.14 : clamp(h, L + 0.56 - (q - RIV_SHELF) * 0.5, L + 0.56 + (q - RIV_SHELF) * 0.5);
    h = mix(h, g, sstep(RIV.zh, RIV.zh + 30, z));
  }
  // level ground under the harbour's quays and halls
  h = mix(h, LAND - 0.06 * sstep(439, 443, r), sstep(47 * DEG, 43 * DEG, abs(angd(t, PI / 2))) * (1 - sstep(452, 470, r)));
  // coast: cliffs or shelving beaches, then the sea bed
  const cw = 24 + 70 * sstep(0.35, 0.7, fbm(t * 6 + 4, 1.5, 2)), harbour = abs(angd(t, PI / 2)) < 41 * DEG;
  const sea = -1.2 - min(60, max(0, -d) * 0.035) - 4 * sstep(0, 60, -d) + (fbm(x / 23, z / 23, 3) - 0.5) * 2.2 * sstep(0, 30, -d);
  h = mix(sea, h, sstep(-cw * (harbour ? 0.05 : 0.5), cw * (harbour ? 0.2 : 0.5), d));
  // beside the quays' ends the ground takes their section and eases into the shore over ~60 m (outside only: this
  // coarse grid would poke through their landings)
  if (r > 440 && r < 487) { const a = abs(angd(t, PI / 2)), w = sstep(52 * DEG, 45 * DEG, a) * sstep(43.03 * DEG, 43.35 * DEG, a) * (1 - sstep(480, 487, r)); if (w > 0) h = mix(h, max(h, quayY(r) - 0.45), w); }
  // rocky headland under the west quay
  { const q = hypot(x - WQ[0] - 14, z - WQ[1] - 14); if (q < 95) h = max(h, mix(14, -8, sstep(30, 66, q)) + (fbm(x / 9, z / 9, 3) - 0.5) * 3 * sstep(24, 44, q)); }
  // low hazy islands far out
  for (const [ix, iz, ir, ih] of ISLES) { const q = hypot(x - ix, z - iz) / ir; if (q < 1) h = max(h, -6 + (ih + 6) * (1 - q * q) ** 2 * (0.6 + 0.8 * fbm(x / 300, z / 300, 3))); }
  return h;
};
// farmland on the shelf
// parcels: bands PB deep around the city, cut into sectors, slightly warped. parcelAt: band, sector, distance to the
// nearest boundary and coordinates u, v (whole numbers on boundaries); parcelPt is the inverse. Used by world.js and city.js.
const PB = 62, woodAt = (x, z) => fbm(x / 95 + 7, z / 95 + 3, 3); // woodAt > 0.62: wooded
const parcelW = (x, z) => [(fbm(x / 190 + 1.3, z / 190 + 5.1, 2) - 0.5) * 0.9, (fbm(x / 140 + 9.7, z / 140 + 2.2, 2) - 0.5) * 0.7];
const parcelN = (b) => { const rb = 440 + (b + 0.5) * PB; return max(6, round(TAU * rb / (70 + 50 * h2(b, 7)))); };
const parcelAt = (x, z) => {
  const r = hypot(x, z), t = atan2(z, x), w = parcelW(x, z), u = (r - RB.out(t) - 24) / PB + w[0], b = floor(u), n = parcelN(b);
  const v = (t / TAU + 1) * n + h2(b, 3) + w[1], s = floor(v);
  return { b, s: ((s % n) + n) % n, u, v, edge: min(min(u - b, 1 - u + b) * PB, min(v - s, 1 - v + s) * TAU * (440 + (b + 0.5) * PB) / n) };
};
const parcelPt = (u, v, b) => {
  const n = parcelN(b); let t = ((v - h2(b, 3)) / n - 1) * TAU, r = 440 + u * PB, x = r * cos(t), z = r * sin(t);
  for (let i = 0; i < 4; i++) { const w = parcelW(x, z); t = ((v - h2(b, 3) - w[1]) / n - 1) * TAU; r = RB.out(t) + 24 + (u - w[0]) * PB; x = r * cos(t); z = r * sin(t); }
  return [x, z];
};
// parcel use: 0 pasture, 1 wheat, 2 lavender, 3 vines, 4 orchard, 5 ploughed, 6 green crop, plus an id (0-1) for
// per-parcel variety. Land near the coast, river, canal or in the woods is pasture.
const PKIND = [1, 1, 2, 3, 3, 5, 6, 4, 4, 0], parcels = new Map();
const parcelUse = (b, s) => {
  const key = b * 4096 + s; let p = parcels.get(key);
  if (!p) {
    const [x, z] = parcelPt(b + 0.5, s + 0.5, b), r = hypot(x, z), t = atan2(z, x), id = h2(b * 31 + 5, s), d = coastT(t) - r;
    const farm = b >= 0 && d > 60 && abs(angd(t, PI / 2)) > 50 * DEG && riverDist(x, z) > 45 && woodAt(x, z) < 0.6 && fbm(x / 170 + 4, z / 170 + 8, 3) + 0.25 * (1 - sstep(500, 900, r)) > 0.4;
    parcels.set(key, p = { kind: farm ? PKIND[floor(h2(s * 17 + 3, b * 7 + 1) * 10)] : 0, id, x, z, farm });
  }
  return p;
};
const ISLES = [[-3900, 1150, 620, 95], [-4700, -900, 480, 70], [-3000, 2700, 380, 50], [3600, 2500, 700, 110], [900, 4700, 560, 80], [4800, -200, 520, 85]];
// mountain waterfalls beside the river's: the x of the north-south line each is searched along (city.js)
const FALL_X = [-430, 760];

// camera: review shots and the scripted fly-through
// position + look-at; keys 1-6
const POSES = [
  [90, 262, 770, 0, 20, 0],
  [0, 15, 258, 0, 48, 0],
  [241, 8.5, 42, 164, 14, 76],
  [0, 41.8, 56.5, 0, 62.5, 0],
  [215, 34, 285, 0, 22, 0],
  [-869.4, 18.3, 139.7, -1092.4, -22, -61],
];
// 60 s path: position + look-at every 2.5 s on one Catmull-Rom spline (<= 150 m and ~80 degrees between points)
const FLY = new Float32Array([
  0, 6, 1300, 0, 40, 0, //      0 s  low over the sea
  0, 12, 1150, 0, 44, 0,
  0, 26, 1000, 0, 50, 0,
  0, 44, 850, 0, 58, 0,
  0, 60, 700, 0, 64, 0, //     10 s  harbour, rings and crystal revealed
  0, 50, 545, 0, 68, 0,
  0, 34, 405, 0, 72, 0,
  0, 22, 285, 0, 76, 0,
  0, 20, 185, 0, 80, 0, //     20 s  up the south spoke
  8, 30, 110, 0, 88, 0,
  29, 66, 34, 0, 92, 0, //     25 s  around the crystal, 45 m out
  44, 84, -8, 0, 96, 0,
  15, 100, -42, 0, 98, 0,
  -29, 112, -34, 0, 96, 0, //  32.5 s  half way round
  -30, 84, -110, 60, 50, -80,
  10, 50, -190, 120, 14, -290,
  116, 32, -288, 200, 9, -330, // 40 s  low over the gardens (the heaviest views)
  205, 26, -335, 230, 14, -400,
  215, 26, -400, 190, 60, -700,
  215, 45, -540, 150, 150, -1100,
  195, 100, -690, 112, 230, -1330, // 50 s  climbing towards the waterfalls
  160, 165, -830, -60, 230, -1250,
  105, 230, -950, -200, 150, -900,
  45, 285, -1040, -40, 60, -500,
  0, 330, -1090, 0, 30, 0, //  60 s  the whole city, seen from over the foothills
]);


  // ---- shaders ----
// shaders 1/4: shared code, textures and tables baked at load, sky and atmosphere
// atmosphere (CPU side: the sun's colour at the ground)
// Rayleigh + Mie + ozone, same constants as the sky shader; metres
const ATM = { RG: 6360e3, RT: 6440e3, BR: [5.802e-6, 13.558e-6, 33.1e-6], BM: 0.85e-5, BME: 0.95e-5, BO: [0.65e-6, 1.881e-6, 0.085e-6], HR: 8000, HM: 1200 };
const E0 = 16; // sun illuminance above the atmosphere, scene units
// ground-to-sun transmittance, and the multiple-scattering factor PSI (Hillaire 2020) at the ground
const atmo = () => {
  const { RG, RT, BR, BM, BME, BO, HR, HM } = ATM, o = [0, RG + 30, 0];
  const dens = (p) => { const h = hypot(p[0], p[1], p[2]) - RG; return [exp(-h / HR), exp(-h / HM), max(0, 1 - abs(h - 25e3) / 15e3)]; };
  const far = (p, d, R) => { const b = p[0] * d[0] + p[1] * d[1] + p[2] * d[2], c = p[0] * p[0] + p[1] * p[1] + p[2] * p[2] - R * R, q = b * b - c; return q < 0 ? -1 : -b + sqrt(q); };
  const near = (p, d, R) => { const b = p[0] * d[0] + p[1] * d[1] + p[2] * d[2], c = p[0] * p[0] + p[1] * p[1] + p[2] * p[2] - R * R, q = b * b - c; return q < 0 || b > 0 ? -1 : -b - sqrt(q); };
  const trans = (p, d, n) => {
    const tm = far(p, d, RT), dt = tm / n, od = [0, 0, 0];
    for (let i = 0; i < n; i++) { const t = (i + 0.5) * dt, q = dens([p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t]); od[0] += q[0] * dt; od[1] += q[1] * dt; od[2] += q[2] * dt; }
    return [0, 1, 2].map((c) => exp(-(BR[c] * od[0] + BME * od[1] + BO[c] * od[2])));
  };
  const sd = [hypot(SUN[0], SUN[2]), SUN[1], 0], Ts = trans(o, sd, 64);
  const L2 = [0, 0, 0], fms = [0, 0, 0], NA = 8, NB = 16, NS = 24;
  for (let a = 0; a < NA; a++) for (let b = 0; b < NB; b++) {
    const ct = 1 - 2 * (a + 0.5) / NA, st = sqrt(1 - ct * ct), ph = (b + 0.5) / NB * TAU, d = [st * cos(ph), ct, st * sin(ph)];
    let tm = near(o, d, RG); if (tm < 0) tm = far(o, d, RT);
    const od = [0, 0, 0], dt = tm / NS;
    for (let i = 0; i < NS; i++) {
      const t = (i + 0.5) * dt, p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], q = dens(p), tsun = trans(p, sd, 10);
      od[0] += q[0] * dt; od[1] += q[1] * dt; od[2] += q[2] * dt;
      for (let c = 0; c < 3; c++) { const T = exp(-(BR[c] * od[0] + BME * od[1] + BO[c] * od[2])), ss = BR[c] * q[0] + BM * q[1]; L2[c] += T * ss * tsun[c] * dt / (NA * NB * 4 * PI) * 4 * PI / (4 * PI); fms[c] += T * ss * dt / (NA * NB); }
    }
  }
  return { Ts, PSI: [0, 1, 2].map((c) => L2[c] / (1 - min(fms[c], 0.9))) };
};

// shared WGSL
const W_COMMON = /*wgsl*/`
const PI = 3.14159265;
const LV = ${LV}; // quality.js
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.), vec3f(1.)); }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = sat((x - a) / (b - a)); return t * t * (3. - 2. * t); }
fn sq(x: f32) -> f32 { return x * x; }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(.2126, .7152, .0722)); }
// interleaved gradient noise: dither for stochastic effects, averaged out by TAA
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }
fn h11(x: f32) -> f32 { return fract(sin(x * 127.1) * 43758.5453); }
fn h21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn qrot(q: vec4f, v: vec3f) -> vec3f { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
fn qmul(a: vec4f, b: vec4f) -> vec4f { return vec4f(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); } // b first, then a
// one camera's view (main, mirror, shadow)
struct View {
  vp: mat4x4f, ivp: mat4x4f, pvp: mat4x4f,
  sm: array<mat4x4f, 4>, // camera cascade, then the three baked maps
  cam: vec4f, // position, time
  res: vec4f,   // width, height and their inverses
  jit: vec4f, // sub-pixel jitter (ndc), frame number, clip height (mirror)
  sun: vec4f,   // direction towards the sun
  sunc: vec4f, // sun illuminance at the ground, exposure
  right: vec4f, // right, tan(half fov x)
  up: vec4f, // up, tan(half fov y)
  fwd: vec4f, // forward, near plane
  planes: array<vec4f, 6>,
  pulse: vec4f, // seconds since the pulse left, breathing (0-1), flare at the beat, mirror weight
  misc: vec4f, // 1 = drop TAA history, view kind (0 main, 1 mirror, 2 shadow), lod scale, wind on/off
  lodc: vec4f, // LOD reference point; w: 1 / the level's distance scale
  lodb: vec4f, // x: minimum LOD distance (baked maps on Medium/Low: never the finest)
}
`;
// full-screen triangle
const W_FS = /*wgsl*/`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }
`;

// leaf atlas foliage (helpers, tile numbers and other tiles: fsLeaf below)
// wall foliage (vines; tiles 6, 8, 9): dense carpets with a ragged outline short of the border, so overlapping cards merge
const W_LEAF_WALL = /*wgsl*/`
fn wallFoliage(tile: i32, p: vec2f) -> LA {
  var c = LA(1., .8, 0., .5);
  if (tile == 8) {
    c = carpet(c, p, 230, 1., .085, .03);
  } else if (tile == 9) { // blossom: the leaf carpet with five-petalled flowers
    c = carpet(c, p, 170, 4., .09, .03);
    for (var i = 0; i < 84; i++) {
      let r = h22(vec2f(f32(i), 61.)); let s = spread(i, 84, r.x * 3.); let a = s.x; let o = vec2f(.5) + rot2(a) * s.y * lobe(a, 4.) + (r - .5) * .04; let q = p - o;
      let R = .034 + .014 * h11(f32(i)); let d = length(q) - R * (.62 + .38 * abs(cos(2.5 * atan2(q.y, q.x) + r.x * 9.)));
      c = over(c, d, .75 + .5 * sat(length(q) / R) - .3 * ss(.25, 0., length(q) / R), 1., r.y);
    }
  } else if (tile == 6) { // lower edge of a wall mass: a dense band of downward leaves on top, trailing stems below
    for (var i = 0; i < 170; i++) {
      let r = h22(vec2f(f32(i), 83.)); let o = vec2f(.07 + .86 * fract(f32(i) * .6180339 + .1), .4 + .53 * fract(f32(i) * .7548777 + .3));
      if (o.y < .47 + .07 * sin(o.x * 11.) + .04 * sin(o.x * 23. + 1.)) { continue; }
      let h = rot2(-1.571 + (r.x - .5) * 2.) * (.034 + .014 * r.y);
      c = leaf(c, p, o - h, o + h, .029, (.55 + .45 * r.y) * (.75 + .5 * (o.y - .4)));
    }
    for (var k = 0; k < 9; k++) {
      let rk = h22(vec2f(f32(k), 80.)); let x0 = .08 + .84 * (f32(k) + .25 + .5 * rk.x) / 9.; let y0 = .52 + .07 * sin(x0 * 11.); let ln = .14 + .34 * rk.y; let x1 = x0 + (rk.x - .5) * .05;
      for (var i = 0; i < 8; i++) {
        let t = (f32(i) + .5) / 8.; let r = h22(vec2f(f32(i), f32(k) + 90.)); let sd = f32(i & 1) * 2. - 1.;
        let q = vec2f(mix(x0, x1, t), y0 - t * ln);
        c = leaf(c, p, q, q + rot2(-1.571 + sd * (.9 + .45 * r.x)) * (.06 + .025 * r.y), .028, .6 + .4 * r.x);
      }
      c = put(c, seg(p, vec2f(x0, y0), vec2f(x1, y0 - ln)) - .0035, .45, 0., .5);
    }
  }
  return c;
}
`;
// crown foliage (olive 0, broad 1, pine 2, blossom 4): a 2x2 or 3x3 mosaic of one sprig out to the border; many
// sparse overlapping cards read as a volume of small leaves with air in it
const W_LEAF_CROWN = /*wgsl*/`
fn sprigs(tile: i32, p0: vec2f) -> LA {
  var c = LA(1., .8, 0., .5); var p = p0;
  let few = tile == 0 || tile == 1 || tile == 4;
  let q0 = p * select(2., 3., few); let cl = floor(q0) % 2.; p = fract(q0); if (cl.x > .5) { p.x = 1. - p.x; } if (cl.y > .5) { p.y = 1. - p.y; }
  // each copy turned and shifted its own way, so sprigs never line up
  if (few) { let hc = h22(floor(q0) + f32(tile) * 7.); let an = hc.x * 6.283; let d = p - .5; p = vec2f(d.x * cos(an) - d.y * sin(an), d.x * sin(an) + d.y * cos(an)) * (.8 + .25 * hc.y) + .5; }
  p = p * .96 + .02;
  if (tile == 0) { // olive: narrow paired leaves along a twig
    for (var i = 0; i < 12; i++) {
      let y = .06 + f32(i) * .075; let o = vec2f(.5 + .05 * sin(y * 5.), y); let r = h22(vec2f(f32(i), 1.));
      c = leaf(c, p, o, o + rot2(.95 + r.x * .5) * (.2 + .07 * r.y), .028, .75 + .25 * r.x);
      c = leaf(c, p, o + vec2f(0., .03), o + vec2f(0., .03) + rot2(PI - .95 - r.y * .5) * (.2 + .07 * r.x), .028, .75 + .25 * r.y);
    }
    c = put(c, seg(p, vec2f(.5, 0.), vec2f(.5 + .05 * sin(4.7), .93)) - .008, .45, 0., .5);
  } else if (tile == 1) { // broad leaves: a loose cluster
    for (var i = 0; i < 15; i++) {
      let r = h22(vec2f(f32(i), 2.)); let r2 = h22(vec2f(f32(i), 5.)); let a = r.x * 6.283;
      let o = vec2f(.5) + rot2(a) * (.05 + .2 * r.y);
      c = leaf(c, p, o, o + rot2(a + (r2.x - .5) * 1.2) * (.2 + .1 * r2.y), .07 + .02 * r2.x, .65 + .35 * r2.y);
    }
  } else if (tile == 2) { // stone pine: fans of needles
    for (var k = 0; k < 7; k++) {
      let o = vec2f(.5) + (h22(vec2f(f32(k), 9.)) - .5) * .56; let ba = h21(vec2f(f32(k), 3.)) * 6.283;
      for (var i = 0; i < 15; i++) { let r = h22(vec2f(f32(i), f32(k) + 20.)); c = put(c, seg(p, o, o + rot2(ba + (f32(i) / 15. - .5) * 2.6) * (.16 + .1 * r.x)) - .0055, .6 + .4 * r.y, 0., .5); }
    }
  } else if (tile == 4) { // blossom: five-petalled flowers over a few leaves
    for (var i = 0; i < 6; i++) { let r = h22(vec2f(f32(i), 51.)); let a = r.x * 6.283; let o = vec2f(.5) + rot2(a) * .12; c = leaf(c, p, o, o + rot2(a) * (.26 + .08 * r.y), .06, .7); }
    for (var i = 0; i < 19; i++) {
      let r = h22(vec2f(f32(i), 61.)); let o = vec2f(.5) + rot2(r.x * 6.283) * sqrt(r.y) * .38; let q = p - o;
      let R = .062 + .02 * h11(f32(i)); let d = length(q) - R * (.62 + .38 * abs(cos(2.5 * atan2(q.y, q.x) + r.x * 9.)));
      c = put(c, d, .75 + .5 * sat(length(q) / R) - .3 * ss(.25, 0., length(q) / R), 1., .5);
    }
  }
  return c;
}
`;

// tiling detail textures (baked once)
const W_NOISE =W_COMMON + W_FS + /*wgsl*/`
fn hp(p: vec2f, per: f32) -> f32 { return h21(p - per * floor(p / per) + per * 3.7); }
fn tn(p: vec2f, per: f32) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hp(i, per), hp(i + vec2f(1., 0.), per), u.x), mix(hp(i + vec2f(0., 1.), per), hp(i + vec2f(1., 1.), per), u.x), u.y);
}
fn tf(uv: vec2f, per: f32, n: i32) -> f32 { var a = .5; var s = 0.; var pr = per; for (var i = 0; i < n; i++) { s += a * tn(uv * pr + f32(i) * 7.3, pr); pr *= 2.; a *= .5; } return s / (1. - 2. * a); }
fn tw(uv: vec2f, per: f32) -> vec2f {
  let p = uv * per; let i = floor(p); var d = vec2f(9.);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let c = i + vec2f(f32(x), f32(y)); let w = c - per * floor(c / per);
    let q = c + h22(w + 17.) - p; let l = dot(q, q);
    if (l < d.x) { d.y = d.x; d.x = l; } else if (l < d.y) { d.y = l; }
  } }
  return sqrt(d);
}
// marble veins: thin dark ridges of warped noise
fn vein(uv: vec2f) -> f32 {
  let w = vec2f(tf(uv + .31, 4., 4), tf(uv + .77, 4., 4)) - .5;
  let a = 1. - abs(2. * tf(uv + w * .22, 3., 5) - 1.); let b = 1. - abs(2. * tf(uv + w * .3 + .5, 6., 4) - 1.);
  return sat(pow(a, 14.) + .5 * pow(b, 22.));
}
fn hFine(uv: vec2f) -> f32 { return tf(uv, 24., 5) + .35 * tf(uv, 128., 2); }
fn hRock(uv: vec2f) -> f32 { let r = 1. - abs(2. * tf(uv, 5., 6) - 1.); let c = tw(uv, 9.); return r * r * .7 + (c.y - c.x) * .5 + .25 * tf(uv, 40., 3); }
// A: r soft cloudy noise, g cells, b veins, a fine grain
@fragment fn fsA(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / ${NOISEPX}.;
  return vec4f(tf(uv, 4., 7), tw(uv, 16.).x, vein(uv), tf(uv, 96., 3));
}
// N: slopes of two height fields: rg fine grain and pores, ba fractured rock
@fragment fn fsN(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / ${NOISEPX}.; let e = 1. / 1024.;
  let a = hFine(uv); let b = hRock(uv);
  let da = vec2f(hFine(uv + vec2f(e, 0.)) - a, hFine(uv + vec2f(0., e)) - a) * 60.;
  let db = vec2f(hRock(uv + vec2f(e, 0.)) - b, hRock(uv + vec2f(0., e)) - b) * 40.;
  return vec4f(da * .5 + .5, db * .5 + .5);
}

// leaf atlas: 4 x 3 tiles. r shade, g petal (1) or leaf (0), b per-leaf random, a distance to the leaf edge (.5 on it,
// ramped, so a threshold thins or fattens leaves). Tiles (LT in sh_scene.js): 0 olive, 1 broad, 2 pine, 3 cypress,
// 4 blossom, 5 hydrangea, 7 lavender; vines: 6 trailing stems, 8 leaves, 9 blossom; 10, 11 empty.
struct LA { d: f32, sh: f32, fl: f32, id: f32 }
fn put(c: LA, d: f32, sh: f32, fl: f32, id: f32) -> LA { if (d < c.d) { return LA(d, sh, fl, id); } return c; }
// a shape on top of what is there: petals over leaves
fn over(c: LA, d: f32, sh: f32, fl: f32, id: f32) -> LA { if (d < 0.) { return LA(min(c.d, d), sh, fl, id); } return put(c, d, sh, fl, id); }
// carpet root distance from the tile centre in direction a: a rounded square with bays; s picks the shape
fn lobe(a: f32, s: f32) -> f32 {
  let cs = vec2f(cos(a), sin(a)); let q = cs * cs;
  return .44 * pow(dot(q, q), -.25) * (1. - .05 * (1. + sin(a * 3. + s)) - .03 * (1. + sin(a * 5. + s * 2.3)));
}
// point i of n spread evenly over a disc (sunflower spiral), nudged by j: (angle, share of radius)
fn spread(i: i32, n: i32, j: f32) -> vec2f { return vec2f(f32(i) * 2.39996 + j * .7, sqrt((f32(i) + .5) / f32(n))); }
// leaf from a to b, half width w: a pointed lens with a darker midrib
fn leaf(c: LA, p: vec2f, a: vec2f, b: vec2f, w: f32, sh: f32) -> LA {
  let ba = b - a; let l = length(ba); let dr = ba / l; let q = p - a;
  let t = dot(q, dr) / l; let s = dot(q, vec2f(-dr.y, dr.x));
  let wd = w * pow(sin(PI * pow(sat(t), .8)), .7);
  let d = max(abs(s) - wd, max(-t, t - 1.) * l);
  return put(c, d, sh * (.72 + .28 * ss(0., .35, abs(s) / w)) * (.85 + .3 * t), 0., h21(a * 53.7 + b * 17.3));
}
fn seg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; return length(pa - ba * sat(dot(pa, ba) / dot(ba, ba))); }
fn rot2(a: f32) -> vec2f { return vec2f(cos(a), sin(a)); }
// a carpet of n leaves (length ~ln, half width wd) on the spread, any way round; darker towards the middle
fn carpet(c0: LA, p: vec2f, n: i32, sd: f32, ln: f32, wd: f32) -> LA {
  var c = c0;
  for (var i = 0; i < n; i++) {
    let r = h22(vec2f(f32(i), sd)); let r2 = h22(vec2f(f32(i), sd + 3.)); let s = spread(i, n, r.x);
    let o = vec2f(.5) + rot2(s.x) * s.y * lobe(s.x, sd); let h = rot2(r.y * 6.283) * ln * (.4 + .2 * r2.x);
    c = leaf(c, p, o - h, o + h, wd * (.85 + .3 * r2.y), (.55 + .45 * r2.y) * (.8 + .2 * s.y));
  }
  return c;
}
@fragment fn fsLeaf(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let g = fc.xy / ${LEAFPX}.; let tile = i32(g.x) + 4 * i32(g.y); var p = fract(g); p.y = 1. - p.y;
  var c = LA(1., .8, 0., .5);
  // vine tiles have a softer edge ramp
  if (tile == 6 || tile >= 8) { c = wallFoliage(tile, p); return vec4f(c.sh, c.fl, c.id, sat(.5 - c.d * 60.)); }
  // cypress: upright sprays, four mirrored copies per tile, around a solid core
  if (tile == 3) { let q = p * 2.; let cl = floor(q) % 2.; p = fract(q); if (cl.x > .5) { p.x = 1. - p.x; } p = p * .96 + .02; }
  if (tile == 3) { // cypress: dense sprays of scale leaves
    for (var k = 0; k < 7; k++) {
      let r0 = h22(vec2f(f32(k), 31.)); let o = vec2f(.14 + .12 * f32(k), .02 + .1 * r0.x); let top = o + vec2f((r0.y - .5) * .16, .72 + .22 * r0.x);
      for (var i = 0; i < 11; i++) {
        let t = f32(i) / 11.; let q = mix(o, top, t); let r = h22(vec2f(f32(i), f32(k) + 40.)); let sd = f32(i & 1) * 2. - 1.;
        c = leaf(c, p, q, q + rot2(1.571 - sd * (.5 + .4 * r.x)) * (.13 + .06 * r.y) * (1.15 - t * .5), .034, .6 + .4 * r.x);
      }
      c = leaf(c, p, mix(o, top, .85), top + vec2f(0., .06), .03, .9);
    }
  } else if (tile == 5) { // hydrangea: round heads of florets
    for (var i = 0; i < 7; i++) { let r = h22(vec2f(f32(i), 71.)); let a = r.x * 6.283; let o = vec2f(.5) + rot2(a) * .1; c = leaf(c, p, o, o + rot2(a) * (.3 + .1 * r.y), .085, .7); }
    for (var k = 0; k < 4; k++) {
      let o = vec2f(.5) + (h22(vec2f(f32(k), 77.)) - .5) * .42; let q = p - o; let R = .2 + .05 * h11(f32(k) + 3.);
      let d = length(q) - R * (.92 + .08 * cos(11. * atan2(q.y, q.x)));
      let cell = tw(q + 3., 26.); c = put(c, d, (.72 + .4 * ss(.0, .5, cell.x)) * (1.08 - .35 * length(q) / R), 1., f32(k) * .25);
    }
  } else if (tile == 7) { // lavender: flower spikes over thin blades
    for (var k = 0; k < 11; k++) {
      let r = h22(vec2f(f32(k), 101.)); let o = vec2f(.3 + .4 * r.x, 0.); let top = vec2f(.08 + .084 * f32(k), .62 + .34 * r.y);
      c = put(c, seg(p, o, top) - .006, .55, 0., r.x);
      for (var i = 0; i < 9; i++) { let q = mix(o, top, .62 + .042 * f32(i)); c = put(c, length(p - q - vec2f(.012 * (f32(i & 1) * 2. - 1.), 0.)) - .017, .8 + .3 * h11(f32(i * 7 + k)), 1., r.y); }
      c = leaf(c, p, o, o + rot2(1.571 + (r.x - .5) * 1.4) * (.3 + .15 * r.y), .014, .7);
    }
  } else { c = sprigs(tile, p); }
  return vec4f(c.sh, c.fl, c.id, sat(.5 - c.d * 180.));
}
` + W_LEAF_CROWN + W_LEAF_WALL;

// sky table (baked once: the sun never moves)
// clear-sky radiance per unit sun illuminance: u = azimuth from the sun, v = elevation (denser near the horizon).
// Single scattering marched, multiple from PSI.
const W_SKYLUT = (a) => W_COMMON + W_FS + /*wgsl*/`
const RG = ${ATM.RG}.; const RT = ${ATM.RT}.; const BR = vec3f(${ATM.BR}); const BM = ${ATM.BM}; const BME = ${ATM.BME}; const BO = vec3f(${ATM.BO});
const PSI = vec3f(${a.PSI}); const SE = ${asin(SUN[1])};
fn dens(p: vec3f) -> vec3f { let h = length(p) - RG; return vec3f(exp(-h / ${ATM.HR}.), exp(-h / ${ATM.HM}.), max(0., 1. - abs(h - 25000.) / 15000.)); }
fn ext(d: vec3f) -> vec3f { return BR * d.x + vec3f(BME * d.y) + BO * d.z; }
fn hit(p: vec3f, d: vec3f, r: f32, nearSide: bool) -> f32 { let b = dot(p, d); let q = b * b - dot(p, p) + r * r; if (q < 0.) { return -1.; } if (nearSide) { if (b > 0.) { return -1.; } return -b - sqrt(q); } return -b + sqrt(q); }
fn odSun(p: vec3f, sd: vec3f) -> vec3f { let tm = hit(p, sd, RT, false); let dt = tm / 10.; var od = vec3f(0.); for (var i = 0; i < 10; i++) { od += dens(p + sd * (f32(i) + .5) * dt) * dt; } return od; }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / vec2f(256., 128.);
  let az = (uv.x - .5) * 2. * PI; let v = uv.y * 2. - 1.; let el = sign(v) * v * v * PI * .5;
  let rd = vec3f(cos(el) * cos(az), sin(el), cos(el) * sin(az)); let sd = vec3f(cos(SE), sin(SE), 0.);
  let ro = vec3f(0., RG + 30., 0.);
  var tm = hit(ro, rd, RG, true); if (tm < 0.) { tm = hit(ro, rd, RT, false); }
  let mu = dot(rd, sd); let pr = 3. / (16. * PI) * (1. + mu * mu);
  let g = .8; let pm = 3. / (8. * PI) * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5));
  var od = vec3f(0.); var L = vec3f(0.); const N = 48.;
  for (var i = 0.; i < N; i += 1.) {
    let t0 = tm * sq(i / N); let t1 = tm * sq((i + 1.) / N); let dt = t1 - t0; let p = ro + rd * (t0 + t1) * .5; let d = dens(p);
    od += d * dt * .5; let ts = exp(-ext(odSun(p, sd)));
    L += exp(-ext(od)) * ((BR * d.x * pr + BM * d.y * pm) * ts + (BR * d.x + BM * d.y) * PSI) * dt;
    od += d * dt * .5;
  }
  return vec4f(L, 1.);
}
`;
// the sky as seen: table, sun disc, drifting clouds. Needs tSky, tNoiseA, sRep, view.
const W_SKY = /*wgsl*/`
const E0 = ${E0}.;
fn skyLut(d: vec3f) -> vec3f {
  let az = atan2(d.z, d.x) - atan2(view.sun.z, view.sun.x); let el = asin(clamp(d.y, -1., 1.));
  let uv = vec2f(az / (2. * PI) + .5, clamp(.5 + .5 * sign(el) * sqrt(abs(el) / (PI * .5)), .004, .996));
  // lifted towards the zenith (single scattering alone is too dark overhead)
  var c = textureSampleLevel(tSky, sRep, uv, 0.).rgb * E0 * mix(1., 1.8, sat(d.y * 1.4) * (1. - ss(.5, .97, dot(d, view.sun.xyz))));
  // pearl just above the horizon, warming to cream and gold (and higher) towards the low sun
  let ts = ss(-.35, .95, dot(d.xz / max(length(d.xz), 1e-4), normalize(view.sun.xz)));
  let l = lum(c); c = mix(c, vec3f(l) * mix(vec3f(1.03, 1., .99), vec3f(1.2, 1., .72), ts) * 1.12, mix(.8, .9, ts) * (1. - ss(0., mix(.16, .3, ts), abs(d.y))));
  return c;
}
// small cumulus on a flat layer 1.7 km up; lit sunward, grey-blue below
fn clouds(rd: vec3f, base: vec3f) -> vec3f {
  if (rd.y < .012) { return base; }
  let t = 1700. / (rd.y + .09); let p = rd.xz * t + view.cam.xz + vec2f(9., 4.) * view.cam.w;
  let q = p / 3400.;
  let sh = textureSampleLevel(tNoiseA, sRep, q * .23 + .21, 0.).r;
  let n = textureSampleLevel(tNoiseA, sRep, q, 0.).r * .62 + textureSampleLevel(tNoiseA, sRep, q * 3.1 + .4, 0.).r * .38;
  let cov = .63 - .11 * ss(.4, .62, sh);
  // puffs: a firm edge eaten by finer noise
  let dn = ss(cov, cov + .07, n - .05 * textureSampleLevel(tNoiseA, sRep, q * 9.7, 0.).a);
  if (dn <= 0.) { return base; }
  let sdir = normalize(view.sun.xz) * .016;
  let n2 = textureSampleLevel(tNoiseA, sRep, q + sdir, 0.).r * .62 + textureSampleLevel(tNoiseA, sRep, (q + sdir) * 3.1 + .4, 0.).r * .38;
  let lit = sat(.45 + (n - n2) * 14.) * (1. - .4 * dn) + .3;
  let mu = dot(rd, view.sun.xyz);
  let warm = view.sunc.rgb * (.13 + .5 * pow(sat(mu), 6.));
  let cool = skyLut(vec3f(-view.sun.x, .9, -view.sun.z)) * 1.5;
  let col = mix(cool, warm + cool * .6, lit);
  let far = exp(-t / 26000.);
  return mix(base, col, dn * .93 * far * ss(.012, .05, rd.y));
}
fn sky(rd: vec3f, disc: bool) -> vec3f {
  var c = skyLut(rd);
  if (disc) {
    // disc and a soft round glare, no rays
    let mu = sat(dot(rd, view.sun.xyz));
    c += min(view.sunc.rgb * 900., vec3f(260.)) * ss(.99996, .999975, mu) + view.sunc.rgb * (pow(mu, 9000.) * 2.5 + pow(mu, 1800.) * .25 + pow(mu, 250.) * .02);
  }
  return clouds(rd, c);
}
`;

// environment cube for image-based lighting
// draw(3, 1, 0, face + 6 * mode): 0 sky (plus a lit ground below the horizon), 1 2x2 mip copy,
// 2-7 prefilter for roughness (mode - 2) / 5, 9 diffuse irradiance
const W_ENV = W_COMMON + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sRep: sampler;
@group(0) @binding(2) var sLin: sampler;
@group(0) @binding(3) var tSky: texture_2d<f32>;
@group(0) @binding(4) var tNoiseA: texture_2d<f32>;
@group(0) @binding(5) var tSrc: texture_cube<f32>;
` + W_SKY + /*wgsl*/`
struct VO { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) k: u32 }
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> VO {
  let q = vec2f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1));
  return VO(vec4f(q, 0., 1.), q, k);
}
fn faceDir(f: u32, uv: vec2f) -> vec3f {
  let u = uv.x; let v = uv.y;
  switch f { case 0u { return vec3f(1., v, -u); } case 1u { return vec3f(-1., v, u); } case 2u { return vec3f(u, 1., -v); }
    case 3u { return vec3f(u, -1., v); } case 4u { return vec3f(u, v, 1.); } default { return vec3f(-u, v, -1.); } }
}
fn ham(i: u32, n: u32) -> vec2f { return vec2f(f32(i) / f32(n), f32(reverseBits(i)) * 2.3283064365386963e-10); }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let face = i.k % 6u; let mode = i.k / 6u; let N = normalize(faceDir(face, i.uv));
  if (mode == 0u) {
    // below the horizon: sunlit stone, gardens and water, so undersides get a warm-aqua bounce
    let up = skyLut(vec3f(0., 1., 0.)) + skyLut(normalize(vec3f(-view.sun.z, .5, view.sun.x)));
    let gnd = vec3f(.36, .40, .37) * (view.sunc.rgb * view.sun.y + up * PI * .5) / PI;
    let s = sky(vec3f(N.x, max(N.y, .0), N.z), false);
    return vec4f(mix(gnd, s, ss(-.06, .01, N.y)), 1.);
  }
  if (mode == 1u) { return textureSampleLevel(tSrc, sLin, N, 0.); }
  var up = vec3f(0., 1., 0.); if (abs(N.y) > .99) { up = vec3f(1., 0., 0.); }
  let tx = normalize(cross(up, N)); let ty = cross(N, tx);
  var acc = vec3f(0.); var ws = 0.;
  if (mode == 9u) {
    for (var k = 0u; k < 256u; k++) { let h = ham(k, 256u); let ct = sqrt(1. - h.y); let st = sqrt(h.y); let ph = 2. * PI * h.x;
      acc += textureSampleLevel(tSrc, sLin, tx * st * cos(ph) + ty * st * sin(ph) + N * ct, 3.).rgb; }
    return vec4f(acc / 256., 1.);
  }
  let rough = f32(mode - 2u) / 5.; let a = rough * rough;
  for (var k = 0u; k < 96u; k++) {
    let h = ham(k, 96u); let ct = sqrt((1. - h.y) / (1. + (a * a - 1.) * h.y)); let st = sqrt(1. - ct * ct); let ph = 2. * PI * h.x;
    let H = tx * st * cos(ph) + ty * st * sin(ph) + N * ct; let L = 2. * dot(N, H) * H - N; let nl = dot(N, L);
    if (nl > 0.) {
      let d = a * a / (PI * sq(ct * ct * (a * a - 1.) + 1.)); let pdf = d / 4. + 1e-4;
      let lod = max(.5 * log2(6. * 256. * 256. / (96. * pdf * 4. * PI)) + 1., 0.);
      acc += min(textureSampleLevel(tSrc, sLin, L, lod).rgb, vec3f(60.)) * nl; ws += nl;
    }
  }
  return vec4f(acc / max(ws, 1e-4), 1.);
}
`;

// blits: mips and the bloom chain
const W_BLIT = W_FS + /*wgsl*/`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
fn uvOf(fc: vec4f, k: f32) -> vec2f { return fc.xy * k / vec2f(textureDimensions(t)); }
// stretch a texture over any target (history on resolution change)
struct Fit { @builtin(position) p: vec4f, @location(0) uv: vec2f }
@vertex fn vsFit(@builtin(vertex_index) i: u32) -> Fit { let q = vec2f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1)); return Fit(vec4f(q, 0., 1.), vec2f(q.x * .5 + .5, .5 - q.y * .5)); }
@fragment fn fsFit(i: Fit) -> @location(0) vec4f { return textureSampleLevel(t, s, i.uv, 0.); }
@fragment fn fsMip(@builtin(position) fc: vec4f) -> @location(0) vec4f { return textureSampleLevel(t, s, uvOf(fc, 2.), 0.); }
// first bloom step: taps weighted down by brightness, so one hot pixel can't flicker
fn kar(c: vec3f) -> vec4f { let w = 1. / (1. + max(c.r, max(c.g, c.b))); return vec4f(c * w, w); }
@fragment fn fsDown0(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  let m = kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.).rgb, vec3f(64.))) + kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.).rgb, vec3f(64.)))
        + kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.).rgb, vec3f(64.))) + kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.).rgb, vec3f(64.)));
  return vec4f(m.rgb / m.a, 1.);
}
@fragment fn fsDown(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
@fragment fn fsUp(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, .5); let e = .75 / vec2f(textureDimensions(t));
  return (textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.)
        + textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.) + textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.)) * .25;
}
`;

// animated water texture (every frame, tiling)
// rg slope, b caustics, a filaments for the light-liquid; mipped so far water turns roughness, not sparkle
const W_WAVES = W_COMMON + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> u: vec4f;
fn hsh(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
// sum of small waves; integer wave vectors keep the tile seamless
fn hgt(p: vec2f, t: f32) -> f32 {
  var h = 0.;
  for (var i = 0; i < 9; i++) {
    let r = hsh(vec2f(f32(i), 7.)); let a = r.x * 6.283; let f = 2. + f32(i) * 1.6; let k = round(vec2f(cos(a), sin(a)) * f);
    let ph = dot(k, p) * 6.283 + t * (1.1 + .5 * sqrt(length(k))) + r.y * 40.;
    h += (sin(ph) + .35 * sin(2. * ph + 1.3)) / (1.5 + length(k) * 1.2);
  }
  return h;
}
fn caus(p: vec2f, t: f32) -> f32 {
  var q = p * 6.283; var c = 0.;
  for (var i = 1; i <= 3; i++) {
    let f = f32(i); let w = vec2f(sin(q.y * f + t * (.5 + .12 * f)) + sin(q.x * 2. * f - t * .4), cos(q.x * f - t * (.45 + .1 * f)) + cos(q.y * 2. * f + t * .35));
    q += w * .5 / f; c += 1. / length(vec2f(sin(q.x * (f + 1.)), cos(q.y * (f + 1.))) * 2.2 + vec2f(.001));
  }
  return c / 3.;
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = fc.xy / ${WAVEPX}.; let t = u.x; let e = 1. / 512.;
  let h = hgt(p, t); let sl = vec2f(hgt(p + vec2f(e, 0.), t) - h, hgt(p + vec2f(0., e), t) - h) / e * .012;
  let c = pow(sat(caus(p, t * 1.4) * .32), 1.7) * 2.6;
  // filaments: thin bright threads drifting along +x
  let q = vec2f(p.x - t * .03, p.y); var f = 0.;
  for (var i = 1; i <= 3; i++) { let fi = f32(i); let y = q.y * 6.283 * fi * 2. + 1.7 * sin(q.x * 6.283 * fi + fi * 2.1 + .5 * sin(t * .21 + fi)) + .6 * sin(q.x * 6.283 * 3. * fi + t * .13); f += pow(sat(1. - abs(sin(y)) * 3.5), 3.) * (.5 + .5 * sin(q.x * 6.283 * (fi + 1.) + fi)) / fi; }
  return vec4f(sl, c, f);
}
`;

// shaders 2/4: instancing, GPU culling, materials (G-buffer) and shadow casters
// material ids, shared by mesh generators and shaders
const M = { MARBLE: 0, PAVE: 1, PLASTER: 2, GOLD: 3, QUAY: 4, FLOOR: 5, WINDOW: 6, BARK: 7, ALLOY: 8, TRIM: 9, TERRAIN: 10, CORE: 11, TERRACE: 12, GROUND: 13, STEP: 14, ROCK: 15, FALL: 16, SEA: 17, LEAF: 32 };
// leaf atlas tiles (material = M.LEAF + tile): crowns, then vines (TRAIL fringe, VLEAF / VBLOSSOM carpets)
const LT = { OLIVE: 0, BROAD: 1, PINE: 2, CYPRESS: 3, BLOSSOM: 4, HYDRANGEA: 5, TRAIL: 6, LAVENDER: 7, VLEAF: 8, VBLOSSOM: 9 };

// per view, a compute pass frustum-tests each instance, picks its LOD and appends it to that mesh's list, drawn with one
// indirect draw per mesh
const W_INST = /*wgsl*/`
struct Inst { p: vec4f, q: vec4f, tint: u32, ty: u32, rad: f32, sy: f32 }
`;
const W_CULL = W_COMMON + W_INST + /*wgsl*/`
struct MType { slot: vec4u, d: vec4f, e: vec4f } // slots of up to four LODs; d: two switch distances, far limit, thinning start; e.x: third switch distance
struct Args { ic: u32, n: atomic<u32>, fi: u32, bv: u32, first: u32 }
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> inst: array<Inst>;
@group(0) @binding(2) var<storage, read> types: array<MType>;
@group(0) @binding(3) var<storage, read_write> args: array<Args>;
@group(0) @binding(4) var<storage, read_write> vis: array<u32>;
const NONE = 0xffffffffu;
fn emit(slot: u32, i: u32, f: f32, inv: u32) {
  if (slot == NONE || f <= 0.) { return; }
  let k = atomicAdd(&args[slot].n, 1u);
  vis[args[slot].first + k] = i | (u32(sat(f) * 127.) << 24u) | (inv << 31u);
}
@compute @workgroup_size(64) fn reset(@builtin(global_invocation_id) id: vec3u) { if (id.x < arrayLength(&args)) { atomicStore(&args[id.x].n, 0u); } }
@compute @workgroup_size(64) fn cull(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= arrayLength(&inst)) { return; }
  let it = inst[i]; let mt = types[it.ty]; let c = it.p.xyz;
  for (var k = 0; k < 6; k++) { if (dot(view.planes[k].xyz, c) + view.planes[k].w < -it.rad) { return; } }
  let d = max(max(distance(view.lodc.xyz, c) - it.rad * .5, 0.) * view.misc.z, view.lodb.x);
  // gone beyond the far limit; lodc.w removes the level's LOD scale here, so far forests stay on Medium/Low
  var f = sat((mt.d.z - d * view.lodc.w) / (mt.d.z * .08));
  // small things thin out with distance, each by its own threshold (+1: whole until the density drops below it)
  if (mt.d.w > 0.) { let keep = 1. - .8 * sat((d - mt.d.w) / (mt.d.w * 2.5)); let h = fract(f32(i) * .6180339 + .37); f *= sat((keep - h) * 40. + 1.); }
  if (f <= 0.) { return; }
  // LOD and the next switch distance; each instance switches +-13% off, so changes never sweep a grove as one ring
  let dl = d * (.87 + .26 * fract(f32(i) * .7548777));
  var lv = 0; var edge = mt.d.x;
  if (dl >= mt.d.x && mt.slot.y != NONE) { lv = 1; edge = mt.d.y; if (dl >= mt.d.y && mt.slot.z != NONE) { lv = 2; edge = mt.e.x; if (dl >= mt.e.x && mt.slot.w != NONE) { lv = 3; } } }
  let cur = mt.slot[lv]; var nxt = NONE; if (lv < 3) { nxt = mt.slot[lv + 1]; }
  // cross-fade over the last 22% before each switch with complementary dithers (fixed dither in shadow views)
  if (nxt != NONE && dl > edge * .78) { let t = (dl - edge * .78) / (edge * .22); emit(cur, i, min(f, 1. - t), 0u); emit(nxt, i, min(f, t), 1u); }
  else { emit(cur, i, f, 0u); }
}
`;

// vertex stage shared by all instanced geometry
const W_SCENE_VS = W_COMMON + W_INST + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sRep: sampler;
@group(0) @binding(2) var sLin: sampler;
@group(0) @binding(3) var<storage, read> inst: array<Inst>;
@group(0) @binding(4) var<storage, read> vis: array<u32>;
@group(0) @binding(5) var tNoiseA: texture_2d<f32>;
@group(0) @binding(6) var tNoiseN: texture_2d<f32>;
@group(0) @binding(7) var tLeaf: texture_2d<f32>;
@group(0) @binding(8) var tMap: texture_2d<f32>;
@group(0) @binding(9) var tLand: texture_2d<f32>;
struct VI { @location(0) pos: vec3f, @location(1) nrm: vec4f, @location(2) ext: vec4f, @builtin(instance_index) ii: u32 }
struct VO {
  ${INV}@builtin(position) clip: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec3f, @location(3) ao: f32,
  @location(4) tint: vec4f, @location(5) @interpolate(flat) mi: vec2u, @location(6) lp: vec3f, @location(7) @interpolate(flat) q: vec4f, @location(8) @interpolate(flat) sc: vec4f,
}
// gentle west breeze: plants lean in slow waves that travel across the city
fn sway(wp: vec3f, h: f32, ph: f32, leaf: bool) -> vec3f {
  let t = view.cam.w; let g = dot(wp.xz, vec2f(.05, .021)) - t * .55;
  let b = sq(min(abs(h), 22.) / 13.) * (.16 + .13 * sin(g) + .06 * sin(g * 2.3 + 1.7));
  var o = vec3f(b * .94, -b * b * .04, b * .34);
  if (leaf) { let f = sin(t * 2.6 + ph * 43. + wp.x * .9 + wp.z * .7) * .022 * sat(abs(h) * .4); o += vec3f(f, f * .6, -f * .7); }
  return o * view.misc.w;
}
// sea swell: four trains from the south-west (xy wave vector, z height, w angular speed), each faded where the mesh
// (vertex) or pixel (fragment) can't resolve it. Returns height and slope.
const SEAW = array<vec4f, 4>(vec4f(.159, -.092, .2, 1.34), vec4f(.15, -.26, .12, 1.72), vec4f(.473, .082, .065, 2.17), vec4f(.157, -.77, .035, 2.77));
fn seaWave(p: vec2f, fade: vec4f) -> vec3f {
  var o = vec3f(0.); let t = view.cam.w; let calm = mix(.4, 1., ss(480., 950., length(p))); // sheltered near the city
  for (var k = 0; k < 4; k++) { let w = SEAW[k]; let ph = dot(w.xy, p) - w.w * t; let a = w.z * fade[k] * calm; o += vec3f(a * sin(ph), w.xy * (a * cos(ph))); }
  return o;
}
fn transform(v: VI) -> VO {
  let e = vis[v.ii]; let it = inst[e & 0xffffffu];
  let mat = u32(v.ext.x * 255. + .5);
  let s = vec3f(it.p.w, it.p.w * it.sy, it.p.w);
  let lp = v.pos * s;
  var q = it.q; var org = it.p.xyz;
  if (mat == 0u && v.ext.w > .99) {
    // podium crystals hover and turn on their own slow clocks (misc.w = 0 while baking shadows: middle height)
    let ph = org.x * .37 + org.z * .61; let t = view.cam.w * view.misc.w; let h = (t * .11 + ph) * .5;
    org.y += .85 + .5 * sin(t * .8 + ph) * view.misc.w; q = qmul(q, vec4f(0., sin(h), 0., cos(h)));
  }
  var wp = org + qrot(q, lp);
  if (mat == 17u) {
    // the sea's rings follow the camera; each train fades where the rings get too coarse
    wp = vec3f(lp.x + view.lodc.x, 0., lp.z + view.lodc.z);
    wp.y = seaWave(wp.xz, clamp(vec4f(2.) - length(lp.xz) * ${((SEA_GROW - 1) * SEAK).toFixed(4)} * vec4f(.1765, .2857, .4615, .75), vec4f(0.), vec4f(1.))).x;
  }
  if (mat == 7u || mat == 11u || mat >= 32u) { wp += sway(wp, lp.y, v.ext.w, mat >= 32u); }
  var n = qrot(q, v.nrm.xyz / s);
  if (mat == 8u) {
    // hovering craft loop around the rings; moored ones only bob
    let sd = f32(it.tint >> 24u) / 255.; let r = length(it.p.xz); let t = view.cam.w;
    if (r < 450.) { let a = t * (5. + 5. * sd) / r * (1. + .3 * sin(t * .05 + sd * 20.)) * view.misc.w; let c = cos(a); let sn = sin(a); wp = vec3f(wp.x * c - wp.z * sn, wp.y, wp.x * sn + wp.z * c); n = vec3f(n.x * c - n.z * sn, n.y, n.x * sn + n.z * c); }
    wp.y += sin(t * .7 + sd * 40.) * .22 * view.misc.w;
  }
  var o: VO;
  o.clip = view.vp * vec4f(wp, 1.); o.wp = wp; o.n = n; o.uv = v.ext.yzw; o.ao = v.nrm.w;
  o.tint = unpack4x8unorm(it.tint); o.mi = vec2u(mat, e >> 24u); o.lp = v.pos; o.q = q; o.sc = vec4f(s, it.rad);
  // Low: LODs swap at mid-fade instead of dissolving; the hidden one collapses to a point here, so no fragment shader
  // needs a discard (phone GPUs only reject hidden fragments early for shaders that never discard)
  if (LV > 1) { if (((e >> 24u) & 127u) < 64u) { o.clip = vec4f(2., 2., 2., 1.); } o.mi.y = 127u; }
  return o;
}
@vertex fn vs(v: VI) -> VO { return transform(v); }
// is this a vine tile (foliage lying on a surface)?
fn onWall(tile: u32) -> bool { return tile == 6u || tile >= 8u; }
// how much of a leaf card counts at uv: crowns fade over the outer quarter, vines all but a thin margin
fn cardRim(uv: vec2f, tile: u32) -> f32 { let q = abs(uv - .5) * 2.; return 1. - ss(select(.72, .95, onWall(tile)), 1., max(q.x, q.y)); }
// card uv in the atlas (4 x 3 tiles with a thin margin)
fn atlasUV(tile: u32, uv: vec2f) -> vec2f { return (vec2f(f32(tile % 4u), f32(tile / 4u)) + uv * .98 + .01) / vec2f(4., 3.); }
`;

// shadow casters (depth only)
const W_SHADOW = W_SCENE_VS + /*wgsl*/`
// foliage casts by coverage: the atlas is read near the mip matching the shadow texel, so the cutout becomes the
// sprig's soft shape and doesn't crawl in the wind
@fragment fn fsLeaf(i: VO) {
  let tile = max(i.mi.x, 32u) - 32u;
  // mip chosen by hand for one trilinear tap (the shared sampler is anisotropic, wasted here)
  let lv = max(log2(max(length(dpdx(i.uv.xy)), length(dpdy(i.uv.xy))) * ${502 * LEAFPX / 512}.) - .7, 0.);
  let a = textureSampleLevel(tLeaf, sLin, atlasUV(tile, i.uv.xy), lv).a * cardRim(i.uv.xy, tile);
  if (i.mi.x >= 32u && a < select(.27, .36, onWall(tile))) { discard; }
  // LOD cross-fade with the G-buffer's dither, fixed to map texels so the filter blends it
  let fb = i.mi.y;
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; let d = fract(dot(floor(i.clip.xy), vec2f(.7548777, .5698403))); if ((fb & 128u) != 0u) { if (d < 1. - f) { discard; } } else if (d >= f) { discard; } }
}
// crystal and glass cast a checkerboard the soft filter turns into a pale shadow
@fragment fn fsCrystal(i: VO) { let p = vec2u(i.clip.xy); if (((p.x + p.y) & 1u) == 0u) { discard; } }
@fragment fn fsGlass(i: VO) { let p = vec2u(i.clip.xy); if ((p.x & 1u) + (p.y & 1u) != 0u) { discard; } }
`;

// materials: fills the G-buffer
const W_GBUF =W_SCENE_VS + /*wgsl*/`
override REFL = false; // the mirror view drops everything below the water
struct GO { @location(0) a: vec4f, @location(1) n: vec4f, @location(2) m: vec4f }
struct Mt { alb: vec3f, rough: f32, metal: f32, inlay: f32, nb: vec3f, trans: f32 }
// triplanar noise: seamless on any wall, detail fades with the mips
fn triW(n: vec3f) -> vec3f { var w = pow(abs(n), vec3f(6.)); return w / (w.x + w.y + w.z); }
fn tri(t: texture_2d<f32>, p: vec3f, dx: vec3f, dy: vec3f, w: vec3f, s: f32) -> vec4f {
  var c = vec4f(0.);
  if (w.x > .02) { c += w.x * textureSampleGrad(t, sRep, p.zy * s, dx.zy * s, dy.zy * s); }
  if (w.y > .02) { c += w.y * textureSampleGrad(t, sRep, p.xz * s, dx.xz * s, dy.xz * s); }
  if (w.z > .02) { c += w.z * textureSampleGrad(t, sRep, p.xy * s, dx.xy * s, dy.xy * s); }
  return c;
}
// bump from the slope texture (rg or ba) as a world-space tilt
fn triN(p: vec3f, dx: vec3f, dy: vec3f, w: vec3f, s: f32, rock: bool) -> vec3f {
  var o = vec3f(0.);
  if (w.x > .02) { let c = textureSampleGrad(tNoiseN, sRep, p.zy * s, dx.zy * s, dy.zy * s); let g = select(c.rg, c.ba, rock) - .5; o += w.x * vec3f(0., g.y, g.x); }
  if (w.y > .02) { let c = textureSampleGrad(tNoiseN, sRep, p.xz * s, dx.xz * s, dy.xz * s); let g = select(c.rg, c.ba, rock) - .5; o += w.y * vec3f(g.x, 0., g.y); }
  if (w.z > .02) { let c = textureSampleGrad(tNoiseN, sRep, p.xy * s, dx.xy * s, dy.xy * s); let g = select(c.rg, c.ba, rock) - .5; o += w.z * vec3f(g.x, g.y, 0.); }
  return o;
}
// coverage of a line (half width hw, distance d) for a pixel fw wide: thin lines fade instead of aliasing
fn line(d: f32, hw: f32, fw: f32) -> f32 { return sat((min(d + fw * .5, hw) - max(d - fw * .5, -hw)) / fw); }
const MARB = vec3f(.82, .79, .735);
var<private> gVein: f32; // how veined the last marble() sample was
fn marble(p: vec3f, dx: vec3f, dy: vec3f, w: vec3f, off: vec3f) -> vec4f { // rgb colour factor, a grain
  let A = tri(tNoiseA, p + off, dx, dy, w, .21); let B = tri(tNoiseA, p, dx, dy, w, 1.9); let C = tri(tNoiseA, p + off.zxy, dx, dy, w, .047);
  let v = A.b * .85 + .15 * ss(.5, .75, B.b); gVein = v;
  var c = vec3f(1. - .07 * (C.r - .5) - .05 * (A.r - .5) - .03 * (B.a - .5));
  c = mix(c, vec3f(.62, .65, .7), v * .4);
  c *= mix(vec3f(1.), vec3f(1.03, 1., .95), ss(.4, .65, C.r)); // warm and cool drifts
  return vec4f(c, B.a);
}
// polished paving, 2 m modules: rings and radials near the centre, a grid further out; gold inlay lines
fn pave(p: vec3f, dx: vec3f, dy: vec3f, fw: f32, n: vec3f) -> Mt {
  let r = length(p.xz); let th = atan2(p.z, p.x);
  var jd: f32; var cell: vec2f;
  if (r < 432.) {
    let ri = floor(r / 2.); let nt = max(6., round(PI * (2. * ri + 1.))); let a = th / (2. * PI) * nt + .5 * (ri % 2.);
    jd = min(min(fract(r / 2.), 1. - fract(r / 2.)) * 2., min(fract(a), 1. - fract(a)) * 2. * PI * r / nt); cell = vec2f(ri, floor(a));
  } else { let g = p.xz / 2.; let f = min(fract(g), 1. - fract(g)) * 2.; jd = min(f.x, f.y); cell = floor(g); }
  let hs = h22(cell + 3.);
  let w = triW(n); let m = marble(p, dx, dy, w, vec3f(hs.x, 0., hs.y) * 40.);
  var o: Mt; o.alb = vec3f(.79, .76, .705) * m.rgb * (.93 + .14 * hs.x); o.rough = .13 + .12 * m.a + .08 * hs.y; o.metal = 0.; o.trans = 0.;
  o.nb = triN(p, dx, dy, w, 2.3, false) * .035;
  o.alb = mix(o.alb, o.alb * vec3f(.56, .6, .68), gVein * .55); // polished slabs show grey veins clearly
  let j = line(jd, .005, fw); o.alb *= 1. - .5 * j; o.rough = mix(o.rough, .7, j);
  // inlay: 12 radials and rings on the podium, lines along the six spokes
  let a12 = (fract(th / (PI / 6.) + .5) - .5) * (PI / 6.); let a6 = (fract((th - PI * .5) / (PI / 3.) + .5) - .5) * (PI / 3.);
  let lat = abs(r * sin(a6)); var il = 0.;
  if (r < 58.5 && r > 40.5) { il = max(il, line(abs(r * sin(a12)), .07, fw)); il = max(il, line(min(min(abs(r - 43.), abs(r - 50.5)), abs(r - 56.5)), .09, fw)); }
  if (r > 58.5 && r < 86.) { il = max(il, line(min(abs(r - 64.2), abs(r - 77.7)), .08, fw)); }
  if (r > 60. && lat < 6.9 && cos(a6) > 0.) { il = max(il, line(min(abs(lat - 2.4), abs(lat - 5.6)), .055, fw)); if (abs(th - PI * .5) < .5) { il = max(il, line(lat, .09, fw)); } }
  o.inlay = il; o.alb = mix(o.alb, vec3f(.95, .68, .25), il); o.metal = il * .45; o.rough = mix(o.rough, .34, il);
  return o;
}
// city ground: paving where the map says, else lawn, beds and flagstone paths
fn ground(p: vec3f, dx: vec3f, dy: vec3f, fw: f32, n: vec3f) -> Mt {
  let muv = p.xz / 2048. + .5; let mp = textureSampleGrad(tMap, sLin, muv, dx.xz / 2048., dy.xz / 2048.);
  let w = vec3f(0., 1., 0.);
  let A = tri(tNoiseA, p, dx, dy, w, .45); let B = tri(tNoiseA, p, dx, dy, w, 2.7);
  let edge = (A.r - .5) * .5 + (B.a - .5) * .25;
  if (mp.r + edge * .3 > .5) { return pave(p, dx, dy, fw, n); }
  var o: Mt; o.metal = 0.; o.inlay = 0.; o.trans = 0.;
  let C = tri(tNoiseA, p, dx, dy, w, .06);
  o.alb = mix(vec3f(.07, .115, .035), vec3f(.15, .18, .06), ss(.3, .7, C.r + (A.g - .3) * .4)) * (.7 + .6 * B.a) * (.85 + .3 * A.a); o.rough = .85;
  o.nb = triN(p, dx, dy, w, 1.4, true) * .5;
  // planting beds: dark soil
  let bed = ss(.42, .58, mp.g + edge); o.alb = mix(o.alb, mix(vec3f(.15, .11, .075), vec3f(.07, .11, .04), ss(.4, .6, A.r)) * (.6 + .8 * B.a), bed);
  // paths: pale flagstones, grass in the gaps
  let path = ss(.3, .7, mp.b + edge * 1.1);
  if (path > 0.) {
    let cl = tri(tNoiseA, p, dx, dy, w, .9).g; let st = ss(.035, .09, cl) ; let m = marble(p, dx, dy, w, vec3f(0.));
    let stone = vec3f(.7, .66, .58) * m.rgb * (.85 + .3 * A.r);
    o.alb = mix(o.alb, mix(o.alb * .8, stone, st), path); o.rough = mix(o.rough, mix(.9, .5, st), path); o.nb = mix(o.nb, o.nb * .3, path * st);
  }
  return o;
}
// land beyond the canals: pasture, fields, tracks, limestone, forest floor, river banks, beaches, sea bed.
// tv (meshTerrain): steepness, river proximity, hollow or crest.
fn terrain(p: vec3f, dx: vec3f, dy: vec3f, fw: f32, n: vec3f, tv: vec3f) -> Mt {
  var o: Mt; o.metal = 0.; o.inlay = 0.; o.trans = 0.;
  let w = triW(n); let r = length(p.xz); let th = atan2(p.z, p.x); let h = p.y; let up = vec3f(0., 1., 0.);
  // noise at five scales: R 80 m, L 20 m, M 5 m, A 1 m, B grain
  let R = tri(tNoiseA, p, dx, dy, up, .0031); let L = tri(tNoiseA, p, dx, dy, up, .011); let M = tri(tNoiseA, p, dx, dy, up, .047);
  let A = tri(tNoiseA, p, dx, dy, w, .19); let B = tri(tNoiseA, p, dx, dy, w, 1.6);
  let az = atan2(p.x, -p.z) * 57.2958; let north = ss(-52., -30., az) * (1. - ss(62., 88., az));
  let steep = tv.x * .64; let wet = tv.y; let hollow = tv.z * 2. - 1.;
  // limestone: pale, bedded (broad layers far, finer close), cracked, water-stained, ochre in places
  let st = mix(.5, sin(h * .23 + A.r * 5. + L.r * 14.) * .5 + .5, sat(1. - fw / 2.5) * .7);
  let beds = sin(h * .085 + L.r * 7. + L.g * 3.) * .5 + .5; let bed2 = ss(.35, .65, sin(h * .31 + L.r * 11. + A.r * 2.) * .5 + .5);
  let sq3 = vec3f(1., .13, 1.); let stain = tri(tNoiseA, p * sq3, dx * sq3, dy * sq3, w, .21).r;
  var rock = vec3f(.6, .585, .55) * (.72 + .08 * st + .16 * beds + .06 * bed2 + .2 * (A.b - .3)) * (.85 + .3 * B.a);
  rock = mix(rock, vec3f(.3, .27, .23), .32 * ss(.5, .72, stain + (M.r - .5) * .3) * ss(.25, .45, 1. - n.y) * ss(.35, .6, L.r + R.g * .4));
  rock = mix(rock, vec3f(.5, .4, .29), .14 * ss(.5, .8, L.g + R.r * .5));
  rock *= 1. - .35 * ss(.5, .8, A.b) * sat(1. - fw / 1.5);
  // finer bedding: ledges ~1 m apart with shade lines (and their tilt, below)
  let ledge = h * .9 + L.r * 9. + A.r * 1.2; let lk = sat(1. - fw / 2.5); rock *= 1. - .12 * ss(.55, .95, sin(ledge) * .5 + .5) * lk;
  // relief from three sizes of fractured rock (up to 14 m) and the ledges: a face's crags
  let rn = triN(p, dx, dy, w, .07, true) * 1.7 + triN(p, dx, dy, w, .33, true) * 1.6 + triN(p, dx, dy, w, 2.1, true) * .5 + vec3f(0., cos(ledge) * .4 * lk, 0.);
  // grass: lush in hollows and by the river, dry gold on crests, tussock patches, worn earth, flowers up close
  let dry = sat(.5 + (R.r - .5) * 1.8 + (L.r - .5) * .9 + (M.r - .5) * .35 - hollow * .5 - wet * .7);
  var grass = mix(vec3f(.055, .115, .03), vec3f(.21, .2, .075), dry);
  grass = mix(grass, vec3f(.04, .085, .028), ss(.38, .8, M.r + (L.g - .35) * .6 + (A.r - .5) * .4) * .4);
  grass *= (.7 + .6 * A.a) * (.72 + .56 * B.a);
  grass = mix(grass, vec3f(.21, .16, .105) * (.7 + .6 * B.a), ss(.66, .82, M.b + (A.r - .5) * .35) * (.2 + .5 * dry));
  grass = mix(grass, mix(vec3f(.72, .7, .62), vec3f(.75, .58, .12), step(.5, B.r)), ss(.15, .08, A.g) * ss(.5, .68, M.r + (L.g - .3) * .5) * sat(1. - fw / .05));
  grass = mix(grass, vec3f(.26, .25, .13), ss(240., 520., h + L.r * 200.) * .7);
  // farmland from the load-time maps (world.js): tMap r track, g wide rows, b verge, a tilled; tLand rgb crop colour,
  // a earth between rows. Rows follow the rings; far away they average out.
  let muv = p.xz / 2048. + .5; var mp = vec4f(0.); var crop = vec4f(.3, .4, .2, 0.);
  if (max(abs(muv.x - .5), abs(muv.y - .5)) < .5) { mp = textureSampleGrad(tMap, sLin, muv, dx.xz / 2048., dy.xz / 2048.); crop = textureSampleGrad(tLand, sLin, muv, dx.xz / 2048., dy.xz / 2048.); }
  let field = ss(.35, .6, mp.a + (A.r - .5) * .25) * (1. - ss(.1, .2, steep));
  let wob = L.r * 2.5 + (A.r - .5) * .35;
  let row = mix(mix(.5, ss(.3, .7, sin(r * 4.488 + wob) * .5 + .5 + (B.r - .5) * .5), sat(1. - fw / .45)), mix(.5, ss(.3, .7, sin(r * 2.244 + wob) * .5 + .5 + (B.r - .5) * .4), sat(1. - fw / .9)), mp.g);
  let earth = vec3f(.24, .175, .115) * (.72 + .56 * B.a) * (.85 + .3 * A.a);
  let plant = crop.rgb * crop.rgb * (.74 + .52 * A.a) * (.8 + .4 * B.a) * (.9 + .2 * M.r);
  o.alb = mix(grass, mix(plant, earth, crop.a * (1. - row)), field); o.rough = .88; o.nb = triN(p, dx, dy, w, 1.4, true) * .5;
  // verge: rank darker grass; track: pale trodden earth
  o.alb = mix(o.alb, grass * vec3f(.66, .78, .62), mp.b * .8);
  let track = ss(.35, .6, mp.r + (A.r - .5) * .4 + (M.r - .5) * .2);
  o.alb = mix(o.alb, mix(vec3f(.43, .37, .28), vec3f(.52, .49, .43), ss(.2, .1, B.g)) * (.72 + .5 * B.a) * (.85 + .3 * A.a), track * .9);
  // forest floor under the mountain woods
  let wood = north * ss(25., 60., h) * (1. - ss(260., 430., h + L.r * 160.)) * ss(.3, .5, L.r + A.r * .3);
  o.alb = mix(o.alb, vec3f(.035, .07, .028) * (.6 + .8 * B.a), wood * .9);
  // gravel and pebbles by and in the river
  o.alb = mix(o.alb, mix(vec3f(.5, .47, .4), vec3f(.3, .28, .25), ss(.34, .14, A.g)) * (.7 + .5 * B.a), ss(.6, .82, wet + (A.r - .5) * .35 + (M.r - .5) * .25));
  // rock where steep or above the grass line, with an edge ragged at every scale (a soft gradient reads as haze)
  let mtn = ss(60., 200., h); let edge = mix(.2, .3, mtn);
  let rq = steep + (A.r - .5) * .15 + (M.r - .5) * .2 + (L.r - .5) * .22 * mtn + (B.a - .5) * .05 - hollow * .04;
  let rk = max(ss(edge - .02, edge + .02, rq), ss(360., 600., h + L.r * 220.) * .8);
  // scree on nearly-steep slopes
  let scree = ss(edge - .09, edge - .03, rq) * (1. - rk) * ss(.4, .2, A.g) * mtn;
  o.alb = mix(o.alb, vec3f(.5, .47, .41) * (.7 + .5 * B.a), scree * .8);
  o.alb = mix(o.alb, rock, rk); o.rough = mix(o.rough, .8, rk); o.nb = mix(o.nb, rn, rk);
  // roads: the spokes continue as pale stone ways
  let a6 = (fract((th - PI * .5) / (PI / 3.) + .5) - .5) * (PI / 3.); let lat = abs(r * sin(a6));
  let road = (1. - ss(4.6, 5.4, lat + (B.a - .5) * .6)) * ss(-3., 1., h) * (1. - ss(760., 900., r)) * step(0., cos(a6));
  if (road > 0.) { let m = marble(p, dx, dy, w, vec3f(0.)); let g = p.xz / 1.6; let f = min(fract(g), 1. - fract(g)) * 1.6; o.alb = mix(o.alb, vec3f(.72, .69, .62) * m.rgb * (1. - .4 * line(min(f.x, f.y), .012, fw)), road); o.rough = mix(o.rough, .5, road); o.nb *= 1. - road * .8; }
  // shore: wet rock and sand, then the sea bed with weed
  let sand = vec3f(.6, .56, .46) * (.8 + .4 * B.a);
  let shore = 1. - ss(.3, 2.2, h + (A.r - .5) * 1.5);
  o.alb = mix(o.alb, mix(sand, rock * .8, ss(.4, .62, A.g + L.r * .6 + rk)), shore * (1. - wet));
  if (h < .3) { let dk = ss(.3, -.4, h); o.alb *= mix(1., .62, dk); o.rough = mix(o.rough, .3, dk * ss(-.5, .3, h)); o.alb = mix(o.alb, vec3f(.05, .09, .05), ss(.5, .75, L.g * .5 + A.r) * ss(-.5, -3., h) * .8); }
  return o;
}
const FLOWERS = array<vec3f, 8>(vec3f(.52, .08, .24), vec3f(.8, .36, .5), vec3f(.42, .3, .66), vec3f(.26, .32, .66), vec3f(.7, .68, .62), vec3f(.6, .12, .34), vec3f(.52, .4, .72), vec3f(.84, .5, .58));
@fragment fn fs(i: VO) -> GO {
  // all derivatives first, while control flow is uniform
  let p = i.wp; let dx = dpdx(p); let dy = dpdy(p); let fw = max(length(dx), length(dy));
  var N = normalize(i.n); let mat = i.mi.x; let w = triW(N);
  let dnx = dpdx(N); let dny = dpdy(N);
  let tile = max(mat, 32u) - 32u; let luv = atlasUV(tile, i.uv.xy);
  // lux, luy: card uv per pixel in quarter tiles; lg converts to the atlas (three tiles high); lq keeps the cutout
  // distance rule tuned for a 2:1 atlas
  let uvx = dpdx(i.uv.xy); let uvy = dpdy(i.uv.xy);
  let lux = uvx * .245; let luy = uvy * .245; let lq = vec2f(1., 2.); let lg = vec2f(1., 4. / 3.);
  let px = i.clip.xy; let fb = i.mi.y; let nz = ign(px + view.jit.z * 5.588);
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; if ((fb & 128u) != 0u) { if (nz < 1. - f) { discard; } } else if (nz >= f) { discard; } }
  if (REFL && i.wp.y < view.jit.w) { discard; }
  var o: Mt; o.metal = 0.; o.inlay = 0.; o.trans = 0.; o.nb = vec3f(0.); o.rough = .5; o.alb = vec3f(.8);
  var ao = i.ao; var glass = 0.;
  if (mat >= 32u) {
    // leaves: crisp atlas cutout (TAA smooths the edges), threshold dropping with distance so far crowns keep density.
    // Nothing may depend on view angle: edge-on fades made whole sprays vanish.
    let c = textureSampleGrad(tLeaf, sLin, luv, lux * lg, luy * lg);
    let v = i.uv.z; let tn = i.tint.rgb * i.tint.rgb; var petal: vec3f;
    if (onWall(tile)) {
      // vine; the distance rule takes the finer screen direction (a slanted card is not a far one)
      let lod = max(0., .5 * log2(min(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.)) { discard; }
      // tone and tilt per leaf (atlas b), not per card, or dense cards show as flat plates
      o.alb = tn * (.4 + .9 * c.r) * mix(vec3f(1.16, 1.05, .78), vec3f(.8, .94, 1.03), c.b) * (.92 + .16 * fract(v * 7.31));
      petal = FLOWERS[u32(i.tint.a * 255. + .5) & 7u] * (.75 + .6 * c.r) * (.82 + .36 * c.b); o.rough = .42;
      // the plant's normal gives volume; each leaf tips out of the card plane its own way, so sun and sheen pick out leaves
      let gl = cross(dx, dy); var gn = gl * inverseSqrt(max(dot(gl, gl), 1e-24)); if (dot(gn, N) < 0.) { gn = -gn; }
      let t1 = normalize(cross(gn, vec3f(.31, .9, .29)) + vec3f(1e-4, 0., 0.)); let t2 = cross(gn, t1); let la = c.b * 25.;
      o.nb = -(.2 * gn + .34 * (t1 * cos(la) + t2 * sin(la)));
    } else {
      // crown: one tone per card, shaded with the crown's normal
      let lod = max(0., .5 * log2(max(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - ${LEAFT}) { discard; }
      o.alb = tn * (.55 + .75 * c.r) * mix(vec3f(1.12, 1.03, .85), vec3f(.85, .97, 1.02), v);
      petal = FLOWERS[u32(i.tint.a * 255. + .5) & 7u] * (.75 + .6 * c.r) * (.85 + .3 * v); o.rough = .5;
    }
    if (c.g > .5) { o.alb = petal; o.trans = .4; } else { o.trans = .75; }
  } else if (mat == 0u || mat == 4u || mat == 9u) {
    // marble: honed walls in courses, smooth trim, quay walls with a waterline
    let m = marble(p, dx, dy, w, vec3f(0.));
    o.alb = MARB * m.rgb; o.rough = select(.47, .3, mat == 9u) + .12 * (m.a - .5); o.nb = triN(p, dx, dy, w, 2.3, false) * .06;
    if (mat != 9u) {
      let wall = 1. - abs(N.y); let cy = p.y / .62; let j = line(min(fract(cy), 1. - fract(cy)) * .62, .004, fw) * wall;
      let ax = select(p.x, p.z, w.x > w.z) / 1.3 + h11(floor(cy)) * 7.; let vj = line(min(fract(ax), 1. - fract(ax)) * 1.3, .004, fw) * wall * ss(.6, .9, max(w.x, w.z));
      o.alb *= (1. - .32 * max(j, vj)) * (.975 + .05 * h21(vec2f(floor(cy), floor(ax))));
    }
    if (mat == 4u) {
      let d = p.y - select(${WATER}, 0., i.uv.x > .5); let B = tri(tNoiseA, p, dx, dy, w, .8);
      let wet = 1. - ss(.02, .3 + .25 * B.r, d);
      let moss = ss(.5, .0, d - B.r * .5) * ss(.35, .6, B.r * .7 + B.a * .4 + .12 * ss(.3, -.3, d));
      o.alb = mix(o.alb, o.alb * vec3f(.5, .56, .5), wet); o.rough = mix(o.rough, .2, wet);
      o.alb = mix(o.alb, vec3f(.07, .1, .03) * (.6 + .8 * B.a), moss * .85); o.rough = mix(o.rough, .7, moss);
      o.alb = mix(o.alb, vec3f(.2, .25, .19), ss(-.2, -2.5, d) * .6);
    }
  } else if (mat == 1u || mat == 14u) {
    o = pave(p, dx, dy, fw, N);
    if (mat == 14u) {
      o.inlay = 0.;
      // a flight drawn as a ramp (uv.y): a faint line per step, fading below a pixel
      if (i.uv.y > .5) { let sy = p.y / .18; o.alb *= 1. - .3 * line(min(fract(sy), 1. - fract(sy)) * .18, .014, fw * .6); o.rough = max(o.rough, .34); }
    }
  }
  else if (mat == 13u) { o = ground(p, dx, dy, fw, N); }
  else if (mat == 10u) { o = terrain(p, dx, dy, fw, N, i.uv); }
  else if (mat == 2u) {
    let A = tri(tNoiseA, p, dx, dy, w, .33); let B = tri(tNoiseA, p, dx, dy, w, 3.1);
    o.alb = mix(vec3f(.79, .76, .7), i.tint.rgb, .55) * (1. - .08 * (A.r - .5) - .05 * (B.a - .5)); o.rough = .78; o.nb = triN(p, dx, dy, w, 3.3, false) * .2;
  } else if (mat == 3u) { o.alb = vec3f(.86, .6, .22); o.metal = 1.; o.rough = .33; o.inlay = .14; } // gold answers the pulse a little
  else if (mat == 5u) {
    let g = p.xz / 1.5; let f = min(fract(g), 1. - fract(g)) * 1.5; let A = tri(tNoiseA, p, dx, dy, w, .31); let B = tri(tNoiseA, p, dx, dy, w, 1.7);
    // canal floor slabs barely differ, or their grid shows through the water
    o.alb = mix(vec3f(.66, .64, .57), vec3f(.74, .7, .58), A.r) * (.82 + .3 * B.a) * (1. - .16 * line(min(f.x, f.y), .015, fw)) * (.98 + .04 * h21(floor(g))); o.rough = .6; o.nb = triN(p, dx, dy, w, 1.1, true) * .35;
  } else if (mat == 6u) {
    // window glass: the dim warm room behind; the lighting pass adds the Fresnel reflection (last G-buffer channel = glass)
    glass = 1.; o.rough = .05; o.alb = vec3f(.05, .046, .042);
    if (i.uv.z > .002) {
      // a wall window's pane has its own uv (0-1) and random (uv.z); the room is a box behind it, ray-traced in the
      // pane's frame, so it shifts with the camera
      let u = i.uv.xy; let T = normalize(cross(vec3f(0., 1., 0.), N) + vec3f(1e-5, 0., 0.));
      let sg = sign(dot(dx, T) * uvx.x + dot(dy, T) * uvy.x + 1e-12); // which way u runs along the wall
      let E = normalize(p - view.cam.xyz); let ez = max(-dot(E, N), .2);
      let sl = vec2f(dot(E, T) * sg * 1.4, E.y * 1.1) / ez; // ray drift across the room, in pane sizes (the room is deeper than wide)
      var t = 1.; var side = 0; // 0 back wall, 1 side wall, 2 floor or ceiling
      if (abs(sl.x) > 1e-4) { let ts = (select(-.6, 1.6, sl.x > 0.) - u.x) / sl.x; if (ts < t) { t = ts; side = 1; } }
      if (abs(sl.y) > 1e-4) { let tf = (select(-.45, 1.25, sl.y > 0.) - u.y) / sl.y; if (tf < t) { t = tf; side = 2; } }
      let q = u + sl * t; let r = h21(vec2f(floor(i.uv.z * 255. + .5), dot(i.q, vec4f(13.1, 71.7, 31.3, 47.9)))); // rounded: interpolation leaves the number slightly off
      // warm grey walls, darker up and in the corners; a paler floor
      var room = vec3f(.17, .15, .125) * (.55 + .45 * sat(1. - q.y)) * mix(.8, 1.15, r);
      if (side == 1) { room *= .7; } else if (side == 2) { room = select(vec3f(.065, .06, .054), vec3f(.27, .22, .16) * (1.3 - t), sl.y < 0.); }
      else {
        // back wall: a doorway or a picture, by the window's number
        let dq = abs(q - vec2f(.2 + .6 * fract(r * 5.3), .1)); if (r < .45 && dq.x < .16 && dq.y < .62) { room *= .35; }
        let pq = abs(q - vec2f(.25 + .5 * fract(r * 9.1), .62)); if (r > .6 && pq.x < .17 && pq.y < .13) { room = vec3f(.2, .16, .1) * (.6 + .8 * fract(r * 31.)); }
      }
      o.alb = room * (1. - .45 * t);
      // some windows have a half-drawn curtain (folds fade before aliasing)
      let fu = max(abs(uvx.x), abs(uvy.x));
      if (r > .42) {
        let cu = select(u.x, 1. - u.x, fract(r * 3.7) > .5); let cw = (.2 + .22 * fract(r * 13.3)) * (1. + .05 * sin(u.y * 7. + r * 20.) * u.y);
        let fold = .5 + .5 * sin(cu / cw * 16. + r * 40.);
        let cur = vec3f(.5, .46, .4) * mix(vec3f(1.), vec3f(.85, .92, 1.05), fract(r * 23.)) * mix(.8, .62 + .36 * fold, sat(1. - fu / (cw * .12)));
        o.alb = mix(o.alb, cur, 1. - ss(cw - fu, cw + fu, cu));
      }
    }
  } else if (mat == 7u) {
    let s = vec3f(1., .22, 1.); let A = tri(tNoiseA, i.lp * s, dx * s, dy * s, w, 1.3); let B = tri(tNoiseA, p, dx, dy, w, 4.);
    o.alb = mix(vec3f(.13, .1, .075), vec3f(.3, .27, .22), A.r * A.r * 1.6) * (.6 + .7 * B.a) * (.5 + .5 * i.tint.g); o.rough = .9; o.nb = triN(i.lp * s, dx * s, dy * s, w, 2.2, true) * 1.4;
  } else if (mat == 8u) { o.alb = vec3f(.84, .86, .88); o.metal = 1.; o.rough = .2; }
  else if (mat == 11u) { o.alb = i.tint.rgb * i.tint.rgb * .22; o.rough = .9; o.trans = .2; } // cypress core, planter soil
  else if (mat == 12u) {
    let g = p.xz / .9; let f = min(fract(g), 1. - fract(g)) * .9; let m = marble(p, dx, dy, w, vec3f(0.));
    o.alb = vec3f(.76, .72, .64) * m.rgb * (.95 + .1 * h21(floor(g))) * (1. - .4 * line(min(f.x, f.y), .006, fw)); o.rough = .42; o.nb = triN(p, dx, dy, w, 2.3, false) * .05;
  } else if (mat == 15u) {
    let A = tri(tNoiseA, p, dx, dy, w, .5); let B = tri(tNoiseA, p, dx, dy, w, 2.4);
    o.alb = vec3f(.6, .57, .51) * i.tint.rgb * (.7 + .5 * A.r) * (.8 + .4 * B.a); o.rough = .8; o.nb = triN(p, dx, dy, w, .6, true) * 1.5 + triN(p, dx, dy, w, 3., true) * .5;
    let d = p.y; let wet = 1. - ss(.0, .5, d); o.alb = mix(o.alb, o.alb * .5, wet); o.rough = mix(o.rough, .25, wet); o.alb = mix(o.alb, vec3f(.06, .09, .04), ss(.5, .7, A.g + B.a * .4) * ss(.9, -.2, d));
  } else {
    // mountain stream and fall (uv.x across, uv.y bed steepness): white and streaked when falling, glassy with threads
    // when running; ragged edges move with the flow
    let ac = abs(i.uv.x * 2. - 1.); let stp = i.uv.y; let tm = view.cam.w;
    let A = tri(tNoiseA, vec3f(p.x, p.y * .2 + tm * (.35 + .9 * stp), p.z), dx, dy, w, .4); let B = tri(tNoiseA, vec3f(p.x, p.y * .45 + tm * (.8 + 1.6 * stp), p.z), dx, dy, w, 1.5);
    if (ac + (A.r - .5) * .55 + (B.a - .5) * .3 > .84) { discard; }
    let foam = ss(.3, .62, stp * 1.2 + (A.r - .5) * .9 + (B.r - .5) * .4 + ss(.45, .9, ac) * .35);
    o.alb = mix(vec3f(.1, .2, .19), mix(vec3f(.4, .5, .53), vec3f(.88, .9, .92), ss(.3, .72, A.r * .7 + B.a * .6)), foam); o.rough = mix(.1, .6, foam);
  }
  N = normalize(N - o.nb);
  // specular AA: in-pixel curvature widens the highlight instead of sparkling
  let kr = min(2. * (dot(dnx, dnx) + dot(dny, dny)) * .25, .18);
  let rough = sqrt(sat(sq(o.rough) + kr));
  var g: GO; g.a = vec4f(sqrt(sat3(o.alb)), o.inlay); g.n = vec4f(N, max(rough, .045)); g.m = vec4f(ao, o.metal, o.trans, glass);
  return g;
}
// depth-only pass for plants (High/Medium), then fs runs with depth "equal", so the material is shaded once per
// pixel, not per card layer. EVERY discard in fs reachable by a plant must be mirrored here exactly (LOD dither, mirror
// clip, leaf cutout), or there are holes.
@fragment fn fsDepth(i: VO) {
  let mat = i.mi.x; let tile = max(mat, 32u) - 32u; let luv = atlasUV(tile, i.uv.xy);
  let uvx = dpdx(i.uv.xy); let uvy = dpdy(i.uv.xy);
  let lux = uvx * .245; let luy = uvy * .245; let lq = vec2f(1., 2.); let lg = vec2f(1., 4. / 3.);
  let px = i.clip.xy; let fb = i.mi.y; let nz = ign(px + view.jit.z * 5.588);
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; if ((fb & 128u) != 0u) { if (nz < 1. - f) { discard; } } else if (nz >= f) { discard; } }
  if (REFL && i.wp.y < view.jit.w) { discard; }
  if (mat >= 32u) {
    let c = textureSampleGrad(tLeaf, sLin, luv, lux * lg, luy * lg);
    if (onWall(tile)) {
      let lod = max(0., .5 * log2(min(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.)) { discard; }
    } else {
      let lod = max(0., .5 * log2(max(dot(lux * lq, lux * lq), dot(luy * lq, luy * lq)) * 4194304.));
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - ${LEAFT}) { discard; }
    }
  }
}
`;
// Low (phones): tile GPUs only skip hidden fragments for shaders without discard. So all discards are stripped (LODs
// hard-switch in the vertex stage, streams lose ragged edges, no mirror), and leaves are drawn twice: depth cut out by
// fsPre, then colour where the depth is theirs by fsLeafLow (plainer, never discards). Both must agree on depth exactly:
// the invariant position (INV in quality.js).
const W_GBUF_LOW = W_GBUF.replace(/discard;/g, '') + /*wgsl*/`
@fragment fn fsPre(i: VO) {
  let tile = max(i.mi.x, 32u) - 32u; let uvx = dpdx(i.uv.xy) * .245; let uvy = dpdy(i.uv.xy) * .245; let lq = vec2f(1., 2.);
  let c = textureSample(tLeaf, sLin, atlasUV(tile, i.uv.xy));
  if (i.mi.x >= 32u) {
    let wall = onWall(tile); let ex = dot(uvx * lq, uvx * lq); let ey = dot(uvy * lq, uvy * lq);
    let lod = max(0., .5 * log2(select(max(ex, ey), min(ex, ey), wall) * 4194304.));
    if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - select(${LEAFT}, 0., wall)) { discard; }
  }
}
@fragment fn fsLeafLow(i: VO) -> GO {
  let mat = i.mi.x; let tile = max(mat, 32u) - 32u; let c = textureSample(tLeaf, sLin, atlasUV(tile, i.uv.xy));
  let tn = i.tint.rgb * i.tint.rgb; let v = i.uv.z; var alb = tn * .22; var rough = .9; var trans = .2;
  if (mat == 7u) { alb = vec3f(.19, .16, .125) * (.5 + .5 * i.tint.g); trans = 0.; }
  else if (mat >= 32u) {
    var petal: vec3f; trans = .75;
    if (onWall(tile)) { alb = tn * (.4 + .9 * c.r) * mix(vec3f(1.16, 1.05, .78), vec3f(.8, .94, 1.03), c.b) * (.92 + .16 * fract(v * 7.31)); petal = FLOWERS[u32(i.tint.a * 255. + .5) & 7u] * (.75 + .6 * c.r) * (.82 + .36 * c.b); rough = .42; }
    else { alb = tn * (.55 + .75 * c.r) * mix(vec3f(1.12, 1.03, .85), vec3f(.85, .97, 1.02), v); petal = FLOWERS[u32(i.tint.a * 255. + .5) & 7u] * (.75 + .6 * c.r) * (.85 + .3 * v); rough = .5; }
    if (c.g > .5) { alb = petal; trans = .4; }
  }
  var g: GO; g.a = vec4f(sqrt(sat3(alb)), 0.); g.n = vec4f(normalize(i.n), rough); g.m = vec4f(i.ao, 0., trans, 0.);
  return g;
}
`;

// shaders 3/4: ambient occlusion, deferred lighting, TAA, tone mapping
// sun shadows: a camera cascade and three baked maps (city, shelf, mountains)
const W_SHADOWLIB = /*wgsl*/`
// nine bilinear compares on a fixed grid e apart: a ~5-texel filter with no noise (random discs sizzle under foliage)
fn shTap(t: texture_depth_2d, m: mat4x4f, p: vec3f, e: f32) -> f32 {
  let s = m * vec4f(p, 1.); let uv = vec2f(s.x * .5 + .5, .5 - s.y * .5); var a = 0.;
  // Low: four compares, ~3 texels
  if (LV > 1) { for (var y = 0; y < 2; y++) { for (var x = 0; x < 2; x++) { a += textureSampleCompareLevel(t, sCmp, uv + (vec2f(f32(x), f32(y)) - .5) * e, s.z); } } return a / 4.; }
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { a += textureSampleCompareLevel(t, sCmp, uv + vec2f(f32(x), f32(y)) * e, s.z); } }
  return a / 9.;
}
// 0 at the map box's centre, 1 at any face (depth included)
fn inMap(m: mat4x4f, p: vec3f) -> f32 { let s = m * vec4f(p, 1.); return max(max(abs(s.x), abs(s.y)), abs(s.z * 2. - 1.)); }
// map sizes vary per level (SHN); coarser maps get a proportionally larger normal offset
fn farShadow(p: vec3f, n: vec3f, so: f32) -> f32 {
  if (inMap(view.sm[1], p) < .985) { return shTap(tSh1, view.sm[1], p + n * ((.1 + .3 * so) * ${8192 / SHN[1]}.), 1.5 / ${SHN[1]}.); }
  if (inMap(view.sm[2], p) < .985) { return shTap(tSh2, view.sm[2], p + n * ((.5 + 1.5 * so) * ${4096 / SHN[2]}.), 1.3 / ${SHN[2]}.); }
  if (inMap(view.sm[3], p) < .985) { return shTap(tSh3, view.sm[3], p + n * ((4. + 8. * so) * ${2048 / SHN[3]}.), 1.2 / ${SHN[3]}.); }
  return 1.;
}
fn shadow(p: vec3f, n: vec3f) -> f32 {
  let so = 1. - sat(dot(n, view.sun.xyz));
  if (LV > 1) { return farShadow(p, n, so); } // Low: no cascade, baked maps only
  let e = inMap(view.sm[0], p);
  if (e >= .96) { return farShadow(p, n, so); }
  let s = shTap(tSh0, view.sm[0], p + n * (.03 + .08 * so), 1.6 / ${CASC || 2048}.);
  if (e > .84) { return mix(s, farShadow(p, n, so), (e - .84) / .12); }
  return s;
}
`;
// microfacet reflection, and haze
const W_SHADE = /*wgsl*/`
fn ggxD(nh: f32, a: f32) -> f32 { let d = nh * nh * (a * a - 1.) + 1.; return a * a / (PI * d * d); }
fn ggxV(nl: f32, nv: f32, a: f32) -> f32 { return .5 / (nl * sqrt(nv * nv * (1. - a * a) + a * a) + nv * sqrt(nl * nl * (1. - a * a) + a * a) + 1e-5); }
fn fres(f0: vec3f, vh: f32) -> vec3f { return f0 + (1. - f0) * pow(1. - vh, 5.); }
fn envBRDF(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let r = rough * vec4f(-1., -.0275, -.572, .022) + vec4f(1., .0425, 1.04, -.04);
  let a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; let ab = vec2f(-1.04, 1.04) * a + r.zw;
  return f0 * ab.x + ab.y;
}
// direct sun: energy-conserving diffuse plus GGX specular
fn sunBRDF(N: vec3f, V: vec3f, alb: vec3f, f0: vec3f, rough: f32) -> vec3f {
  let L = view.sun.xyz; let H = normalize(V + L); let nl = sat(dot(N, L)); let nv = max(dot(N, V), 1e-3);
  let a = max(rough * rough, .002); let F = fres(f0, sat(dot(V, H)));
  return (alb * (1. - F) / PI + F * min(ggxD(sat(dot(N, H)), a) * ggxV(nl, nv, a), 60.)) * nl;
}
// aerial perspective: humid haze thinning with height, lit by the horizon sky in that direction
fn hazeOD(ro: vec3f, rd: vec3f, d: f32) -> f32 {
  let k = rd.y / 650.; var od = d; if (abs(k * d) > 1e-3) { od = (1. - exp(-k * d)) / k; }
  return exp(-max(ro.y, 0.) / 650.) * od;
}
fn aerial(c: vec3f, ro: vec3f, rd: vec3f, d: f32) -> vec3f {
  let od = hazeOD(ro, rd, min(d, 150000.));
  let tr = exp(-od * vec3f(3.e-4, 3.4e-4, 4.e-4));
  // near haze is open-sky blue, far haze the horizon's colour, so distant sea and hills dissolve into the sky
  let ins = mix(skyLut(normalize(vec3f(rd.x, max(rd.y, 0.) + .035, rd.z))), skyLut(normalize(vec3f(-view.sun.z, .1, view.sun.x))) * vec3f(.9, 1., 1.12), .62 * exp(-od * 1.5e-4));
  return c * tr + ins * (1. - exp(-od * 3.3e-4));
}
// energy pulse: two rings (the second fainter) running out at 60 m/s, carried by gold inlay, lighting what they pass
fn pulseK(r: f32, x: f32) -> f32 { return exp(-sq((r - 22. - 60. * x) / 14.)) * ss(0., .35, x); }
fn pulseAt(r: f32) -> vec3f {
  let k = (pulseK(r, view.pulse.x) + .55 * pulseK(r, view.pulse.x - .75)) * exp(-r / 420.);
  return mix(vec3f(1., .88, .66), vec3f(.55, .35, 1.), sat(r / 340.)) * k;
}
`;

// ambient occlusion (half resolution, GTAO)
const W_AO = W_COMMON + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var tD: texture_depth_2d;
@group(0) @binding(2) var tG1: texture_2d<f32>;
@group(0) @binding(3) var tG2: texture_2d<f32>;
fn vpos(px: vec2i) -> vec3f {
  let z = view.fwd.w / max(textureLoad(tD, px, 0), 1e-6);
  let ndc = (vec2f(px) + .5) * view.res.zw * vec2f(2., -2.) + vec2f(-1., 1.) - view.jit.xy;
  return vec3f(ndc.x * view.right.w * z, ndc.y * view.up.w * z, z);
}
// foliage neither casts nor takes AO (loose cards make grain no filter removes); leaves have baked AO and the sky map
fn leafy(px: vec2i) -> bool { return textureLoad(tG2, px, 0).b > .35; }
const BAYER = array<u32, 16>(0u, 8u, 2u, 10u, 12u, 4u, 14u, 6u, 3u, 11u, 1u, 9u, 15u, 7u, 13u, 5u);
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = vec2i(fc.xy) * 2; let P = vpos(px);
  if (P.z > 2500. || leafy(px)) { return vec4f(1., P.z, 0., 1.); }
  let nw = textureLoad(tG1, px, 0).xyz; let n = normalize(vec3f(dot(nw, view.right.xyz), dot(nw, view.up.xyz), dot(nw, view.fwd.xyz)));
  let V = normalize(-P); let R = clamp(P.z * .07, 1.1, 5.);
  let rpx = clamp(R * view.res.y * .5 / (view.up.w * P.z), 5., 150.);
  // samples spread by a fixed 4 x 4 pattern (32 directions, 16 offsets); the lighting pass's 4 x 4 box holds each phase
  // once, so the result has no noise in space or time
  let hp = vec2u(fc.xy); let bi = BAYER[(hp.x & 3u) + 4u * (hp.y & 3u)];
  let nz = (f32(bi) + .5) / 16.; let nz2 = (f32((bi * 7u + 5u) & 15u) + .5) / 16.; let mx = vec2i(view.res.xy) - 1;
  var vis = 0.;
  for (var s = 0; s < 3; s++) {
    let phi = (f32(s) + nz) * PI / 3.; let dir = vec2f(cos(phi), sin(phi)); let dv = vec3f(dir, 0.);
    let ortho = dv - dot(dv, V) * V; let axis = normalize(cross(ortho, V));
    let pn = n - axis * dot(n, axis); let pl = length(pn);
    let cn = sat(dot(pn, V) / max(pl, 1e-4)); let ng = sign(dot(ortho, pn)) * acos(cn);
    let low0 = cos(ng + PI * .5); let low1 = cos(ng - PI * .5); var c0 = low0; var c1 = low1;
    for (var j = 0; j < 4; j++) {
      let t = sq((f32(j) + nz2) / 4.) * rpx + 1.5; let so = vec2i(round(vec2f(dir.x, -dir.y) * t));
      let q0 = clamp(px + so, vec2i(0), mx); let q1 = clamp(px - so, vec2i(0), mx);
      let d0 = vpos(q0) - P; let d1 = vpos(q1) - P;
      let l0 = length(d0); let l1 = length(d1);
      // nearby occluders (< 0.2 m) count little, or every moulding gets a dark halo; real corners are found farther out
      if (!leafy(q0)) { c0 = max(c0, mix(low0, dot(d0 / l0, V), sat((R - l0) / (R * .45)) * sat(l0 / .2))); }
      if (!leafy(q1)) { c1 = max(c1, mix(low1, dot(d1 / l1, V), sat((R - l1) / (R * .45)) * sat(l1 / .2))); }
    }
    let h0 = ng + clamp(-acos(clamp(c1, -1., 1.)) - ng, -PI * .5, PI * .5); let h1 = ng + clamp(acos(clamp(c0, -1., 1.)) - ng, -PI * .5, PI * .5);
    vis += pl * ((cn + 2. * h0 * sin(ng) - cos(2. * h0 - ng)) + (cn + 2. * h1 * sin(ng) - cos(2. * h1 - ng))) * .25;
  }
  return vec4f(sat(vis / 3.), P.z, 0., 1.);
}
`;

// light shafts (quarter resolution)
// how much of the haze along each ray is sunlit (baked maps); the lighting pass adds forward scattering for it
const W_VOL = W_COMMON + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sCmp: sampler_comparison;
@group(0) @binding(2) var tD: texture_depth_2d;
@group(0) @binding(3) var tSh1: texture_depth_2d;
@group(0) @binding(4) var tSh2: texture_depth_2d;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = min(vec2i(fc.xy) * 4 + 1, vec2i(view.res.xy) - 1); let dp = textureLoad(tD, px, 0);
  let ndc = (vec2f(px) + .5) * view.res.zw * vec2f(2., -2.) + vec2f(-1., 1.) - view.jit.xy;
  let ray = view.fwd.xyz + view.right.xyz * ndc.x * view.right.w + view.up.xyz * ndc.y * view.up.w; let rl = length(ray);
  let z = view.fwd.w / max(dp, 1e-7); let far = min(z * rl, 800.); let rd = ray / rl;
  let nz = ign(fc.xy + view.jit.z * 7.13); var acc = 0.; const N = 24.;
  for (var i = 0.; i < N; i += 1.) {
    let t = far * (i + nz) / N; let p = view.cam.xyz + rd * t;
    let s1 = view.sm[1] * vec4f(p, 1.); var lit = 1.;
    if (max(abs(s1.x), abs(s1.y)) < .985) { lit = textureSampleCompareLevel(tSh1, sCmp, vec2f(s1.x * .5 + .5, .5 - s1.y * .5), s1.z); }
    else { let s2 = view.sm[2] * vec4f(p, 1.); if (max(abs(s2.x), abs(s2.y)) < .985) { lit = textureSampleCompareLevel(tSh2, sCmp, vec2f(s2.x * .5 + .5, .5 - s2.y * .5), s2.z); } }
    acc += lit * exp(-max(p.y, 0.) / 650.);
  }
  return vec4f(acc / N * far / 800., z, 0., 1.);
}
`;

// deferred lighting
const W_LIGHT = W_COMMON + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sLin: sampler;
@group(0) @binding(2) var sRep: sampler;
@group(0) @binding(3) var sCmp: sampler_comparison;
@group(0) @binding(4) var tG0: texture_2d<f32>;
@group(0) @binding(5) var tG1: texture_2d<f32>;
@group(0) @binding(6) var tG2: texture_2d<f32>;
@group(0) @binding(7) var tD: texture_depth_2d;
@group(0) @binding(8) var tAO: texture_2d<f32>;
@group(0) @binding(9) var tSky: texture_2d<f32>;
@group(0) @binding(10) var tEnv: texture_cube<f32>;
@group(0) @binding(11) var tIrr: texture_cube<f32>;
@group(0) @binding(12) var tSh0: texture_depth_2d;
@group(0) @binding(13) var tSh1: texture_depth_2d;
@group(0) @binding(14) var tSh2: texture_depth_2d;
@group(0) @binding(15) var tSh3: texture_depth_2d;
@group(0) @binding(16) var tWater: texture_2d<f32>;
@group(0) @binding(17) var tNoiseA: texture_2d<f32>;
@group(0) @binding(18) var tTop: texture_2d<f32>;
@group(0) @binding(19) var tVol: texture_2d<f32>;
` + W_SKY + W_SHADOWLIB + W_SHADE + /*wgsl*/`
// SSAO over a 4 x 4 half-res box (one full pattern period, so it cancels), depth-weighted against bleeding
fn ssao(fc: vec2f, z: f32) -> f32 {
  let b = vec2i(floor(fc * .5 - .5)); let mx = vec2i(textureDimensions(tAO)) - 1; var acc = 0.; var ws = 0.;
  for (var y = -1; y <= 2; y++) { for (var x = -1; x <= 2; x++) {
    let r = textureLoad(tAO, clamp(b + vec2i(x, y), vec2i(0), mx), 0).rg;
    let w = 1. / (.02 + abs(r.g - z) / z);
    acc += r.r * w; ws += w;
  } }
  return acc / ws;
}
// sky seen past roofs and crowns, from the top-down height map: darker ambient in streets and under trees
fn skyVis(p: vec3f, n: vec3f) -> f32 {
  let q = p + n * 1.3; let uv = q.xz / 1024. + .5;
  if (max(abs(uv.x - .5), abs(uv.y - .5)) > .495) { return 1.; }
  let o1 = sat((textureSampleLevel(tTop, sLin, uv, ${2 - TOPL}.).r - q.y - .4) / 5.);
  let o2 = sat((textureSampleLevel(tTop, sLin, uv, ${4 - TOPL}.).r - q.y - .8) / 10.);
  let o3 = sat((textureSampleLevel(tTop, sLin, uv, ${5.5 - TOPL}).r - q.y - 1.5) / 22.);
  return (1. - .42 * o1) * (1. - .32 * o2) * (1. - .22 * o3);
}
// what a window mirrors below the sky (the env cube holds only sky): a soft skyline of trees and pale stone over
// paving and lawn, by direction, shifted a little across the city
fn surround(R: vec3f, env: vec3f, wp: vec3f) -> vec3f {
  let az = atan2(R.z, R.x) / (2. * PI); let off = dot(wp.xz, vec2f(.0021, .0013));
  let n = textureSampleLevel(tNoiseA, sRep, vec2f(az * 3. + off, .31 + off), 0.); let m = textureSampleLevel(tNoiseA, sRep, vec2f(az * 11. + off, .67), 0.);
  let top = .2 * n.r + .1 * m.r - .08; let k = 1. - ss(top - .012, top + .012, R.y);
  if (k <= 0.) { return env; }
  let E = textureSampleLevel(tIrr, sLin, vec3f(0., 1., 0.), 0.).rgb + view.sunc.rgb * .1;
  var c = mix(vec3f(.04, .07, .028), vec3f(.5, .46, .39), ss(.5, .56, m.r + .25 * (n.a - .5)) * ss(top - .1, top - .03, R.y) * .8);
  c = mix(c, mix(vec3f(.07, .1, .04), vec3f(.46, .43, .37), ss(.4, .6, n.b + m.a * .5)), ss(-.06, -.3, R.y));
  return mix(env, c * E, k);
}
// sunlit haze in front of the pixel: shaft texture, depth-weighted upsample, times forward scattering
fn shafts(fc: vec2f, z: f32, rd: vec3f) -> vec3f {
  if (view.misc.y > .5) { return vec3f(0.); }
  let mu = dot(rd, view.sun.xyz); let g = .78; let hg = (1. - g * g) / (4. * PI * pow(1. + g * g - 2. * g * mu, 1.5));
  // Low: no shaft texture, haze taken as fully sunlit
  if (LV > 1) { return view.sunc.rgb * (min(hg, .8) * 1.2e-5 + 1e-6) * min(z / max(dot(rd, view.fwd.xyz), 1e-3), 800.) * exp(-max(view.cam.y, 0.) / 650.) * .85; }
  let h = fc * .25 - .5; let b = floor(h); let f = h - b; let mx = vec2i(textureDimensions(tVol)) - 1; var acc = 0.; var ws = 0.;
  for (var k = 0; k < 4; k++) {
    let o = vec2i(k & 1, k >> 1); let r = textureLoad(tVol, clamp(vec2i(b) + o, vec2i(0), mx), 0).rg;
    let w = (mix(1. - f.x, f.x, f32(o.x)) * mix(1. - f.y, f.y, f32(o.y)) + .03) / (.03 + abs(min(r.g, 800.) - min(z, 800.)) / min(z, 800.));
    acc += r.r * w; ws += w;
  }
  return view.sunc.rgb * (min(hg, .8) * 1.2e-5 + 1e-6) * acc / ws * 800.;
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = vec2i(fc.xy); let dp = textureLoad(tD, px, 0);
  let ndc = fc.xy * view.res.zw * vec2f(2., -2.) + vec2f(-1., 1.) - view.jit.xy;
  let ray = view.fwd.xyz + view.right.xyz * ndc.x * view.right.w + view.up.xyz * ndc.y * view.up.w; let rd = normalize(ray);
  if (dp == 0.) {
    // nothing drawn below the horizon: the sea beyond its 95 km mesh, long dissolved into haze, so show the haze
    if (rd.y < 0.) { return vec4f(aerial(vec3f(0.), view.cam.xyz, rd, view.cam.y / max(0. - rd.y, 1e-5)) + shafts(fc.xy, 1e6, rd), 1.); }
    return vec4f(sky(rd, true) + shafts(fc.xy, 1e6, rd), 1.);
  }
  let z = view.fwd.w / dp; let wp = view.cam.xyz + ray * z; let dist = z * length(ray);
  let g0 = textureLoad(tG0, px, 0); let g1 = textureLoad(tG1, px, 0); let g2 = textureLoad(tG2, px, 0);
  let alb = g0.rgb * g0.rgb; let N = normalize(g1.xyz); let rough = g1.a; let metal = g2.g; let trans = g2.b;
  let V = -rd; let L = view.sun.xyz;
  let sh = shadow(wp, N);
  var ao = g2.r;
  if (LV < 2 && view.misc.y < .5) { ao *= pow(ssao(fc.xy, z), 2.3); }
  let sv = skyVis(wp, N);
  // window glass (g2.a): a bit more mirror than real glass, to read face-on
  let glass = g2.a > .5; let f0 = select(mix(vec3f(.04), alb, metal), vec3f(.085), glass); let dc = alb * (1. - metal);
  var sun = view.sunc.rgb * sh;
  // under water: moving caustics from the surface, dimmed with depth
  let r = length(wp.xz); let wl = select(0., ${WATER}, r < 432.); let dep = wl - wp.y;
  var cz = 0.; let pu = pulseAt(r);
  if (dep > -2.6 && (r < 432. || wp.y < 2.2)) {
    // two caustic layers at unrelated scales and angles, warped so they never repeat; mip by pixel size against sizzle
    let q0 = wp.xz + L.xz * dep * 1.1; let wv = textureSampleLevel(tNoiseA, sRep, q0 / 83., 0.).rg - .5; let q = q0 + wv * 7.;
    let cl = max(log2(max(dist * view.up.w * view.res.w * 150., 1.)) - ${Math.log2(512 / WAVEPX)}., 0.); // minus a smaller wave tile's missing levels
    let c1 = textureSampleLevel(tWater, sRep, q / 9.7, cl).b; let c2 = textureSampleLevel(tWater, sRep, vec2f(q.x * .6 + q.y * .8, q.y * .6 - q.x * .8) / 5.3 + .37, cl + .9).b;
    cz = (c1 * .6 + c2 * .5) * (.8 + .9 * wv.x) + .35 * lum(pu) * 6.;
    // refracted sun is steeper than the maps know: ease shadows
    if (dep > 0.) { sun = view.sunc.rgb * mix(sh, 1., .7) * (.3 + 1.5 * cz) * exp(-dep * vec3f(.14, .035, .03)); }
  }
  var col = sunBRDF(N, V, dc, f0, rough) * sun;
  // under water light comes through the whole surface: floors glow with caustics even in the wall's shade
  if (dep > 0.) { col += dc * (textureSampleLevel(tIrr, sLin, vec3f(0., 1., 0.), 0.).rgb * (.5 + 1.6 * cz) + view.sunc.rgb * .05 * (.4 + cz)) * sat(N.y + .45) * g2.r; }
  // light bounced off the water onto the quay walls
  if (dep <= 0. && dep > -2.6 && cz > 0.) {
    let q = vec2f(wp.x + wp.z, wp.y * 1.6 + view.cam.w * .1); let cw = textureSampleLevel(tWater, sRep, q / 6., 0.).b;
    col += dc * view.sunc.rgb * (.03 + .1 * cw * (.5 + cz)) * ss(-2.6, -.1, dep) * (1. - abs(N.y)) * (.35 + .65 * sh) * vec3f(.75, 1., .95);
  }
  // leaves: transmitted light, kept below the reflected level (deep yellow-green, not chalk)
  if (trans > 0.) {
    let back = .25 + .75 * pow(sat(dot(rd, L)), 3.);
    col += dc * vec3f(.95, 1.1, .38) * sun * trans * (sat(-dot(N, L)) * .7 + .3) * back * .3;
    col += dc / PI * sun * trans * sat(dot(N, L) * .5 + .5) * .25;
  }
  // sky and bounce light, multi-bounce AO keeps bright stone's colour
  let aoA = ao * sv; let aa = 2.04 * dc - .33; let bb = -4.8 * dc + .64; let cc = 2.75 * dc + .69;
  let aoc = max(vec3f(aoA), ((aoA * aa + bb) * aoA + cc) * aoA);
  let nv = max(dot(N, V), 1e-3);
  col += dc * textureSampleLevel(tIrr, sLin, N, 0.).rgb * aoc;
  let R = reflect(rd, N); var so = sat(pow(nv + aoA, exp2(-16. * rough - 1.)) - 1. + aoA) * mix(sv, 1., .3);
  var env = textureSampleLevel(tEnv, sLin, R, rough * 5.).rgb;
  // a recessed pane still mirrors what's in front: the reveal dims it only a little
  if (glass) { env = surround(R, env, wp); so = mix(so, 1., .6); }
  col += env * envBRDF(f0, rough, nv) * so;
  // the crystal's own light, close by: breathing and flaring with the pulse
  let lc = vec3f(0., 60., 0.) - wp; let dl = dot(lc, lc);
  col += dc * vec3f(.75, .9, 1.) * (.5 + .5 * view.pulse.y + 1.6 * view.pulse.z) * 28. / (dl + 90.) * sat(dot(N, lc) * inverseSqrt(dl) * .7 + .3) * ao;
  // the pulse runs along gold inlay and sweeps a ring of light near the ground
  col += pu * g0.a * 9. + dc * pu * .55 * exp(-max(wp.y - 12., 0.) / 40.) * (.4 + .6 * ao);
  return vec4f(aerial(col, view.cam.xyz, rd, dist) + shafts(fc.xy, z, rd), 1.);
}
`;

// temporal anti-aliasing
// jittered frames blended into a history reprojected through depth and clamped to the neighbourhood
const W_TAA = W_COMMON + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sLin: sampler;
@group(0) @binding(2) var tC: texture_2d<f32>;
@group(0) @binding(3) var tH: texture_2d<f32>;
@group(0) @binding(4) var tD: texture_depth_2d;
fn tm(c: vec3f) -> vec3f { return c / (1. + lum(c)); }
fn itm(c: vec3f) -> vec3f { return c / max(1. - lum(c), 1e-3); }
fn hist(uv: vec2f) -> vec3f { // Catmull-Rom in five taps
  let sz = view.res.xy; let sp = uv * sz; let tc = floor(sp - .5) + .5; let f = sp - tc;
  let w0 = f * (-.5 + f * (1. - .5 * f)); let w1 = 1. + f * f * (-2.5 + 1.5 * f); let w2 = f * (.5 + f * (2. - 1.5 * f)); let w3 = f * f * (-.5 + .5 * f);
  let w12 = w1 + w2; let t0 = (tc - 1.) / sz; let t3 = (tc + 2.) / sz; let t12 = (tc + w2 / w12) / sz;
  var c = textureSampleLevel(tH, sLin, vec2f(t12.x, t0.y), 0.).rgb * w12.x * w0.y + textureSampleLevel(tH, sLin, vec2f(t0.x, t12.y), 0.).rgb * w0.x * w12.y
        + textureSampleLevel(tH, sLin, t12, 0.).rgb * w12.x * w12.y + textureSampleLevel(tH, sLin, vec2f(t3.x, t12.y), 0.).rgb * w3.x * w12.y
        + textureSampleLevel(tH, sLin, vec2f(t12.x, t3.y), 0.).rgb * w12.x * w3.y;
  return max(c / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), vec3f(0.));
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = vec2i(fc.xy); let mx = vec2i(view.res.xy) - 1; let uv = fc.xy * view.res.zw;
  // nearest depth decides motion, so thin foreground edges keep their history
  var dm = 0.; var om = vec2i(0); var m1 = vec3f(0.); var m2 = vec3f(0.); var cc = vec3f(0.); var mn = vec3f(1e9); var mxc = vec3f(0.);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let q = clamp(px + vec2i(x, y), vec2i(0), mx); let d = textureLoad(tD, q, 0); if (d > dm) { dm = d; om = vec2i(x, y); }
    let c = tm(min(textureLoad(tC, q, 0).rgb, vec3f(4000.))); m1 += c; m2 += c * c; mn = min(mn, c); mxc = max(mxc, c);
    if (x == 0 && y == 0) { cc = c; }
  } }
  let ndc = (fc.xy + vec2f(om)) * view.res.zw * vec2f(2., -2.) + vec2f(-1., 1.) - view.jit.xy;
  let z = view.fwd.w / max(dm, 2e-7);
  let wp = view.cam.xyz + (view.fwd.xyz + view.right.xyz * ndc.x * view.right.w + view.up.xyz * ndc.y * view.up.w) * z;
  let pc = view.pvp * vec4f(wp, 1.); let pn = pc.xy / pc.w;
  let huv = uv + (vec2f(pn.x * .5 + .5, .5 - pn.y * .5) - (vec2f(ndc.x, -ndc.y) * .5 + .5));
  if (view.misc.x > .5 || pc.w <= 0. || any(huv < vec2f(0.)) || any(huv > vec2f(1.))) { return vec4f(itm(cc), 1.); }
  let mu = m1 / 9.; let sg = sqrt(max(m2 / 9. - mu * mu, vec3f(0.)));
  let lo = max(mn, mu - sg * 1.25); let hi = min(mxc, mu + sg * 1.25);
  var h = tm(hist(huv));
  // clip the history into the neighbourhood's range
  let ctr = (lo + hi) * .5; let ext = (hi - lo) * .5 + 1e-5; let v = h - ctr; let u = abs(v / ext); let m = max(u.x, max(u.y, u.z));
  if (m > 1.) { h = ctr + v / m; }
  let sp = length((huv - uv) * view.res.xy);
  return vec4f(itm(mix(h, cc, mix(.08, .2, sat(sp * .2)))), 1.);
}
`;

// final image: bloom, exposure, tone curve, dither
const W_POST = W_COMMON + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sLin: sampler;
@group(0) @binding(2) var tC: texture_2d<f32>;
@group(0) @binding(3) var tB: texture_2d<f32>;
// AgX: rolls bright colours off to white instead of clipping hue
fn agxCurve(x: vec3f) -> vec3f { let x2 = x * x; let x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232; }
fn agx(c: vec3f) -> vec3f {
  let m = mat3x3f(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104);
  let mi = mat3x3f(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116);
  var v = agxCurve((clamp(log2(max(m * c, vec3f(1e-10))), vec3f(-12.47393), vec3f(4.026069)) + 12.47393) / 16.5);
  // look: a little more contrast and saturation
  let l = lum(v); v = pow(max(v, vec3f(0.)), vec3f(1.14)); v = l + 1.3 * (v - l) + (pow(l, 1.14) - l);
  return sat3(mi * v);
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = vec2i(fc.xy); let mx = vec2i(textureDimensions(tC)) - 1; let uv = fc.xy / vec2f(textureDimensions(tC));
  var c = textureLoad(tC, px, 0).rgb;
  // mild sharpening against TAA softness
  let nb = (textureLoad(tC, clamp(px + vec2i(1, 0), vec2i(0), mx), 0).rgb + textureLoad(tC, clamp(px - vec2i(1, 0), vec2i(0), mx), 0).rgb
          + textureLoad(tC, clamp(px + vec2i(0, 1), vec2i(0), mx), 0).rgb + textureLoad(tC, clamp(px - vec2i(0, 1), vec2i(0), mx), 0).rgb) * .25;
  let k = 1. / (1. + lum(c)); let kn = 1. / (1. + lum(nb));
  c = max(c + (c * k - nb * kn) * .3 / k, vec3f(0.));
  let bl = textureSampleLevel(tB, sLin, uv, 0.).rgb;
  c = mix(c, bl, .04);
  // exposure, soft vignette, white balance for the warm low sun
  let q = uv - .5; c *= (1. - dot(q, q) * .3) * view.sunc.w * vec3f(1.07, 1., .9);
  c = agx(c);
  let n = ign(fc.xy) + ign(fc.xy + 37.) - 1.;
  return vec4f(c + n / 255., 1.);
}
`;

// shaders 4/4: water, light-liquid, crystal and glass (after the lit opaque scene, which they refract and mirror)
const W_FX = W_SCENE_VS + /*wgsl*/`
@group(1) @binding(0) var tScene: texture_2d<f32>; // lit scene behind (copy)
@group(1) @binding(1) var tDepth: texture_depth_2d; // its depth (copy)
@group(1) @binding(2) var tRefl: texture_2d<f32>; // the scene mirrored in the canals' water plane
@group(1) @binding(3) var tSky: texture_2d<f32>;
@group(1) @binding(4) var tEnv: texture_cube<f32>;
@group(1) @binding(5) var tSh0: texture_depth_2d;
@group(1) @binding(6) var tSh1: texture_depth_2d;
@group(1) @binding(7) var tSh2: texture_depth_2d;
@group(1) @binding(8) var tSh3: texture_depth_2d;
@group(1) @binding(9) var tWater: texture_2d<f32>;
@group(1) @binding(10) var sCmp: sampler_comparison;
` + W_SKY + W_SHADOWLIB + W_SHADE + /*wgsl*/`
fn viewZ(uv: vec2f) -> f32 { return view.fwd.w / max(textureLoad(tDepth, vec2i(clamp(uv, vec2f(0.), vec2f(.9999)) * view.res.xy), 0), 1e-7); }
fn worldAt(uv: vec2f, z: f32) -> vec3f { let ndc = uv * vec2f(2., -2.) + vec2f(-1., 1.) - view.jit.xy; return view.cam.xyz + (view.fwd.xyz + view.right.xyz * ndc.x * view.right.w + view.up.xyz * ndc.y * view.up.w) * z; }
fn toUV(p: vec3f) -> vec3f { let c = view.vp * vec4f(p, 1.); return vec3f(c.x / c.w * .5 + .5, .5 - c.y / c.w * .5, c.w); }
// SSR for water off the mirror plane (ring pool, sea): march in growing steps, refine, fade at screen edges
fn ssr(p: vec3f, r: vec3f, nz: f32) -> vec4f {
  var t = .4; var st = .5 + nz * .5; var hit = false; var q = vec3f(0.);
  for (var k = 0; k < ${SSRN}; k++) {
    t += st; q = toUV(p + r * t);
    if (q.z <= 0. || q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) { return vec4f(0.); }
    let d = viewZ(q.xy);
    if (q.z > d + .02) { if (q.z - d < max(st * 2.5, 1.5)) { hit = true; } break; }
    st *= ${QL(1.28, 1.48, 1.48)};
  }
  if (!hit) { return vec4f(0.); }
  var lo = t - st; var hi = t;
  for (var k = 0; k < 5; k++) { let m = (lo + hi) * .5; q = toUV(p + r * m); if (q.z > viewZ(q.xy)) { hi = m; } else { lo = m; } }
  q = toUV(p + r * hi);
  let e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y));
  return vec4f(textureSampleLevel(tScene, sLin, q.xy, 0.).rgb, ss(0., .08, e));
}
struct FO { @location(0) c: vec4f }
`;
// polished stone: screen-space reflections
// full-screen pass: on smooth surfaces march the mirrored ray and replace the sky reflection with what is there
const W_POLISH = W_COMMON + W_FS + /*wgsl*/`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sLin: sampler;
@group(0) @binding(2) var tScene: texture_2d<f32>;
@group(0) @binding(3) var tDepth: texture_depth_2d;
@group(0) @binding(4) var tG1: texture_2d<f32>;
@group(0) @binding(5) var tG2: texture_2d<f32>;
@group(0) @binding(6) var tEnv: texture_cube<f32>;
fn viewZ(uv: vec2f) -> f32 { return view.fwd.w / max(textureLoad(tDepth, vec2i(clamp(uv, vec2f(0.), vec2f(.9999)) * view.res.xy), 0), 1e-7); }
fn toUV(p: vec3f) -> vec3f { let c = view.vp * vec4f(p, 1.); return vec3f(c.x / c.w * .5 + .5, .5 - c.y / c.w * .5, c.w); }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = vec2i(fc.xy); let g1 = textureLoad(tG1, px, 0); let dp = textureLoad(tDepth, px, 0);
  if (dp == 0. || g1.a > .32) { return vec4f(0.); }
  let g2 = textureLoad(tG2, px, 0); if (g2.b > 0. || g2.a > .5) { return vec4f(0.); } // not leaves, not window glass (it has its own)
  let ndc = fc.xy * view.res.zw * vec2f(2., -2.) + vec2f(-1., 1.) - view.jit.xy;
  let ray = view.fwd.xyz + view.right.xyz * ndc.x * view.right.w + view.up.xyz * ndc.y * view.up.w; let rd = normalize(ray);
  let z = view.fwd.w / dp; if (z > 400.) { return vec4f(0.); }
  let N = normalize(g1.xyz); let p = view.cam.xyz + ray * z + N * .02; let nv = max(dot(N, -rd), 1e-3);
  // ray spread by roughness; TAA turns it into blur
  let nz = ign(fc.xy + view.jit.z * 5.588); let nz2 = ign(fc.xy + 71. + view.jit.z * 3.17);
  let R = normalize(reflect(rd, N) + (vec3f(nz, nz2, fract(nz * 7.3 + nz2)) - .5) * g1.a * .5);
  var t = .1; var st = .2 + nz * .2; var hit = false; var q = vec3f(0.);
  for (var k = 0; k < ${SSRN}; k++) {
    t += st; q = toUV(p + R * t);
    if (q.z <= 0. || q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) { return vec4f(0.); }
    let d = viewZ(q.xy);
    if (q.z > d + .03) { if (q.z - d < max(st * 2.5, 1.)) { hit = true; } break; }
    st *= ${QL(1.3, 1.5, 1.5)};
  }
  if (!hit) { return vec4f(0.); }
  var lo = t - st; var hi = t;
  for (var k = 0; k < 4; k++) { let m = (lo + hi) * .5; q = toUV(p + R * m); if (q.z > viewZ(q.xy)) { hi = m; } else { lo = m; } }
  q = toUV(p + R * hi);
  let e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y));
  let F = .06 + .94 * pow(1. - nv, 5.);
  let k = F * (1. - g1.a / .32) * ss(0., .08, e) * g2.r;
  return vec4f((min(textureSampleLevel(tScene, sLin, q.xy, 0.).rgb, vec3f(30.)) - textureSampleLevel(tEnv, sLin, R, g1.a * 5.).rgb) * k, 0.);
}
`;
const W_FX2 = /*wgsl*/`

// water
// uv.x: 0 canal water, 1 indigo light-liquid, 2 sea, 3 cascade sheet
@fragment fn fsWater(i: VO) -> FO {
  let kind = u32(i.uv.x * 255. + .5); let p = i.wp; let fc = i.clip.xy; let suv = fc * view.res.zw;
  let dx = dpdx(p.xz); let dy = dpdy(p.xz); let fw = max(length(dx), length(dy));
  let toC = view.cam.xyz - p; let dist = length(toC); let V = toC / dist; let rd = -V;
  let nz = ign(fc + view.jit.z * 5.588); let r = length(p.xz); let L = view.sun.xyz;
  let pl = lum(pulseAt(r));
  // surface slope from the wave texture at two or three scales
  var sl = vec2f(0.); var rough2 = .0006;
  if (kind == 2u) {
    let dx = dx * 3.; let dy = dy * 3.; // softer than one pixel: the open sea must never sizzle
    // three chop layers, turned and scaled so tiles never align, on a long swell
    let r1 = mat2x2f(.8, .6, -.6, .8); let r2 = mat2x2f(.34, -.94, .94, .34); let tm = view.cam.w;
    // large drifting noise tile; lost fine waves become roughness below
    let a = textureSampleGrad(tNoiseN, sRep, p.xz / 173. + vec2f(.0031, .0017) * tm, dx / 173., dy / 173.).ba - .5;
    let b = r1 * (textureSampleGrad(tNoiseN, sRep, (p.xz * r1) / 67. - vec2f(.004, .0022) * tm, (dx * r1) / 67., (dy * r1) / 67.).rg - .5);
    let c = r2 * (textureSampleGrad(tNoiseN, sRep, (p.xz * r2) / 23. + vec2f(.009, -.005) * tm, (dx * r2) / 23., (dy * r2) / 23.).rg - .5);
    let d = textureSampleGrad(tNoiseN, sRep, p.zx / 7.3 + vec2f(-.017, .02) * tm, dx.yx / 7.3, dy.yx / 7.3).gr - .5;
    // the swell (the same trains that move the mesh), each until finer than a pixel
    let sw = seaWave(p.xz, vec4f(1.) / (vec4f(1.) + sq(fw * 1.3) * vec4f(.034, .09, .233, .616)));
    sl = a * .28 + b * .5 + c * .45 + d * .3 + sw.yz;
    // sub-pixel waves become roughness: far water is a silky sheen, not glitter
    rough2 = .004 + .05 * sat(fw / 3.) + .05 * sat(fw / 14.) + .05 * sat(fw / 60.);
  } else {
    let k = select(1., .45, kind == 1u);
    // three wave-tile layers at unrelated scales and angles, pushed by slow noise into calmer and livelier patches
    let n1 = textureSampleGrad(tNoiseA, sRep, p.xz / 71., dx / 71., dy / 71.).r; let n2 = textureSampleGrad(tNoiseA, sRep, p.zx / 53. + .37, dx.yx / 53., dy.yx / 53.).r;
    let q = p.xz + (vec2f(n1, n2) - .5) * 9.;
    let r1 = mat2x2f(.8, .6, -.6, .8); let r2 = mat2x2f(.34, -.94, .94, .34);
    let a = textureSampleGrad(tWater, sRep, q / 11.3, dx / 11.3, dy / 11.3).rg;
    let b = r1 * textureSampleGrad(tWater, sRep, (q * r1) / 5.9 + .31, (dx * r1) / 5.9, (dy * r1) / 5.9).rg;
    let c = r2 * textureSampleGrad(tWater, sRep, (q * r2) / 3.1 + .7, (dx * r2) / 3.1, (dy * r2) / 3.1).rg;
    sl = (a * .5 + b * .34 + c * .2) * k * (.6 + .9 * n2);
    // the pulse sends a soft ring across the water
    let rw = 22. + 60. * view.pulse.x; sl += normalize(p.xz) * sin((r - rw) * .9) * exp(-sq((r - rw) / 9.)) * .05 * exp(-r / 300.);
    rough2 = .0004 + (.006 * sat(fw / .9) + .004 * sat(fw / 2.5)) * k * k;
  }
  let N = normalize(vec3f(-sl.x, 1., -sl.y)); let nv = max(dot(N, V), 1e-3);
  let F = .02 + .98 * pow(1. - nv, 5.);
  // under the surface: the scene behind, bent and coloured by the water depth
  let zs = viewZ(suv); let zw = 1. / i.clip.w; let thick0 = max(zs - zw, 0.); // fragment w is 1 / view depth
  var uv2 = suv + N.xz * vec2f(1., -1.) * .035 * sat(thick0 * .6) / (1. + dist * .02);
  var z2 = viewZ(uv2); if (z2 < zw) { uv2 = suv; z2 = zs; }
  let bed = worldAt(uv2, z2); let path = max(z2 - zw, 0.) * dist / zw; let depth = max(p.y - bed.y, 0.);
  var under = textureSampleLevel(tScene, sLin, uv2, 0.).rgb; var sig: vec3f; var scat: vec3f; var sA = .2;
  let amb = skyLut(vec3f(0., 1., 0.)) * 1.6 + view.sunc.rgb * .12;
  let shw = shadow(p, vec3f(0., 1., 0.));
  if (kind == 0u) { sig = vec3f(.26, .045, .04); scat = vec3f(.0, .035, .04) * amb; sA = .05; }
  else if (kind == 1u) { sig = vec3f(2.4, 3., 1.3); scat = vec3f(.011, .006, .12) * (.35 + .65 * shw); sA = 2.5; }
  else { sig = vec3f(.4, .08, .06); scat = vec3f(.001, .012, .028) * amb * (1. + 1.4 * sat(p.y * 2. + .15)); sA = .1; } // crests let more light through
  under = under * exp(-sig * (path + depth * .6)) + scat * (1. - exp(-sA * path));
  // what it mirrors
  let R = reflect(rd, N); var refl: vec3f;
  let Rs = normalize(vec3f(R.x, abs(R.y) + .003, R.z));
  if (kind < 2u && abs(p.y - ${WATER}) < .05 && view.misc.y < .5 && view.pulse.w > 0.) {
    let ruv = vec2f(suv.x, 1. - suv.y) + N.xz * vec2f(1., 1.) * (.05 / (1. + dist * .015)) * vec2f(view.res.y / view.res.x, 1.) * 2.;
    refl = textureSampleLevel(tRefl, sLin, ruv, 0.).rgb;
    // pulse.w fades the mirror into the sky's reflection on the way up
    if (view.pulse.w < 1.) { refl = mix(textureSampleLevel(tEnv, sLin, Rs, 1.).rgb, refl, view.pulse.w); }
  } else {
    // sky blurred by sub-pixel waves: far water a calm sheen
    refl = textureSampleLevel(tEnv, sLin, Rs, clamp(sqrt(rough2) * 9., 0., 3.5)).rgb;
    if (LV < 2 && view.misc.y < .5 && fw < 1.5) { let h = ssr(p, Rs, nz); refl = mix(refl, h.rgb, h.a * (1. - ss(.7, 1.5, fw))); }
  }
  if (kind == 1u) { refl *= vec3f(.2, .17, .5); } // dark mirror, violet cast
  var col = mix(under, refl, select(F, min(F, .55), kind == 1u));
  // dark line where water meets stone
  if (kind < 2u) { col *= mix(.5, 1., ss(0., .35, thick0)); }
  // sun glitter
  let sh = shw;
  let H = normalize(V + L); let a = max(rough2 * 2., .0008);
  col += view.sunc.rgb * sh * min(ggxD(sat(dot(N, H)), sqrt(a)) * ggxV(sat(dot(N, L)), nv, sqrt(a)), select(90., 30., kind == 2u)) * sat(dot(N, L)) * (.02 + .98 * pow(1. - sat(dot(V, H)), 5.));
  if (kind == 1u) {
    // light-liquid: three layers of violet and rose filaments drifting round the ring at their own speeds, stirred by a
    // swirl, with brightness waves and breathing. Whole-number texture turns around the ring avoid a seam where the angle wraps.
    let nt = select(select(select(82., 56., r < 80.), 46., r < 65.), 25., r < 50.); let an = atan2(p.z, p.x) / (2. * PI); let rv = r / 8.;
    let fdx = vec2f(fw / 30., 0.); let fdy = vec2f(0., fw / 30.); let tm = view.cam.w; let fl = tm * .03;
    let sw = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(nt * .07), rv * .11) + vec2f(fl * .5, tm * .011), fdx, fdy).rg - .5;
    let f1 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(nt * .13), rv * .27) + vec2f(fl, tm * .004) + sw * .14 + sl * .05, fdx, fdy).b;
    let f2 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(nt * .21), rv * .43) + vec2f(fl * 1.7, .3 - tm * .009) - sw * .11 - sl * .04, fdx, fdy).b;
    let f3 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(nt * .47), rv * .93) + vec2f(fl * 2.8, tm * .017) + sw * .2, fdx * 2., fdy * 2.).b;
    let wave = .72 + .28 * sin(r * .22 - tm * 1.5 + sw.x * 5.);
    let glow = (f1 * .9 + f2 * .7 + f3 * .4) * wave * (.4 + 1.6 * exp(-r / 45.) + .35 * view.pulse.y + .8 * view.pulse.z) * (1. + 4. * pl) + pl * 1.2;
    col += mix(vec3f(.5, .28, 1.), vec3f(1., .4, .62), sat(f2 * 1.4)) * glow * .6 * (1. - F);
  } else if (kind == 2u) {
    // thin foam at the shore
    let f = textureSampleGrad(tNoiseA, sRep, p.xz / 5. + vec2f(view.cam.w * .02), dx / 5., dy / 5.);
    let edge = ss(.55, .0, depth + (f.r - .5) * .5 + .12 * sin(view.cam.w * .7 + f.a * 6.)) * ss(.25, .6, f.g + f.a * .5);
    col = mix(col, amb * .55 + view.sunc.rgb * sh * .22, edge * .8);
  } else { col += vec3f(.4, .9, .85) * pl * .25; }
  return FO(vec4f(aerial(col, view.cam.xyz, rd, dist), 1.));
}
// podium falls: sheet, foam, mist (uv.x = 3, 4, 5; see meshCascades)
@fragment fn fsCascade(i: VO) -> FO {
  let kind = u32(i.uv.x * 255. + .5); let p = i.wp; let fc = i.clip.xy; let toC = view.cam.xyz - p; let dist = length(toC); let V = toC / dist; let r = length(p.xz);
  // whole-number texture turns around the tier: no seam where the angle wraps
  let an = atan2(p.z, p.x) / (2. * PI); let cir = 2. * PI * round(r); let t = view.cam.w;
  let dq = vec2f(length(dpdx(p)), length(dpdy(p)));
  var N = normalize(i.n); if (dot(N, V) < 0.) { N = -N; }
  let sh = shadow(p, N); let pl = lum(pulseAt(r)); let live = .4 + 1.6 * exp(-r / 45.) + .35 * view.pulse.y + .8 * view.pulse.z;
  // froth and mist: droplets, pale lilac in sky and sun light, with a little of the liquid's glow
  let froth = vec3f(.5, .45, .8) * (skyLut(vec3f(0., 1., 0.)) * .8 + view.sunc.rgb * (.02 + .07 * sh)) + vec3f(.42, .25, 1.) * (.1 + .1 * live) * (1. + 3. * pl);
  var col: vec3f; var al: f32;
  if (kind == 3u) {
    let h = i.uv.z * 16.; let hb = i.uv.y * 16.; // metres fallen from the lip, metres left to the pool
    // falling liquid speeds up: patterns laid out in (angle, tau = sqrt(h)) slide along tau, fine and slow at the lip,
    // long and fast at the foot
    let tau = sqrt(h + .06); let gv = dq.y * .5 / tau;
    let a = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / 3.3), tau * .21 - t * .13), vec2f(dq.x / 3.3, 0.), vec2f(0., gv * .21));
    let b = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / .8), tau * .5 - t * .3), vec2f(dq.x / .8, 0.), vec2f(0., gv * .5));
    // strands the sheet gathers into, fixed across the fall
    let s1 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / 1.7), tau * .035 - t * .02), vec2f(dq.x / 1.7, 0.), vec2f(0., gv * .035));
    // the moat's filaments, drawn out and sliding down
    let f1 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / 16.), tau * .07 - t * .045), vec2f(dq.x / 16., 0.), vec2f(0., gv * .07)).b;
    let f2 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / 9.5) + .3, tau * .12 - t * .08), vec2f(dq.x / 9.5, 0.), vec2f(0., gv * .12)).b;
    // a smooth dark film at the lip; falling, it breaks into glowing frothy ropes with thin dark film between
    let grow = ss(.15, 3.5, h); let rope = ss(.42, .7, s1.r + (b.r - .5) * .35) * grow; let thin = ss(.55, .3, s1.r + (a.r - .5) * .3) * grow;
    let tg = normalize(vec3f(-N.z, 0., N.x)); N = normalize(N + tg * ((a.r - .5) * .3 + (b.a - .5) * (.12 + .75 * grow)) + vec3f(0., (b.r - .5) * .25 * grow, 0.));
    let nv = max(dot(N, V), 1e-3); let F = .03 + .97 * pow(1. - nv, 5.);
    // the same liquid as the moat: indigo body, glowing filaments, violet-cast mirror, only a narrow sun glint
    col = vec3f(.011, .006, .12) * (.35 + .65 * sh) * (.75 + .5 * a.r) * (1. - .5 * thin);
    // filaments show little in the squeezed film at the lip
    let glow = (f1 * .9 + f2 * .7) * live * (1. + 4. * pl) * mix(.25, 1., ss(.2, 2.5, h)) + pl * 1.2;
    col += mix(vec3f(.5, .28, 1.), vec3f(1., .4, .62), sat(f2 * 1.4)) * glow * .45 * (.55 + .7 * rope);
    col += vec3f(.4, .25, 1.) * rope * (.07 + .16 * b.r) * (.8 + .5 * view.pulse.y);
    col = col * (1. - F) + sky(reflect(-V, N), false) * vec3f(.2, .17, .5) * min(F, .55) * (1. - .6 * rope);
    col += view.sunc.rgb * sh * sunBRDF(N, V, vec3f(.01, .005, .05), vec3f(.03), mix(.1, .32, rope)) * .2;
    // the last stretch before the pool churns to froth
    let foot = ss(min(2.4, .28 * (h + hb)) * (.55 + .9 * a.r), 0., hb) * (.72 + .2 * rope + .28 * b.a);
    col = mix(col, froth * (.7 + .5 * b.r), sat(foot));
    // one continuous sheet hiding the marble (a tenth of sunlit marble showing turns it pale); clear only at the slot
    al = min(.95 + .05 * a.r, 1.) * mix(.7, 1., ss(0., .12, h));
  } else if (kind == 4u) {
    // foam: thick where the sheet lands, torn into patches further out
    let tv = i.uv.z; let gr = dq.x / 4.;
    let n1 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / 1.9), tv * .7 - t * .09), vec2f(dq.x / 1.9, 0.), vec2f(0., gr * .7));
    let n2 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / .6) + .3, tv * 2.2 - t * .23), vec2f(dq.x / .6, 0.), vec2f(0., gr * 2.2));
    let dens = sq(1. - tv); let cov = n1.r * .65 + n2.a * .45 + .12 * sin(t * 1.7 + n1.a * 9.) * dens;
    al = ss(.66 - .6 * dens, .8 - .45 * dens, cov) * ss(1., .8, tv) * (.55 + .45 * i.uv.y) * .9;
    col = froth * (.75 + .5 * n2.r) * (.8 + .3 * dens);
  } else {
    // mist: billows rising and thinning; soft against stone, gone where a shell is seen edge-on
    let tv = i.uv.z;
    let m1 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / 6.), tv * .5 - t * .05), vec2f(dq.x / 6., 0.), vec2f(0., dq.y * .12)).r;
    let m2 = textureSampleGrad(tNoiseA, sRep, vec2f(an * round(cir / 2.3) + .4, tv * 1.1 - t * .11), vec2f(dq.x / 2.3, 0.), vec2f(0., dq.y * .3)).r;
    var soft = 1.; if (view.misc.y < .5) { soft = sat((viewZ(fc * view.res.zw) - 1. / i.clip.w) / .8); }
    al = ss(.2 + .75 * tv, .7 + .55 * tv, m1 * .75 + m2 * .65 + .1) * (1. - tv * tv) * ss(.08, .5, abs(dot(N, V))) * soft * (.3 + .3 * i.uv.y);
    col = froth * (.8 + .4 * m2);
  }
  return FO(vec4f(aerial(col, view.cam.xyz, -V, dist) * al, al));
}

// crystal
// clear quartz: refracted in, across and out (or mirrored inside), so each facet shows a shifted piece of the
// world behind. uv.x: 0 prism, 1 petal or panel.
const HEXN = array<vec2f, 6>(vec2f(1., 0.), vec2f(.5, .866), vec2f(-.5, .866), vec2f(-1., 0.), vec2f(-.5, -.866), vec2f(.5, -.866));
fn behind(pe: vec3f, d: vec3f, zf: f32, disp: f32, far: f32) -> vec3f {
  let env = textureSampleLevel(tEnv, sLin, d, 0.).rgb;
  if (view.misc.y > .5) { return env; }
  let q = toUV(pe + d * far); let s0 = toUV(pe);
  if (q.z <= 0.) { return env; }
  let e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)); if (e <= 0.) { return env; }
  if (viewZ(q.xy) < zf - .5) { return env; }
  // red and blue leave at slightly different angles: spectral fringes
  var o = q.xy - s0.xy; o = o / max(length(o), 1e-4) * min(length(o), .05) * disp;
  let c = vec3f(textureSampleLevel(tScene, sLin, q.xy - o, 0.).r, textureSampleLevel(tScene, sLin, q.xy, 0.).g, textureSampleLevel(tScene, sLin, q.xy + o, 0.).b);
  return mix(env, c, ss(0., .06, e));
}
@fragment fn fsCrystal(i: VO) -> FO {
  let p = i.wp; let fc = i.clip.xy; let toC = view.cam.xyz - p; let dist = length(toC); let V = toC / dist; let rd = -V;
  var N = normalize(i.n); let slab = i.uv.x > .002; if (dot(N, V) < 0.) { N = -N; }
  let fwp = max(length(dpdx(p)), length(dpdy(p)));
  let qc = vec4f(-i.q.xyz, i.q.w); let size = i.sc.w; let s = clamp(size / 100., .08, 1.4);
  let nz = ign(fc + view.jit.z * 5.588);
  // LOD cross-fade, the G-buffer's dither
  let fb = i.mi.y;
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; if ((fb & 128u) != 0u) { if (nz < 1. - f) { discard; } } else if (nz >= f) { discard; } }
  let nv = max(dot(N, V), 1e-3); let F = .045 + .955 * pow(1. - nv, 5.);
  let R = reflect(rd, N);
  var col = textureSampleLevel(tEnv, sLin, R, .6).rgb * F;
  let sh = shadow(p, N); let L = view.sun.xyz; let H = normalize(V + L);
  col += view.sunc.rgb * sh * (min(ggxD(sat(dot(N, H)), .01), 300.) + min(ggxD(sat(dot(N, H)), .3), 8.)) * .25 * sat(dot(N, L)) * F;
  // into the crystal
  let d1 = refract(rd, N, 1. / 1.52); let o = i.lp * i.sc.xyz; let dl = qrot(qc, d1); let nl = qrot(qc, N);
  var tex = 1.; var ne = -nl;
  if (!slab) {
    let ap = max(dot(o.xz, normalize(nl.xz + 1e-5)), .3); tex = 1e9;
    for (var k = 0; k < 6; k++) { let dn = dot(dl.xz, HEXN[k]); if (dn > 1e-4) { let t = (ap * 1.02 - dot(o.xz, HEXN[k])) / dn; if (t < tex) { tex = t; ne = vec3f(HEXN[k].x, .05, HEXN[k].y); } } }
    tex = min(tex, ap * 6.);
  } else {
    // petals exit through their far face's mirrored facet; thin panels through a nearly flat back
    ne = normalize(vec3f(nl.x * .45, nl.y * .45, -nl.z)); if (size < 6.) { ne = normalize(vec3f(nl.x * .25, nl.y * .25, -sign(nl.z))); }
    tex = i.uv.y * i.sc.x / max(abs(dl.z), .25);
  }
  let oe = o + dl * tex; let pe = p + d1 * tex; let nw = qrot(i.q, normalize(ne));
  var d2 = refract(d1, -nw, 1.52); var inner = 0.;
  if (dot(d2, d2) < .5) { d2 = reflect(d1, -nw); inner = 1.; } // total internal reflection
  // a tone per facet from its normal (offsets keep floor() off exact zeros, which made facets sizzle)
  let facet = h21(floor(nw.xz * 3.1 + nw.y * 1.7 + .23) + floor(nl.xz * 2.3 + .37));
  // the crystals breathe with the city and flash as the pulse passes
  let live = .55 + .45 * view.pulse.y + 1.2 * view.pulse.z; let pu = pulseAt(length(p.xz));
  let tint = mix(vec3f(.86, 1., .99), vec3f(.95, .9, 1.03), facet) * exp(-tex * vec3f(.012, .003, .004));
  var bg: vec3f;
  if (slab && size < 6. && view.misc.y < .5) {
    // thin panels: the scene behind nudged by facet tilt, a hint of dispersion
    let q = fc * view.res.zw + vec2f(nl.x, -nl.y) * .045 / (1. + dist * .08); let e = vec2f(nl.x, -nl.y) * .0012;
    bg = vec3f(textureSampleLevel(tScene, sLin, q - e, 0.).r, textureSampleLevel(tScene, sLin, q, 0.).g, textureSampleLevel(tScene, sLin, q + e, 0.).b) * tint;
  } else { bg = behind(pe, d2, 1. / i.clip.w, select(.012 + .06 * sq(1. - nv), .012, slab), select(90., 3.5, slab)) * tint * mix(1., .8, inner); }
  // fracture veils: planes of trapped light, each catching the sky at its own angle
  var veil = 0.;
  for (var k = 0; k < 2; k++) {
    let pn = normalize(select(vec3f(.62, .55, .56), vec3f(-.5, .7, .51), k == 1)); let sp = select(17., 11., k == 1) * (.4 + s * 1.2);
    let a0 = dot(o, pn) / sp; let a1 = dot(oe, pn) / sp;
    if (floor(a0) != floor(a1)) {
      let pk = max(floor(a0), floor(a1)); let t = (pk * sp - dot(o, pn)) / dot(dl, pn); let hp = o + dl * t;
      let m = textureSampleLevel(tNoiseA, sRep, (hp.xy + hp.zz * vec2f(.6, -.4)) / (9. * (.4 + s)) + pk * .37 + view.cam.w * vec2f(.004, .011), 1.5); // veils drift slowly upwards
      let v = ss(.5, .72, m.r) * (.5 + .5 * m.b) + .25 * ss(.6, .9, m.g);
      veil += v * (.35 + .65 * pow(1. - abs(dot(dl, pn)), 2.));
      bg += textureSampleLevel(tEnv, sLin, qrot(i.q, reflect(dl, pn)), 1.5).rgb * v * .3;
    }
  }
  // core: a soft white glow along the axis, strongest low, breathing
  if (!slab) {
    let dxz = max(dot(dl.xz, dl.xz), 1e-4); let tc = clamp(-dot(o.xz, dl.xz) / dxz, 0., tex); let pc = o + dl * tc;
    let ap = max(dot(o.xz, normalize(nl.xz + 1e-5)), .3);
    // light climbs the axis in slow waves
    let g = exp(-dot(pc.xz, pc.xz) / sq(ap * .3)) * (.2 + .8 * exp(-max(pc.y / size, 0.) * 2.6)) * live * (.72 + .28 * sin(pc.y * .16 - view.cam.w * 1.1));
    bg += vec3f(.88, .97, 1.) * g * view.sunc.g * .3;
  }
  // the great crystal answers each pulse: clear most of the cycle, a white glow builds in the whole body over the last
  // seconds, then one bright flash gone in half a second as the ring leaves. Added light, never a tint.
  var memit = vec3f(0.);
  if (!slab && dot(p.xz, p.xz) < 100.) {
    let tp = view.pulse.x; let amt = select(pow(ss(${PULSE - 4.5}, ${PULSE}., tp), 1.6), 2.3 * exp(-tp / .2), tp < ${PULSE / 2}.);
    // brighter veils drift up through it, so the glow is alive
    let pm = o + dl * tex * .4; let fa = atan2(pm.z, pm.x) / (2. * PI); let tm = view.cam.w;
    let f1 = textureSampleLevel(tNoiseA, sRep, vec2f(fa * 2. + pm.y * .004, pm.y * .011 - tm * .035), 1.).b;
    let f2 = textureSampleLevel(tNoiseA, sRep, vec2f(fa * 3. + .4 - pm.y * .006, pm.y * .019 - tm * .06), 1.).b;
    // added below, once the rest of the body is in place
    memit = vec3f(.92, .97, 1.) * amt * (.42 + .5 * f1 + .35 * f2 + .5 * veil) * view.sunc.g * .17;
  }
  // light caught in the body: quartz is never dark; grows with distance as inner planes average out
  bg += (view.sunc.rgb * (.03 + .06 * sh) + skyLut(vec3f(0., 1., 0.)) * .04) * vec3f(.92, .98, 1.) * (.5 + 1.5 * veil) * select(1., .4, slab) * (1. + min(dist / 300., 1.5)) * (.55 + .6 * live);
  bg += pu * vec3f(.9, .95, 1.) * (.8 + 2. * veil) * select(1., .5, slab && size < 6.);
  // internal planes on two lattices: some cells mirror another part of the world (horizon, zenith, ground), giving
  // depth; a rare one flashes with the sun
  {
    let pm = o + dl * tex * .45; let Ls = clamp(size * .05, .35, 5.);
    for (var k = 0; k < 2; k++) {
      // long axial planes, lit, dark or clear, each fading across its width like a mirror turning away
      let a1 = HEXN[k * 2]; let u = vec2f(dot(pm.xz, a1) + pm.y * .22, pm.y * .3 - dot(pm.xz, vec2f(-a1.y, a1.x)) * .4) / (Ls * (1. + f32(k) * .7)) + f32(k) * 7.3 + dot(dl.xz, a1) * 1.5;
      let id = floor(u) + f32(k) * 17.; let hs = h22(id); let fu = fract(u); let kind = h21(id + 9.);
      // each plane brightens and dims on its own slow clock
      let ramp = mix(fu.x, 1. - fu.x, step(.5, hs.y)) * ss(0., .08, min(fu.y, 1. - fu.y)) * (.72 + .28 * sin(view.cam.w * (.5 + hs.x) + hs.y * 40.)); let on = select(1., 0., slab);
      bg = mix(bg, bg * vec3f(.3, .36, .46), ss(.72, .8, kind) * ramp * .8 * on);
      bg += (view.sunc.rgb * (.05 + .16 * sh) + skyLut(vec3f(view.sun.x, .3, view.sun.z)) * .12) * ss(.3, .22, kind) * ramp * (.5 + hs.x) * on;
    }
  }
  bg += memit;
  // sun-side facets bright, the others deep
  let ft =.55 + .8 * sat(dot(N, normalize(vec3f(L.x, .25, L.z))) * .5 + .5) + select(0., .5 * (facet - .5), slab);
  bg *= ft; col *= .7 + .5 * ft;
  // spectral fringes at grazing angles; facet sparkle on small panels
  col += (.5 + .5 * cos(6.283 * (dot(p, vec3f(.21, .13, .17)) + vec3f(0., .33, .67)))) * pow(1. - nv, 4.) * lum(textureSampleLevel(tEnv, sLin, R, 1.).rgb) * .22;
  if (slab && size < 6.) { col += textureSampleLevel(tEnv, sLin, R, 0.).rgb * (.08 + .5 * facet * facet); }
  // slightly rounded long edges catch the brightest sky
  if (!slab) {
    let ap = max(dot(o.xz, normalize(nl.xz + 1e-5)), .3); let an = atan2(o.z, o.x) / (PI / 3.); let ed = (.5 - abs(fract(an) - .5)) * (PI / 3.) * ap * 1.15;
    col += (textureSampleLevel(tEnv, sLin, normalize(vec3f(view.sun.x, .25, view.sun.z) + N), 1.).rgb * .55 + view.sunc.rgb * .05 * sh) * sat((min(ed + fwp * .5, .07) - max(ed - fwp * .5, -.07)) / fwp);
  }
  // forward scattering when standing against the sun
  bg += view.sunc.rgb * (.03 + .1 * veil) * pow(sat(dot(rd, L)), 5.) * (.4 + .6 * sh);
  col += bg * (1. - F);
  return FO(vec4f(aerial(col, view.cam.xyz, rd, dist), 1.));
}
// thin glass (domes): mirror at grazing angles, clear face-on
@fragment fn fsGlass(i: VO) -> FO {
  let p = i.wp; let toC = view.cam.xyz - p; let dist = length(toC); let V = toC / dist;
  var N = normalize(i.n); if (dot(N, V) < 0.) { N = -N; }
  let nv = max(dot(N, V), 1e-3); let F = .13 + .87 * pow(1. - nv, 4.);
  let R = reflect(-V, N);
  var refl = textureSampleLevel(tEnv, sLin, R, .3).rgb * (.8 + .5 * h21(floor(i.lp.xz * .7) + floor(i.lp.yy * .5)));
  // faint thin-film colour
  refl *= 1. + .07 * cos(7. * nv + vec3f(0., 2.1, 4.2));
  let sh = shadow(p, N); let H = normalize(V + view.sun.xyz);
  var col = refl * F + view.sunc.rgb * sh * min(ggxD(sat(dot(N, H)), .012), 200.) * .25 * sat(dot(N, view.sun.xyz)) * F;
  col += vec3f(.55, .8, .78) * .02 * view.sunc.g;
  let al = sat(F + .1); let fa = f32(i.mi.y & 127u) / 127.; // fa: this LOD's share during a cross-fade
  return FO(vec4f(aerial(col / al, view.cam.xyz, -V, dist) * al, al) * fa);
}
`;


  // ---- procedural meshes, plants, city, world ----
// mesh generators: ground, podium, crystals, bridges, terrain
// normals at both ends of each profile segment, averaged unless the corner is sharper than `crease`; solid on the right
const profNormals = (prof, crease = 50) => {
  const cr = cos(crease * DEG), n = prof.length, sn = [], out = [];
  for (let i = 0; i < n - 1; i++) { const a = prof[i + 1][0] - prof[i][0], b = prof[i + 1][1] - prof[i][1], l = hypot(a, b) || 1; sn.push([-b / l, a / l, l]); }
  for (let i = 0; i < n - 1; i++) {
    const e = (k) => { const a = sn[i], b = sn[k]; if (!b || !b[2] || a[0] * b[0] + a[1] * b[1] < cr) return a; const x = a[0] + b[0], y = a[1] + b[1], l = hypot(x, y) || 1; return [x / l, y / l]; };
    out.push([e(i - 1), e(i + 1)]);
  }
  return out;
};

// city ground: rings of land, quay walls, canal floors
// one cross-section from podium to outer shelf, swept around; walls take their boundary curve's normal
const NT = 1440; // steps around the circle
const FLOOR_Y = { moat: 3.2, mid: 3.0, ch: 4.6, out: 2.8 };
// Low: a third of the steps and no coping bevels (30k triangles, not 160k), except near the river mouth
function meshCityGround() {
  const mb = new MB(1 << 17), low = LV > 1;
  // bank on the `land` side (+1 out, -1 in) of radius R
  const bank = (R, land, fy) => {
    const p = low ? [[0, fy, M.QUAY], [0, 10, M.TRIM], [-0.07, 10.3, M.TRIM], [0.66, 10.3, M.TRIM], [0.66, 10, M.GROUND]]
      : [[0, fy, M.QUAY], [0, 9.98, M.TRIM], [-0.07, 10.03, M.TRIM], [-0.07, 10.26, M.TRIM], [-0.03, 10.3, M.TRIM], [0.62, 10.3, M.TRIM], [0.66, 10.26, M.TRIM], [0.66, 10, M.GROUND]];
    return (land > 0 ? p : p.reverse().map((q, i, a) => [q[0], q[1], i < a.length - 1 ? a[i + 1][2] : M.GROUND])).map((q) => [R + q[0] * land, q[1], q[2]]);
  };
  const names = ['moat', 'civ', 'mid', 'chi', 'cho', 'gar', 'out'];
  let prev = null;
  for (let j = 0; j <= NT; j++) {
    const t = j / NT * TAU, c = cos(t), s = sin(t);
    if (low && j % 3 && abs(angd(t, RIV_MOUTH.t)) * RIV_MOUTH.r > RIV_GAP + 12) continue;
    const R = names.map((k) => RB[k](t)), dR = names.map((k) => (RB[k](t + 1e-3) - RB[k](t - 1e-3)) / 2e-3);
    // boundary normals, pointing outwards
    const bn = R.map((r, k) => { const tx = dR[k] * c - r * s, tz = dR[k] * s + r * c, l = hypot(tx, tz); return [tz / l, -tx / l]; });
    const prof = [], own = []; // which boundary a point's normal follows (-1 = up)
    const add = (pts, k) => { for (const p of pts) { prof.push(p); own.push(k); } };
    add([[85, FLOOR_Y.moat, M.FLOOR]], -1);
    add(bank(R[0], 1, FLOOR_Y.moat), 0); add(bank(R[1], -1, FLOOR_Y.mid), 1); prof[prof.length - 1][2] = M.FLOOR;
    add(bank(R[2], 1, FLOOR_Y.mid), 2); add(bank(R[3], -1, FLOOR_Y.ch), 3); prof[prof.length - 1][2] = M.FLOOR;
    add(bank(R[4], 1, FLOOR_Y.ch), 4); add(bank(R[5], -1, FLOOR_Y.out), 5); prof[prof.length - 1][2] = M.FLOOR;
    // at the river mouth the outer quay is open: the canal floor runs into the river bed (the quay bridges it, city.js)
    const gap = abs(angd(t, RIV_MOUTH.t)) * RIV_MOUTH.r < RIV_GAP, wall = bank(R[6], 1, FLOOR_Y.out);
    add(gap ? wall.map((q, i) => [R[6] + 0.66 * i / (wall.length - 1), FLOOR_Y.out, M.FLOOR]) : wall, 6);
    const pn = profNormals(prof), ring = [];
    for (let i = 0; i < prof.length - 1; i++) {
      const a = prof[i], b = prof[i + 1];
      mb.mat = a[2]; mb.ea = 0;
      const V = (p, n, k) => {
        const hn = k < 0 ? [c, s] : bn[k];
        // baked occlusion in the corner at each wall's foot
        const ao = a[2] === M.QUAY ? 0.62 + 0.38 * sstep(3, 7.5, p[1]) : a[2] === M.FLOOR ? 0.8 : 1;
        return mb.v(p[0] * c, p[1], p[0] * s, n[0] * hn[0], n[1], n[0] * hn[1], ao);
      };
      ring.push(V(a, pn[i][0], own[i]), V(b, pn[i][1], own[i + 1] < 0 ? own[i] : own[i + 1]));
    }
    if (prev) for (let i = 0; i < ring.length; i += 2) if (hypot(prof[i / 2][0] - prof[i / 2 + 1][0], prof[i / 2][1] - prof[i / 2 + 1][1]) > 1e-4) mb.quad(prev[i], ring[i], ring[i + 1], prev[i + 1]);
    prev = ring;
  }
  return mb.build();
}

// sanctuary podium
// three marble tiers with a ring pool, a drum for the lotus and six stairways along the spokes; light-liquid
// wells over a slot at each tier edge
const POOL = [21, 43.5], STAIR = { r0: 92, y0: 14, r1: 58, y1: 40, hw: 6 };
const stairY = (r) => mix(STAIR.y0, STAIR.y1, clamp((STAIR.r0 - r) / (STAIR.r0 - STAIR.r1), 0, 1));
function meshPodium() {
  const mb = new MB(1 << 16);
  // tier edge from outside going up: face, lip, slot, kerb, walkway
  const edge = (R, y0, y1) => [[R, y0, M.MARBLE], [R, y1 - 0.3, M.TRIM], [R - 0.05, y1 - 0.2, M.TRIM], [R - 0.2, y1 - 0.15, M.TRIM], [R - 0.25, y1 - 0.5, M.TRIM], [R - 1.0, y1 - 0.5, M.TRIM], [R - 1.0, y1 + 0.42, M.TRIM], [R - 1.04, y1 + 0.46, M.TRIM], [R - 1.36, y1 + 0.46, M.TRIM], [R - 1.4, y1 + 0.42, M.TRIM], [R - 1.4, y1, M.PAVE]];
  const trough = (R, y) => [[R + 2.4, y, M.TRIM], [R + 2.4, y - 0.45, M.TRIM], [R, y - 0.45, M.MARBLE]];
  // plaza, pool, drum (no cuts)
  const inner = [[56.6, 40, M.PAVE], [44.2, 40, M.TRIM], [44.2, 40.32, M.TRIM], [44.16, 40.36, M.TRIM], [43.54, 40.36, M.TRIM], [43.5, 40.32, M.TRIM], [43.5, 39.2, M.FLOOR], [21, 39.2, M.MARBLE],
    [21, 41.9, M.TRIM], [20.95, 42, M.TRIM], [20.8, 42.05, M.TRIM], [20.75, 41.7, M.TRIM], [20.1, 41.7, M.TRIM], [20.1, 42.2, M.PAVE], [15.5, 42.2, M.MARBLE],
    [15.5, 44.3, M.TRIM], [15.45, 44.4, M.TRIM], [15.3, 44.45, M.TRIM], [15.25, 44.1, M.TRIM], [14.6, 44.1, M.TRIM], [14.6, 44.6, M.PAVE], [9.6, 44.6, M.GOLD], [9.6, 45.3, M.GOLD], [9.5, 45.4, M.GOLD], [8.3, 45.4, M.GOLD], [8.3, 44.4, M.GOLD]];
  mb.lathe(inner, { seg: 144, ao: (r, y) => (y < 39.9 ? 0.75 : 1) });
  // one sixth of the tiers between two stairways, copied around
  const sec = new MB(1 << 14), hw = STAIR.hw, cut = (r) => asin(min(hw / r, 1));
  const tiers = [[85, 3.2, M.QUAY], ...edge(85, 3.2, 20).slice(1), [72.9, 20, M.TRIM], ...trough(70.5, 20), ...edge(70.5, 19.55, 30).slice(1), [60.4, 30, M.TRIM], ...trough(58, 30), ...edge(58, 29.55, 40).slice(1), [56.6, 40, M.PAVE]];
  sec.lathe(tiers, { seg: 40, a0: (r) => cut(r), a1: (r) => PI / 3 - cut(r), ao: (r, y) => (r > 84.9 ? 0.62 + 0.38 * sstep(3, 7.5, y) : 1) });
  // stairway cut walls, on planes parallel to the spoke
  for (const sd of [0, 1]) {
    const ax = sd ? PI / 3 : 0, dx = cos(ax), dz = sin(ax), lx = sd ? sin(ax) : -sin(ax), lz = sd ? -cos(ax) : cos(ax); // l: from the axis towards this sector
    sec.mat = M.MARBLE;
    for (let i = 0; i < tiers.length - 1; i++) {
      const a = tiers[i], b = tiers[i + 1]; if (abs(a[0] - b[0]) < 1e-4) continue;
      const P = (r, y) => { const u = sqrt(r * r - hw * hw); return sec.v(dx * u + lx * hw, y, dz * u + lz * hw, -lx, 0, -lz, 0.8); };
      sec.quad(P(a[0], a[1]), P(b[0], b[1]), P(b[0], 2), P(a[0], 2));
    }
  }
  const secM = sec.build();
  for (let k = 0; k < 6; k++) mb.add(secM, 0, 0, 0, -(SPOKES[k]));
  return mb.build();
}
// a stairway along +x, origin STAIR_C. lod 1 is a plain ramp (sub-pixel steps only shimmer), lined by the material
const STAIR_C = [75, 27];
function meshPodiumStair(lod) {
  const st = new MB(1 << 13), hw = STAIR.hw, n = round((STAIR.y1 - STAIR.y0) / 0.18), tread = (STAIR.r0 - STAIR.r1) / n;
  st.fr = [-STAIR_C[0], -STAIR_C[1], 0, 1, 0, 1];
  st.mat = M.STEP;
  if (lod) { st.eb = 255; st.quad(st.v(STAIR.r0, STAIR.y0, -hw, 0, 1, 0, 0.85), st.v(STAIR.r0, STAIR.y0, hw, 0, 1, 0, 0.85), st.v(STAIR.r1, STAIR.y1, hw, 0, 1, 0, 0.85), st.v(STAIR.r1, STAIR.y1, -hw, 0, 1, 0, 0.85)); st.eb = 0; }
  else for (let i = 0; i < n; i++) {
    const r = STAIR.r0 - i * tread, y = STAIR.y0 + i * 0.18;
    st.quad(st.v(r, y, -hw, 1, 0, 0, 0.7), st.v(r, y, hw, 1, 0, 0, 0.7), st.v(r, y + 0.18, hw, 1, 0, 0, 1), st.v(r, y + 0.18, -hw, 1, 0, 0, 1));
    st.quad(st.v(r, y + 0.18, -hw, 0, 1, 0, 1), st.v(r, y + 0.18, hw, 0, 1, 0, 1), st.v(r - tread, y + 0.18, hw, 0, 1, 0, 0.75), st.v(r - tread, y + 0.18, -hw, 0, 1, 0, 0.75));
  }
  // top landing, and the stair block's foot in the moat
  st.mat = M.PAVE; st.quad(st.v(STAIR.r1, 40, -hw, 0, 1, 0), st.v(STAIR.r1, 40, hw, 0, 1, 0), st.v(56.5, 40, hw, 0, 1, 0), st.v(56.5, 40, -hw, 0, 1, 0));
  st.mat = M.QUAY; st.quad(st.v(STAIR.r0, STAIR.y0, -hw - 0.6, 1, 0, 0), st.v(STAIR.r0, STAIR.y0, hw + 0.6, 1, 0, 0), st.v(STAIR.r0, 3, hw + 0.6, 1, 0, 0, 0.6), st.v(STAIR.r0, 3, -hw - 0.6, 1, 0, 0, 0.6));
  for (const sg of [-1, 1]) {
    // stair block side and sloping cheek wall
    const z0 = sg * (hw - 0.03), z1 = sg * (hw + 0.6), y = (r) => stairY(r) + 0.95, S = lod ? 6 : 24;
    for (let k = 0; k < S; k++) {
      const ra = mix(STAIR.r0, STAIR.r1 - 1, k / S), rb = mix(STAIR.r0, STAIR.r1 - 1, (k + 1) / S), ya = y(ra), yb = y(rb), sl = 0.63;
      st.mat = M.MARBLE;
      st.quad(st.v(ra, ya, z1, 0, 0, sg), st.v(rb, yb, z1, 0, 0, sg), st.v(rb, 2, z1, 0, 0, sg, 0.6), st.v(ra, 2, z1, 0, 0, sg, 0.6));
      st.quad(st.v(ra, ya, z0, 0, 0, -sg), st.v(rb, yb, z0, 0, 0, -sg), st.v(rb, yb - 1.2, z0, 0, 0, -sg, 0.6), st.v(ra, ya - 1.2, z0, 0, 0, -sg, 0.6));
      st.mat = M.TRIM;
      st.quad(st.v(ra, ya + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4), st.v(ra, ya + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4));
      st.quad(st.v(ra, ya + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb + 0.06, z0 + sg * 0.05, -sl * 0.5, 0.8, -sg * 0.4), st.v(rb, yb, z0, 0, 0.2, -sg), st.v(ra, ya, z0, 0, 0.2, -sg));
      st.quad(st.v(ra, ya + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4), st.v(rb, yb + 0.06, z1 - sg * 0.05, -sl * 0.5, 0.8, sg * 0.4), st.v(rb, yb, z1, 0, 0.2, sg), st.v(ra, ya, z1, 0, 0.2, sg));
    }
  }
  return st.build();
}

// crystals
// six-sided, faceted, gem-cut point; hover: floats over its plinth in the vertex shader (the pylons)
function meshCrystal(prof, hover) { const mb = new MB(256); mb.ec = hover ? 255 : 0; mb.lathe(prof, { seg: 6, flat: true, a0: PI / 6, a1: PI / 6 + TAU }); return mb.build(); }
const PETAL_W = (t) => 0.3 * pow(sin(PI * pow(t, 0.62)), 0.75) * (1 - 0.2 * t); // half width along a petal
// lotus petal: pointed crystal leaf along +y, unit length, faceted both sides, slightly cupped
function meshPetal() {
  const mb = new MB(512), S = 9;
  const edge = PETAL_W, bend = (t) => -0.22 * t * t;
  mb.ea = 1; mb.eb = 23; // crystal slab; thickness as a fraction of length (x 255)
  for (const f of [1, -1]) for (const sd of [1, -1]) for (let i = 0; i < S; i++) {
    const t0 = i / S, t1 = (i + 1) / S, tm = (t0 + t1) / 2, th = (t) => 0.045 * sin(PI * pow(t, 0.6)) + 0.004;
    const R0 = [0, t0, bend(t0) + f * th(t0)], R1 = [0, t1, bend(t1) + f * th(t1)], E0 = [sd * edge(t0), t0, bend(t0) - 0.02 * sin(PI * t0)], E1 = [sd * edge(t1), t1, bend(t1) - 0.02 * sin(PI * t1)];
    const Em = [sd * (edge(tm) * 0.52), tm, bend(tm) + f * th(tm) * 0.72];
    // four facets around a raised middle per cell
    const tri = (a, b, c) => { let n = vnorm(vcross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])); if (n[2] * f < 0) n = [-n[0], -n[1], -n[2]]; mb.tri(mb.v(a[0], a[1], a[2], n[0], n[1], n[2]), mb.v(b[0], b[1], b[2], n[0], n[1], n[2]), mb.v(c[0], c[1], c[2], n[0], n[1], n[2])); };
    tri(R0, R1, Em); tri(R1, E1, Em); tri(E1, E0, Em); tri(E0, R0, Em);
  }
  return mb.build();
}
// pale-gold rim along a petal's edge
function meshPetalRim() {
  const mb = new MB(512), S = 18, edge = PETAL_W, bend = (t) => -0.22 * t * t;
  mb.mat = M.GOLD;
  for (const sd of [1, -1]) { const pts = []; for (let i = 0; i <= S; i++) { const t = i / S; pts.push([sd * edge(t), t, bend(t) - 0.02 * sin(PI * t), 0.0045]); } mb.tube(pts, 4, false); }
  return mb.build();
}
// tower trim: plinth, gold spiral band and cage over the point (the shaft is a crystal mesh)
const TOWER = { h: 78, r0: 3.3, r1: 2.75, tip: 9 };
// east first
const TOWER_HS = [80, 88, 72, 80, 72, 88];
const towerR = (y) => (y < TOWER.h - TOWER.tip ? mix(TOWER.r0, TOWER.r1, y / (TOWER.h - TOWER.tip)) : TOWER.r1 * (TOWER.h - y) / TOWER.tip);
function meshTowerTrim() {
  const mb = new MB(1 << 13);
  // round stepped island in the bay
  mb.lathe([[10.5, FLOOR_Y.mid - 0.2, M.QUAY], [10.5, 7.6, M.TRIM], [10.42, 7.7, M.TRIM], [9.3, 7.7, M.QUAY], [9.3, 9.2, M.TRIM], [9.22, 9.3, M.TRIM], [7.6, 9.3, M.MARBLE], [7.6, 11.2, M.TRIM], [7.5, 11.3, M.PAVE], [5.2, 11.3, M.TRIM], [5.2, 12.1, M.TRIM], [5.1, 12.2, M.TRIM], [4.3, 12.2, M.GOLD], [4.3, 12.7, M.GOLD], [4.2, 12.8, M.GOLD], [3.2, 12.8, M.GOLD]], { seg: 40, ao: (r, y) => (y < 8 ? 0.62 + 0.38 * sstep(3, 7.5, y) : 1) });
  mb.mat = M.GOLD;
  const pts = [], turns = 4.5, N = 150;
  for (let i = 0; i <= N; i++) { const t = i / N, y = 12.8 + t * (TOWER.h - 4), a = t * turns * TAU, r = towerR(y - 12.6) * 0.92 + 0.3; pts.push([r * cos(a), y, r * sin(a), 0.2 * (1 - 0.5 * t)]); }
  mb.tube(pts, 6, false);
  // six ribs over the point, and two rings
  const top = 12.6 + TOWER.h;
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, rib = []; for (let i = 0; i <= 8; i++) { const t = i / 8, y = top - TOWER.tip - 2 + t * (TOWER.tip + 3.2), r = (TOWER.r1 + 0.35) * pow(1 - t, 0.7) + 0.05; rib.push([r * cos(a), y, r * sin(a), 0.07]); } mb.tube(rib, 4); }
  for (const [y, r] of [[top - TOWER.tip - 2, TOWER.r1 + 0.35], [top - TOWER.tip * 0.45, TOWER.r1 * 0.62]]) { const ring = []; for (let i = 0; i <= 18; i++) { const a = i / 18 * TAU; ring.push([r * cos(a), y, r * sin(a), 0.07]); } mb.tube(ring, 4, false); }
  return mb.build();
}
function meshPylonBase() { const mb = new MB(256); mb.mat = M.TRIM; mb.box(-1.1, 0, -1.1, 1.1, 1.5, 1.1, 0.07, false); mb.mat = M.GOLD; mb.box(-1.13, 1.15, -1.13, 1.13, 1.27, 1.13, 0.02); mb.mat = M.TRIM; mb.box(-0.85, 1.5, -0.85, 0.85, 1.75, 0.85, 0.06); return mb.build(); }

// balustrade: marble posts and rails, crystal panels
const BAL = 2.6; // module length
function meshBalPost(lod) {
  const mb = new MB(512); mb.mat = M.TRIM; const b = lod ? 0 : 0.035;
  mb.box(-0.24, 0, -0.24, 0.24, 1.12, 0.24, b, false); mb.box(-0.3, 1.12, -0.3, 0.3, 1.24, 0.3, b * 0.8);
  if (!lod) { mb.box(-0.2, 1.24, -0.2, 0.2, 1.36, 0.2, 0.05); mb.box(-0.28, 0, -0.28, 0.28, 0.16, 0.28, 0.03, false); }
  mb.box(0.24, 0.95, -0.09, BAL - 0.24, 1.06, 0.09, b * 0.7); mb.box(0.24, 0.06, -0.08, BAL - 0.24, 0.17, 0.08, b * 0.7);
  if (!lod) { mb.mat = M.GOLD; mb.box(0.24, 0.9, -0.03, BAL - 0.24, 0.95, 0.03, 0.01); mb.box(0.24, 0.17, -0.03, BAL - 0.24, 0.215, 0.03, 0.01); }
  return mb.build();
}
// lozenge facets across a thin crystal slab
function meshBalPanel(lod) {
  const mb = new MB(512), x0 = 0.26, x1 = BAL - 0.26, y0 = 0.22, y1 = 0.9, n = lod ? 1 : 4, w = (x1 - x0) / n;
  mb.eb = 28; mb.ea = 1; // slab, 0.11 m thick
  for (const f of [1, -1]) for (let k = 0; k < n; k++) {
    const a = x0 + k * w, c = [a + w / 2, (y0 + y1) / 2, f * 0.055], cs = [[a, y0, f * 0.012], [a + w, y0, f * 0.012], [a + w, y1, f * 0.012], [a, y1, f * 0.012]];
    for (let e = 0; e < 4; e++) { const p = cs[e], q = cs[(e + 1) % 4]; let nn = vnorm(vcross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [c[0] - p[0], c[1] - p[1], c[2] - p[2]])); if (nn[2] * f < 0) nn = nn.map((v) => -v); mb.tri(mb.v(p[0], p[1], p[2], nn[0], nn[1], nn[2]), mb.v(q[0], q[1], q[2], nn[0], nn[1], nn[2]), mb.v(c[0], c[1], c[2], nn[0], nn[1], nn[2])); }
  }
  return mb.build();
}

// bridges
// marble deck (x0, z0) -> (x1, z1) over `arches`, heights ya -> yb with a hump, half width hw, piers to `floor`
function bridge(mb, x0, z0, x1, z1, hw, ya, yb, hump, arches, floor, sea = 0) {
  const L = hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, vx = -uz, vz = ux;
  const top = (u) => mix(ya, yb, u / L) + hump * sin(PI * u / L), pier = min(1.5, L * 0.06), span = (L - pier * (arches + 1)) / arches, wl = sea ? 0 : WATER;
  const spring = wl + 0.5;
  // lower outline (u, y): piers to the floor, half-ellipse arches up to just under the deck
  const low = [[0, floor]];
  for (let k = 0; k < arches; k++) {
    const a = pier + k * (span + pier), cx = a + span / 2, rise = min(top(cx) - 0.75 - spring, span * 0.5);
    low.push([a, floor], [a, spring]);
    for (let i = 1; i < 14; i++) { const an = PI * (1 - i / 14); low.push([cx + cos(an) * span / 2, spring + sin(an) * rise]); }
    low.push([a + span, spring], [a + span, floor]);
  }
  low.push([L, floor]);
  const P = (u, v, y, nx, ny, nz, ao) => mb.v(x0 + ux * u + vx * v, y, z0 + uz * u + vz * v, ux * nx + vx * nz, ny, uz * nx + vz * nz, ao);
  const ln = profNormals(low.map((p) => [p[0], -p[1]]), 40);
  for (let i = 0; i < low.length - 1; i++) {
    const a = low[i], b = low[i + 1], n0 = ln[i][0], n1 = ln[i][1];
    mb.mat = M.QUAY; mb.ea = sea ? 255 : 0;
    if (hypot(a[0] - b[0], a[1] - b[1]) > 1e-4 && (a[1] > floor + 0.01 || b[1] > floor + 0.01)) mb.quad(P(a[0], -hw, a[1], n0[0], -n0[1], 0, 0.5), P(a[0], hw, a[1], n0[0], -n0[1], 0, 0.5), P(b[0], hw, b[1], n1[0], -n1[1], 0, 0.5), P(b[0], -hw, b[1], n1[0], -n1[1], 0, 0.5));
    if (abs(a[0] - b[0]) > 1e-4) for (const sd of [-1, 1]) mb.quad(P(a[0], sd * hw, a[1], 0, 0, sd, 0.85), P(b[0], sd * hw, b[1], 0, 0, sd, 0.85), P(b[0], sd * hw, top(b[0]) - 0.34, 0, 0, sd, 0.95), P(a[0], sd * hw, top(a[0]) - 0.34, 0, 0, sd, 0.95));
  }
  mb.ea = 0;
  // deck and its moulded edge: a kerb for the balustrade, a fascia below
  const S = max(8, round(L / 2.5)), EDGE = [[-0.5, 0], [-0.5, 0.3], [-0.46, 0.34], [0.08, 0.34], [0.12, 0.3], [0.12, -0.02], [0.06, -0.1], [0, -0.34]], EN = profNormals(EDGE);
  for (let i = 0; i < S; i++) {
    const a = L * i / S, b = L * (i + 1) / S, ta = top(a), tb = top(b);
    mb.mat = M.PAVE; mb.quad(P(a, -hw + 0.5, ta, 0, 1, 0), P(a, hw - 0.5, ta, 0, 1, 0), P(b, hw - 0.5, tb, 0, 1, 0), P(b, -hw + 0.5, tb, 0, 1, 0));
    mb.mat = M.TRIM;
    for (const sd of [-1, 1]) for (let k = 0; k < EDGE.length - 1; k++) {
      const p = EDGE[k], q = EDGE[k + 1], n0 = EN[k][0], n1 = EN[k][1];
      mb.quad(P(a, sd * (hw + p[0]), ta + p[1], 0, n0[1], sd * n0[0]), P(b, sd * (hw + p[0]), tb + p[1], 0, n0[1], sd * n0[0]), P(b, sd * (hw + q[0]), tb + q[1], 0, n1[1], sd * n1[0]), P(a, sd * (hw + q[0]), ta + q[1], 0, n1[1], sd * n1[0]));
    }
  }
  return { L, ux, uz, vx, vz, top };
}

// terrain: outer shelf, coast, mountains, sea bed
// polar grid from the outer coping to 7 km (~4 m cells at the canal, 9 m to beyond the mountains, then growing),
// cut into 16 sectors x 6 bands [{ mesh, c }] for culling. Vertex params a, b, c: steepness averaged over a few cells
// (per-vertex normals showed the grid on cliffs), river proximity, hollow or crest. heightAt(x, z) is the mesh's own
// height, which anything standing on the land must use (the analytic land is up to a metre off between vertices).
function meshTerrain() {
  const radii = [0]; let step = 3.4;
  while (radii[radii.length - 1] < 6800) { const r = radii[radii.length - 1]; radii.push(r + step); step = r < 3150 ? min(step * 1.013, 9) : step * 1.07; }
  const NR = radii.length, NA = NT, W1 = NA + 1, P = new Float32Array(NR * W1 * 3), N = new Float32Array(NR * W1 * 3), E = new Uint8Array(NR * W1 * 3);
  for (let j = 0; j <= NA; j++) {
    const t = (j % NA) / NA * TAU, c = cos(t), s = sin(t), r0 = RB.out(t) + 0.66;
    for (let i = 0; i < NR; i++) {
      const r = r0 + radii[i], o = (i * W1 + j) * 3, x = r * c, z = r * s, rd = r < 3600 ? riverDist(x, z) : 1e9; P[o] = x; P[o + 2] = z;
      // the first ring is the quay coping's back, except where the river passes under it
      P[o + 1] = i === 0 && rd > RIV_GAP - 0.4 ? LAND : terrainH(x, z); E[o + 1] = 255 * (1 - sstep(RIV_SHELF - 5, RIV_SHELF + 6, rd));
    }
  }
  const S = new Float32Array(NR * W1), S2 = new Float32Array(NR * W1), at = (i, j) => clamp(i, 0, NR - 1) * W1 + (j + NA) % NA;
  for (let i = 0; i < NR; i++) for (let j = 0; j <= NA; j++) {
    const o = (i * W1 + j) * 3, a = (min(i + 1, NR - 1) * W1 + j) * 3, b = (max(i - 1, 0) * W1 + j) * 3, c = (i * W1 + (j + 1) % NA) * 3, d = (i * W1 + (j + NA - 1) % NA) * 3;
    const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[d], vy = P[c + 1] - P[d + 1], vz = P[c + 2] - P[d + 2];
    N[o] = vy * uz - vz * uy; N[o + 1] = vz * ux - vx * uz; N[o + 2] = vx * uy - vy * ux;
    S[i * W1 + j] = 1 - abs(N[o + 1]) / (hypot(N[o], N[o + 1], N[o + 2]) || 1);
    // hollow or crest: land two cells away on four sides vs here
    E[o + 2] = clamp(128 + ((P[at(i + 2, j) * 3 + 1] + P[at(i - 2, j) * 3 + 1] + P[at(i, j + 2) * 3 + 1] + P[at(i, j - 2) * 3 + 1]) / 4 - P[o + 1]) * 22, 0, 255);
  }
  // steepness, blurred (two passes of a 3x3 box)
  for (const [A, B] of [[S, S2], [S2, S]]) for (let i = 0; i < NR; i++) for (let j = 0; j <= NA; j++) { let s = 0; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) s += A[at(i + di, j + dj)]; B[i * W1 + j] = s / 9; }
  for (let i = 0; i < NR * W1; i++) E[i * 3] = clamp(S[i] * 400, 0, 255);
  // Medium/Low: chunks from every k-th vertex (Medium 1, 2, 4; Low 2, 4, 8). Things stand at full-mesh heights (trunks
  // start 0.4 m under). By the river a kept vertex takes the lowest height around, so the water is never buried; a skirt
  // runs down and outwards from each edge to hide cracks between levels (outwards so it faces up).
  const hk = (i, j, k) => {
    let y = P[(i * W1 + j % NA) * 3 + 1];
    if (k > 1 && i > 0 && radii[i] < 3600) { let wet = false, lo = y; for (let a = -k + 1; a < k; a++) for (let b = -k + 1; b < k; b++) { const q = at(i + a, j + b) * 3; if (E[q + 1] > 12) wet = true; if (P[q + 1] < lo) lo = P[q + 1]; } if (wet) y = lo; }
    return y;
  };
  const coarse = (i0, i1, j0, j1, c, k) => {
    const is = [], js = []; for (let i = i0; i < i1; i += k) is.push(i); is.push(i1); for (let j = j0; j < j1; j += k) js.push(j); js.push(j1);
    const mb = new MB((is.length + 2) * (js.length + 2)), drop = k * 2.5; mb.mat = M.TERRAIN;
    // di, dj: skirt direction out of the chunk
    const V = (i, j, di = 0, dj = 0) => {
      const o = (i * W1 + j % NA) * 3; let y = hk(i, j, k), x = P[o], z = P[o + 2];
      if (di || dj) { const q = (clamp(i - di, 0, NR - 1) * W1 + (j - dj + NA) % NA) * 3, ox = x - P[q], oz = z - P[q + 2], l = hypot(ox, oz) || 1; x += ox / l * drop; z += oz / l * drop; y -= drop; }
      mb.ea = E[o]; mb.eb = E[o + 1]; mb.ec = E[o + 2];
      return mb.v(x - c[0], y - c[1], z - c[2], N[o], N[o + 1], N[o + 2], 1 - 0.3 * clamp((E[o + 2] - 128) / 90, 0, 1));
    };
    const g = is.map((i) => js.map((j) => V(i, j))), ni = is.length, nj = js.length;
    for (let a = 0; a < ni - 1; a++) for (let b = 0; b < nj - 1; b++) mb.quad(g[a][b], g[a][b + 1], g[a + 1][b + 1], g[a + 1][b]);
    for (const [a, di] of [[0, -1], [ni - 1, 1]]) { if (is[a] === 0) continue; let p = V(is[a], js[0], di, 0); for (let b = 1; b < nj; b++) { const q = V(is[a], js[b], di, 0); mb.quad(g[a][b - 1], g[a][b], q, p); p = q; } }
    for (const [b, dj] of [[0, -1], [nj - 1, 1]]) { let p = V(is[0], js[b], 0, dj); for (let a = 1; a < ni; a++) { const q = V(is[a], js[b], 0, dj); mb.quad(g[a - 1][b], g[a][b], q, p); p = q; } }
    return mb.build();
  };
  const out = [], CA = 16, cuts = [0, 150, 420, 900, 1700, 3200, 1e9].map((d) => { let i = 0; while (i < NR - 1 && radii[i] < d) i++; return i; });
  for (let b = 0; b < cuts.length - 1; b++) for (let k = 0; k < CA; k++) {
    const i0 = cuts[b], i1 = cuts[b + 1], j0 = k * NA / CA, j1 = (k + 1) * NA / CA, nj = j1 - j0 + 1; if (i1 <= i0) continue;
    const co = (((i0 + i1) >> 1) * W1 + ((j0 + j1) >> 1)) * 3, c = [P[co], P[co + 1], P[co + 2]];
    if (LV) { out.push({ lods: (LV > 1 ? [2, 4, 8] : [1, 2, 4]).map((k) => coarse(i0, i1, j0, j1, c, k)), c }); continue; }
    const mb = new MB((i1 - i0 + 1) * nj + 4);
    mb.mat = M.TERRAIN;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const o = (i * W1 + j) * 3; mb.ea = E[o]; mb.eb = E[o + 1]; mb.ec = E[o + 2]; mb.v(P[o] - c[0], P[o + 1] - c[1], P[o + 2] - c[2], N[o], N[o + 1], N[o + 2], 1 - 0.3 * clamp((E[o + 2] - 128) / 90, 0, 1)); }
    for (let i = 0; i < i1 - i0; i++) for (let j = 0; j < nj - 1; j++) { const a = i * nj + j; mb.quad(a, a + 1, a + nj + 1, a + nj); }
    out.push({ lods: [mb.build()], c });
  }
  // quads split from the inner lower-angle corner to the outer higher one; no allocation (collision runs it every frame)
  const heightAt = (x, z) => {
    let t = atan2(z, x); if (t < 0) t += TAU;
    const fj = t / TAU * NA, j = min(floor(fj), NA - 1), a = fj - j, rel = hypot(x, z) - RB.out(t) - 0.66; if (rel <= 0) return LAND;
    let lo = 0, hi = NR - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (radii[m] <= rel) lo = m; else hi = m; }
    const b = clamp((rel - radii[lo]) / (radii[hi] - radii[lo]), 0, 1), o0 = (lo * W1 + j) * 3 + 1, o1 = (hi * W1 + j) * 3 + 1, h00 = P[o0], h01 = P[o0 + 3], h10 = P[o1], h11 = P[o1 + 3];
    return a >= b ? h00 + a * (h01 - h00) + b * (h11 - h01) : h00 + b * (h10 - h00) + a * (h11 - h10);
  };
  // the land as drawn, for collision: the mesh on High/Medium; on Low the finest level (every 2nd vertex, up to a metre or
  // two off), followed triangle by triangle as `coarse` cuts it
  const SJ = NA / CA, drawnK = (x, z, k) => {
    let t = atan2(z, x); if (t < 0) t += TAU;
    const fj = t / TAU * NA, j = min(floor(fj), NA - 1), rel = hypot(x, z) - RB.out(t) - 0.66; if (rel <= 0) return LAND;
    let lo = 0, hi = NR - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (radii[m] <= rel) lo = m; else hi = m; }
    let b = 0; while (b < cuts.length - 2 && cuts[b + 1] <= lo) b++;
    const i0 = cuts[b], i1 = cuts[b + 1], ia = i0 + floor((lo - i0) / k) * k, ib = min(ia + k, i1), j0 = floor(j / SJ) * SJ, ja = j0 + floor((j - j0) / k) * k, jb = min(ja + k, j0 + SJ);
    const a = (fj - ja) / (jb - ja), q = clamp((rel - radii[ia]) / (radii[ib] - radii[ia]), 0, 1), h00 = hk(ia, ja, k), h01 = hk(ia, jb, k), h10 = hk(ib, ja, k), h11 = hk(ib, jb, k);
    return a >= q ? h00 + a * (h01 - h00) + q * (h11 - h01) : h00 + q * (h10 - h00) + a * (h11 - h10);
  };
  return { chunks: out, heightAt, drawnAt: LV > 1 ? (x, z) => drawnK(x, z, 2) : heightAt };
}

// water surfaces
// flat ring between two boundaries at height y; param a: 0 canal water, 1 indigo light-liquid, 2 sea
function waterRing(mb, r0, r1, y, kind, n = NT / 2) {
  mb.mat = 0; mb.ea = kind;
  let pa = -1, pb = -1;
  for (let j = 0; j <= n; j++) { const t = (j % n) / n * TAU, c = cos(t), s = sin(t), a = typeof r0 === 'function' ? r0(t) : r0, b = typeof r1 === 'function' ? r1(t) : r1, A = mb.v(a * c, y, a * s, 0, 1, 0), B = mb.v(b * c, y, b * s, 0, 1, 0); if (pa >= 0) mb.quad(pa, A, B, pb); pa = A; pb = B; }
  mb.ea = 0;
}
// open sea: rings out to the horizon that follow the camera (the vertex shader adds its position and the swell), each
// SEA_GROW wider so cells stay near-square. Low: SEAK = 2, a quarter of the triangles.
function meshSea() {
  const mb = new MB(1 << 16); mb.mat = M.SEA; mb.ea = 2;
  const n = 192 / SEAK, c = mb.v(0, 0, 0, 0, 1, 0); let prev = null;
  for (let r = 1.5; r < 95000; r *= SEA_GROW ** SEAK) {
    const ring = []; for (let j = 0; j <= n; j++) { const t = j / n * TAU; ring.push(mb.v(r * cos(t), 0, r * sin(t), 0, 1, 0)); }
    for (let j = 0; j < n; j++) { if (prev) mb.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]); else mb.tri(c, ring[j], ring[j + 1]); }
    prev = ring;
  }
  return mb.build();
}
// light-liquid falls over the podium tiers: sheet, foam, mist in one mesh, drawn in this order (blended, unsorted).
// Param a: 3 sheet, 4 foam, 5 mist. Sheet: b, c = height above the pool and drop below the lip (in 16 m x 255);
// foam and mist: b strength, c 0-1 outwards / upwards.
function meshCascades() {
  const mb = new MB(1 << 14); mb.mat = 0;
  // band between rings of section [r, y, b, c] swept through the sector
  const sweep = (sec, a0, a1, S) => {
    let prev = null;
    for (let i = 0; i <= S; i++) {
      const a = mix(a0, a1, i / S), cx = cos(a), sz = sin(a), ring = sec.map((q, j) => {
        const p0 = sec[max(j - 1, 0)], p1 = sec[min(j + 1, sec.length - 1)], dr = p1[0] - p0[0], dy = p1[1] - p0[1]; // normal across the section, away from the wall
        mb.eb = round(clamp(q[2], 0, 1) * 255); mb.ec = round(clamp(q[3], 0, 1) * 255);
        return mb.v(q[0] * cx, q[1], q[0] * sz, -dy * cx, dr, -dy * sz);
      });
      if (prev) for (let j = 0; j < sec.length - 1; j++) mb.quad(prev[j], ring[j], ring[j + 1], prev[j + 1]);
      prev = ring;
    }
  };
  // R: tier edge, y1: liquid level behind the lip, y0: pool below, pool: its reach from the wall
  const fall = (R, y1, y0, cutHw, pool) => {
    const H = y1 - y0, big = min(1, H / 10), reach = 0.1 + 0.3 * big, mh = 0.5 + 2.9 * big;
    for (let k = 0; k < 6; k++) {
      const c = cutHw ? asin(cutHw / R) + 0.004 : 0, a0 = SPOKES[k] + c, a1 = SPOKES[k] + PI / 3 - c, S = cutHw ? 36 : 12;
      // sheet: over the lip in a short curve, then down, leaning out as it speeds up
      const sec = [[R - 0.24, y1 + 0.02], [R - 0.1, y1 + 0.03], [R, y1 - 0.02], [R + 0.05, y1 - 0.15]];
      for (let j = 1; j <= 6; j++) { const t = j / 6; sec.push([R + 0.05 + reach * sqrt(t), y1 - 0.15 - (H - 0.15) * t]); }
      mb.ea = 3; sweep(sec.map((q) => [q[0], q[1], (q[1] - y0) / 16, (y1 + 0.03 - q[1]) / 16]), a0, a1, S);
      // foam on the pool, outwards from under the sheet
      mb.ea = 4; sweep([0, 0.3, 0.65, 1].map((t) => [R - 0.05 + (reach + pool) * t, y0 + 0.05, big, t]), a0, a1, S);
      // mist: two shells leaning away from the fall's foot
      mb.ea = 5;
      for (const j of [0, 1]) sweep([0, 0.25, 0.6, 1].map((t) => [R + reach * 0.5 + j * 0.45 + (0.8 + j * 0.9) * big * t * (0.6 + 0.4 * t) + 0.25 * t, y0 + 0.03 + mh * (0.75 + 0.25 * j) * t, big, t]), a0, a1, S);
    }
  };
  fall(85.03, 19.84, WATER, STAIR.hw + 0.7, 4.2); fall(70.53, 29.84, 19.9, STAIR.hw, 2.2); fall(58.03, 39.84, 29.9, STAIR.hw, 2.2); fall(21.02, 42.04, 39.95, 0, 1.6); fall(15.52, 44.44, 42.0, 0, 1.6);
  mb.ea = mb.eb = mb.ec = 0;
  return mb.build();
}

// generators: trees, shrubs, vines; walls with arched bays, villas, halls, glass domes
const rUnit = (rng) => { const z = rng() * 2 - 1, a = rng() * TAU, s = sqrt(1 - z * z); return [s * cos(a), z, s * sin(a)]; };
// leaf cards around c, facing out of the crown, shaded with the canopy normal (from `ctr`) and darker inside, so the
// crown reads as a volume. o: tile2 / frac2 (second tile for a share of cards), flat (pine)
function blob(mb, rng, c, rc, n, size, tile, ctr, R, o = {}) {
  for (let i = 0; i < n; i++) {
    const d = rUnit(rng), k = rc * pow(rng(), 0.4), p = [c[0] + d[0] * k, c[1] + d[1] * k * (o.flat || 1), c[2] + d[2] * k];
    const N = vnorm([p[0] - ctr[0], p[1] - ctr[1] + 0.35 * R, p[2] - ctr[2]]), j = rUnit(rng);
    const cn = vnorm([N[0] + j[0] * 0.8, N[1] + j[1] * 0.8, N[2] + j[2] * 0.8]);
    const rt = vnorm(vcross([0.01, 1, 0.02], cn)), up = vcross(cn, rt), s = size * (0.75 + 0.5 * rng()), dist = hypot(p[0] - ctr[0], p[1] - ctr[1], p[2] - ctr[2]) / R;
    mb.mat = M.LEAF + (o.tile2 !== undefined && rng() < o.frac2 ? o.tile2 : tile); mb.ec = rng() * 255 | 0;
    mb.card(p, [rt[0] * s, rt[1] * s, rt[2] * s], [up[0] * s, up[1] * s, up[2] * s], N, clamp(0.28 + 0.78 * sstep(0.15, 1, dist), 0, 1));
  }
}
// tree: leaning trunk, forking boughs, leaf clusters at twig ends; all LODs share one skeleton (same seed)
const SPECIES = {
  olive: { trunk: 2.2, r0: 0.36, lean: 0.5, boughs: 5, spread: 52, len: 3.9, twigs: 5, gnarl: 0.75, lift: 0.12, tile: LT.OLIVE, cards: 34, size: 0.5, clump: 1.35 },
  plane: { trunk: 4.0, r0: 0.42, lean: 0.2, boughs: 6, spread: 44, len: 5.6, twigs: 5, gnarl: 0.45, lift: 0.2, tile: LT.BROAD, cards: 34, size: 0.66, clump: 1.9 },
  pine: { trunk: 9, r0: 0.42, lean: 0.25, boughs: 7, spread: 66, len: 4.8, twigs: 4, gnarl: 0.35, lift: 0.3, tile: LT.PINE, cards: 32, size: 0.72, clump: 1.7, flat: 0.5 },
  bloom: { trunk: 1.7, r0: 0.3, lean: 0.6, boughs: 6, spread: 58, len: 3.6, twigs: 5, gnarl: 0.5, lift: 0.18, tile: LT.BLOSSOM, tile2: LT.BROAD, frac2: 0.25, cards: 30, size: 0.5, clump: 1.35 },
};
// LOD 4 (Low only, for forests on phones): every third cluster, one-segment trunk, ~20 triangles
function meshTree(seed, P, lod) {
  const mb = new MB(4096), rs = RNG(seed), tips = [], sides = [[8, 6, 4], [6, 4, 0], [5, 0, 0], [3, 0, 0], [3, 0, 0]][lod];
  const limb = (p, d, len, rad, lvl) => {
    const n = lvl ? 3 : 4, pts = [[p[0], p[1], p[2], rad]]; let q = p, dir = d;
    for (let i = 1; i <= n; i++) {
      dir = vnorm([dir[0] + (rs() - 0.5) * P.gnarl, dir[1] + (rs() - 0.5) * P.gnarl * 0.5 + (lvl ? P.lift : 0), dir[2] + (rs() - 0.5) * P.gnarl]);
      q = [q[0] + dir[0] * len / n, q[1] + dir[1] * len / n, q[2] + dir[2] * len / n]; pts.push([q[0], q[1], q[2], rad * (1 - 0.5 * i / n)]);
    }
    if (sides[lvl]) { mb.mat = M.BARK; mb.tube(lod > 3 ? [pts[0], pts[n]] : pts, sides[lvl], lod < 4); }
    return { q, dir, pts };
  };
  const tr = limb([0, -0.4, 0], vnorm([(rs() - 0.5) * P.lean, 1, (rs() - 0.5) * P.lean]), P.trunk + 0.4, P.r0, 0), a0 = rs() * TAU;
  for (let b = 0; b < P.boughs; b++) {
    const a = a0 + (b + rs() * 0.5) / P.boughs * TAU, sp = P.spread * (0.75 + 0.5 * rs()) * DEG;
    const d = vnorm([sin(sp) * cos(a) + tr.dir[0] * 0.3, cos(sp), sin(sp) * sin(a) + tr.dir[2] * 0.3]);
    const bo = limb(tr.pts[tr.pts.length - 1 - (b % 2)], d, P.len * (0.8 + 0.4 * rs()), P.r0 * 0.5, 1);
    for (let k = 0; k < P.twigs; k++) {
      const f = bo.pts[1 + (k % 3)], ta = rs() * TAU, td = vnorm([d[0] * 0.5 + cos(ta) * 0.8, 0.3 + rs() * 0.5, d[2] * 0.5 + sin(ta) * 0.8]);
      const tw = limb(f, td, P.len * 0.5 * (0.7 + 0.6 * rs()), P.r0 * 0.2, 2); tips.push(tw.q, tw.pts[2]);
    }
    tips.push(bo.q);
  }
  const ctr = [0, 0, 0]; for (const t of tips) { ctr[0] += t[0] / tips.length; ctr[1] += t[1] / tips.length; ctr[2] += t[2] / tips.length; }
  let R = 0; for (const t of tips) R = max(R, hypot(t[0] - ctr[0], t[1] - ctr[1], t[2] - ctr[2])); R += P.clump;
  // each cluster has its own seed, so coarser LODs keep the finer one's first cards, only larger: a level change thins
  // the crown instead of reshuffling it. Low: cards smaller (LEAFK); the material cuts leaves fatter to compensate.
  const nC = [P.cards, ceil(P.cards / 3), max(1, round(P.cards / 10)), 1, 1][lod], sz = P.size * [1, 1.6, 2.7, 4.6, 7.6][lod] * LEAFK;
  tips.forEach((t, ti) => { if (lod > 2 && ti % (lod > 3 ? 9 : 3)) return; blob(mb, RNG(seed * 7919 + ti * 131 + 17), t, P.clump, nC, sz, P.tile, ctr, R, P); });
  return mb.build();
}
// Italian cypress: dark core wrapped in upright sprays
function meshCypress(seed, lod) {
  const mb = new MB(4096), rng = RNG(seed), H = 15, R = 1.3, rr = (t) => R * pow(sin(PI * pow(t, 0.5)), 0.75) * (1 - 0.3 * t) + 0.05;
  mb.mat = M.BARK; if (lod < 4) mb.tube([[0, -0.4, 0, 0.2], [0, 1.2, 0, 0.17]], lod === 3 ? 3 : 5, false);
  mb.mat = M.CORE; const prof = [], np = lod > 3 ? 3 : lod === 3 ? 4 : 9; for (let i = 0; i <= np; i++) { const t = i / np; prof.push([rr(0.04 + t * 0.94) * 0.66, (lod > 3 && !i ? -0.4 : 0.7) + t * (H - 1.2)]); }
  mb.lathe(prof, { seg: lod > 3 ? 3 : lod === 3 ? 4 : lod ? 5 : 8, ao: () => 0.45 });
  // LOD 4 (Low): six tall sprays
  const n = [900, 260, 60, 18, 6][lod], w = 0.36 * [1, 1.7, 3.2, 5.5, 5.5][lod] * LEAFK, h = 0.52 * [1, 1.7, 3.2, 5.5, 10][lod] * LEAFK;
  for (let i = 0; i < n; i++) {
    const t = 0.03 + 0.95 * pow(rng(), 0.85), a = rng() * TAU, r = rr(t) * (0.78 + 0.2 * rng()), c = cos(a), s = sin(a), lean = 0.2 + 0.25 * rng();
    const up = vnorm([c * lean, 1, s * lean]), rt = [-s, 0, c], N = vnorm([c, 0.35, s]);
    mb.mat = M.LEAF + LT.CYPRESS; mb.ec = rng() * 255 | 0;
    mb.card([c * r, 0.5 + t * (H - 0.9), s * r], [rt[0] * w, 0, rt[2] * w], [up[0] * h, up[1] * h, up[2] * h], N, 0.5 + 0.5 * rng() * (0.5 + 0.5 * t));
  }
  return mb.build();
}
// shrub or flower mound: hollow low dome of cards (o.up: upright cards, the lavender's spikes)
function meshShrub(seed, R, H, tile, n, size, o = {}) {
  const mb = new MB(512), rng = RNG(seed);
  for (let i = 0; i < n; i++) {
    const d = rUnit(rng); d[1] = abs(d[1]); const k = 0.55 + 0.45 * rng(), p = [d[0] * R * k, 0.12 + d[1] * H * k, d[2] * R * k], N = vnorm([d[0], d[1] + 0.5, d[2]]), j = rUnit(rng);
    const cn = o.up ? vnorm([d[0] + j[0] * 0.4, 0.05, d[2] + j[2] * 0.4]) : vnorm([N[0] + j[0] * 0.7, N[1] + j[1] * 0.5, N[2] + j[2] * 0.7]);
    const rt = vnorm(vcross([0.01, 1, 0.02], cn)), up = vcross(cn, rt), s = size * (0.8 + 0.4 * rng());
    mb.mat = M.LEAF + (o.tile2 !== undefined && rng() < o.frac2 ? o.tile2 : tile); mb.ec = rng() * 255 | 0;
    mb.card(p, [rt[0] * s, rt[1] * s, rt[2] * s], [up[0] * s, up[1] * s, up[2] * s], N, 0.4 + 0.6 * k * (0.4 + 0.6 * d[1]));
  }
  return mb.build();
}
// vine: a mass lying on a wall (+z away from it), origin at the wall's top outer edge. Half the cards are a two-layer
// carpet on the face; a sixth each: flat on top, propped on top, trailing fringe below. The face is 4-10 cm behind
// z = 0 down to a cornice ~1 m below. Card i is the same at every LOD (coarser keeps the first n, `big` x larger).
// Cards are rolled and stretched (`roll`): same-way-up squares read as blocks.
const roll = (r, u, a, sr, su) => { const c = cos(a), s = sin(a); return [[(r[0] * c + u[0] * s) * sr, (r[1] * c + u[1] * s) * sr, (r[2] * c + u[2] * s) * sr], [(u[0] * c - r[0] * s) * su, (u[1] * c - r[1] * s) * su, (u[2] * c - r[2] * s) * su]]; };
function meshVine(seed, W, drop, n, flower, big = 1) {
  const mb = new MB(512), rng = RNG(seed), LEAF = M.LEAF + LT.VLEAF, BLOSSOM = M.LEAF + LT.VBLOSSOM;
  for (let i = 0; i < n; i++) {
    // evenly spread, not random: a carpet must have no holes
    const R = [rng(), rng(), rng(), rng(), rng(), rng(), rng()], u = i * 0.6180339 + R[0] * 0.12, x = (u - floor(u) - 0.5) * W, kind = i % 6;
    // how far down the mass reaches, varying along the wall
    const D = drop * (0.35 + 0.65 * (0.5 + 0.5 * sin(x * 2.3 + seed) * sin(x * 5.1 + seed * 2))), hs = 0.37 * big * (0.85 + 0.3 * R[2]);
    const zf = (y) => (y > -1.45 ? 0.1 : -0.04) + 0.05 * R[4];
    // card with plane normal nn, rolled by `a`
    const flat = (p, nn, a, hw, hh, N, ao) => { const rt = vnorm(vcross(abs(nn[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], nn)), up = vcross(nn, rt), ax = roll(rt, up, a, hw, hh); mb.card(p, ax[0], ax[1], N, ao); };
    mb.ec = R[6] * 255 | 0;
    if (kind === 1) { // lying on the top, a little over its outer edge
      const a = R[3] * TAU, t = 0.12 + 0.22 * R[5];
      mb.mat = R[6] < flower ? BLOSSOM : LEAF;
      flat([x, 0.05 + 0.05 * R[1], -0.2 + 0.2 * (R[4] - 0.5)], vnorm([sin(a) * t, 1, cos(a) * t]), R[5] * TAU, hs, hs, [0, 1, 0.35], 1);
    } else if (kind === 5) { // propped on the top at a low angle (upright cards are paper-thin from above)
      const yaw = (R[3] - 0.5) * 2.4, th = 0.95 + 0.35 * R[5], c = cos(th);
      mb.mat = R[6] < min(1, flower * 2) ? BLOSSOM : LEAF;
      flat([x, 0.02 + hs * c * 0.75, -0.2 + 0.16 * (R[4] - 0.5)], [sin(yaw) * c, sin(th), cos(yaw) * c], R[1] * TAU, hs, hs, vnorm([sin(yaw) * 0.4, 1, 0.5]), 0.9);
    } else if (kind === 3) { // fringe: trailing stems below the carpet
      const hw = hs * 1.1, hh = hw * (1 + 0.5 * R[1]), yc = -(0.5 + 0.2 * R[5]) * D - hh * 0.35, yaw = (R[3] - 0.5) * 0.5;
      mb.mat = M.LEAF + LT.TRAIL;
      mb.card([x, yc, zf(yc) + 0.02], [hw * cos(yaw), 0, -hw * sin(yaw)], [0, hh, 0], vnorm([sin(yaw) * 0.5, 0.35, 1]), 0.6 + 0.4 * R[5]);
    } else { // carpet: shingled, top edge at the wall, lower edge out, for thickness
      const yc = 0.08 - hs * 0.7 - R[1] * max(0.7 * D - hs * 1.2, 0), yaw = (R[3] - 0.5) * 0.6, lean = 0.16 + 0.26 * R[6], cl = cos(lean);
      mb.mat = R[6] < flower * 1.3 ? BLOSSOM : LEAF;
      flat([x, yc, zf(yc) + hs * sin(lean) * 0.8], [sin(yaw) * cl, sin(lean), cos(yaw) * cl], R[5] * TAU, hs, hs, vnorm([sin(yaw) * 0.5, 0.35, 1]), (0.55 + 0.45 * R[5]) * (i % 4 ? 1 : 0.75));
    }
  }
  return mb.build();
}
// field hedge: bushes 6.2 m along x, cards over a dark body (card i the same at every LOD)
function meshHedge(seed, lod) {
  const mb = new MB(512), rng = RNG(seed * 13 + 5), L = 6.2, n = [84, 28, 8][lod], size = 0.44 * [1, 1.7, 3.3][lod];
  if (lod < 2) { mb.mat = M.CORE; mb.box(-L / 2 + 0.25, -0.3, -0.34, L / 2 - 0.25, 1.0, 0.34, 0.3, false); }
  for (let i = 0; i < n; i++) {
    const R = [rng(), rng(), rng(), rng(), rng(), rng()], u = i * 0.6180339 + R[0] * 0.1, x = (u - floor(u) - 0.5) * L, a = R[1] * PI, k = 0.62 + 0.38 * R[2];
    const hgt = 1.25 + 0.3 * sin(x * 1.7 + seed * 3) + 0.25 * R[3], d = [0, sin(a), cos(a)], p = [x, 0.1 + d[1] * hgt * k, d[2] * 0.66 * k], j = rUnit(rng);
    const N = vnorm([(R[4] - 0.5) * 0.7, d[1] + 0.45, d[2]]), cn = vnorm([N[0] + j[0] * 0.7, N[1] + j[1] * 0.5, N[2] + j[2] * 0.7]), rt = vnorm(vcross([0.01, 1, 0.02], cn)), up = vcross(cn, rt), s = size * (0.8 + 0.4 * R[5]);
    mb.mat = M.LEAF + LT.BROAD; mb.ec = rng() * 255 | 0;
    mb.card(p, [rt[0] * s, rt[1] * s, rt[2] * s], [up[0] * s, up[1] * s, up[2] * s], N, 0.4 + 0.6 * k * (0.4 + 0.6 * d[1]));
  }
  return mb.build();
}
// dry-stone field wall, 6.2 m along x, sunk 0.5 m to follow slopes
function meshFieldWall() { const mb = new MB(128); mb.mat = M.ROCK; if (LV > 1) { mb.box(-3.1, -0.5, -0.33, 3.1, 1.05, 0.33, 0, false); return mb.build(); } mb.box(-3.1, -0.5, -0.3, 3.1, 0.9, 0.3, 0.08, false); mb.box(-3.1, 0.9, -0.36, 3.1, 1.05, 0.36, 0.06); return mb.build(); }
// farmstead on a paved yard: house, barn with a wide door, often a round store with a cupola; plaster, flat roofs
function meshFarm(seed, lod) {
  const mb = new MB(4096), rng = RNG(seed * 77 + 3), blank = { t: 0 };
  mb.mat = M.TERRACE; mb.lathe([[11, -2], [11, 0.1], [10.9, 0.16], [0, 0.16]], { seg: lod ? 10 : 18 });
  const house = rrect(-2.6, -1.2, 3.6 + rng() * 1.4, 2.6 + rng() * 0.8, 0.5);
  volume(mb, house, 0.16, [3.3], 2.8, (fi, i, n) => (fi === 2 && i === (n >> 1) ? DOOR : h2(seed + fi, i) < 0.3 ? blank : { ...WIN, hs: 2.0, s: 0.9 }), { lod });
  const barn = rrect(5.2, 1.4, 2.5 + rng() * 0.8, 3.3 + rng() * 1.1, 0.4);
  volume(mb, barn, 0.16, [4.4], 3.2, (fi, i, n) => (fi === 4 && i === (n >> 1) ? { t: 3, m: 0.5, s: 0.02, hs: 2.6, d: 0.4 } : blank), { lod });
  if (rng() < 0.7) { const gx = -5 + rng() * 2, gz = 5.6, top = volume(mb, [fRound(gx, gz, 2.1, 0, TAU)], 0.16, [4.6], 1.1, () => blank, { lod }); cupola(mb, gx, top, gz, 1.1, lod); }
  return mb.build();
}
function meshPlanter(lod) {
  const mb = new MB(256); mb.mat = M.TRIM; mb.box(-1.2, 0, -0.42, 1.2, 0.62, 0.42, lod ? 0 : 0.05, false); mb.box(-1.26, 0.62, -0.48, 1.26, 0.74, 0.48, lod ? 0 : 0.04);
  mb.mat = M.CORE; mb.box(-1.1, 0.7, -0.34, 1.1, 0.78, 0.34, 0);
  return mb.build();
}
// water landing: steps from the coping down to the water between cheek walls (+z = water)
function meshLanding(lod) {
  const mb = new MB(1024), w = 2.6, n = 21, ze = 0.3 + n * 0.3, top = (z) => -max(z - 0.3, 0) * 0.6 + 0.3;
  mb.mat = M.TRIM; mb.box(-w - 0.4, -0.3, -0.9, w + 0.4, 0.04, 0.3, 0.03);
  mb.mat = M.STEP;
  // ramp from afar, as meshPodiumStair
  if (lod) { mb.eb = 255; mb.quad(mb.v(-w, 0, 0.3, 0, 1, 0, 0.85), mb.v(w, 0, 0.3, 0, 1, 0, 0.85), mb.v(w, -n * 0.18, ze, 0, 1, 0, 0.85), mb.v(-w, -n * 0.18, ze, 0, 1, 0, 0.85)); mb.eb = 0; }
  else for (let i = 0; i < n; i++) {
    const z = 0.3 + i * 0.3, y = -i * 0.18;
    mb.quad(mb.v(-w, y, z, 0, 1, 0, 0.8), mb.v(w, y, z, 0, 1, 0, 0.8), mb.v(w, y, z + 0.3, 0, 1, 0), mb.v(-w, y, z + 0.3, 0, 1, 0));
    mb.quad(mb.v(-w, y, z + 0.3, 0, 0, 1), mb.v(w, y, z + 0.3, 0, 0, 1), mb.v(w, y - 0.18, z + 0.3, 0, 0, 1, 0.7), mb.v(-w, y - 0.18, z + 0.3, 0, 0, 1, 0.7));
  }
  mb.mat = M.QUAY; mb.quad(mb.v(-w - 0.4, -n * 0.18, ze, 0, 0, 1), mb.v(w + 0.4, -n * 0.18, ze, 0, 0, 1), mb.v(w + 0.4, -7.4, ze, 0, 0, 1, 0.6), mb.v(-w - 0.4, -7.4, ze, 0, 0, 1, 0.6));
  for (const sd of [-1, 1]) {
    const xi = sd * w, xo = sd * (w + 0.4);
    for (let k = 0; k < 7; k++) {
      const za = mix(0.3, ze, k / 7), zb = mix(0.3, ze, (k + 1) / 7), ya = top(za), yb = top(zb);
      mb.mat = M.QUAY; mb.quad(mb.v(xo, ya, za, sd, 0, 0), mb.v(xo, yb, zb, sd, 0, 0), mb.v(xo, -7.4, zb, sd, 0, 0, 0.6), mb.v(xo, -7.4, za, sd, 0, 0, 0.6));
      mb.mat = M.TRIM; mb.quad(mb.v(xi, ya, za, -sd, 0, 0), mb.v(xi, yb, zb, -sd, 0, 0), mb.v(xi, yb - 0.5, zb, -sd, 0, 0, 0.7), mb.v(xi, ya - 0.5, za, -sd, 0, 0, 0.7));
      mb.quad(mb.v(xi, ya, za, -sd * 0.3, 1, 0.3), mb.v(xi, yb, zb, -sd * 0.3, 1, 0.3), mb.v(xo, yb, zb, sd * 0.3, 1, 0.3), mb.v(xo, ya, za, sd * 0.3, 1, 0.3));
    }
  }
  return mb.build();
}
function meshUrn() { const mb = new MB(256); mb.mat = M.TRIM; mb.lathe([[0.26, 0], [0.3, 0.05], [0.3, 0.1], [0.16, 0.2], [0.2, 0.34], [0.42, 0.62], [0.47, 0.84], [0.4, 0.98], [0.44, 1.04], [0.4, 1.08], [0.3, 1.02]], { seg: 12 }); return mb.build(); }
// shore boulder: a noise-pushed sphere (n rings; Low: 4)
function meshRock(seed, n = 9) {
  const mb = new MB(512), o = seed * 7.3; mb.mat = M.ROCK;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n * 2; j++) {
    const th = i / n * PI, ph = j / (n * 2) * TAU, d = [sin(th) * cos(ph), cos(th), sin(th) * sin(ph)];
    const r = 0.62 + 0.5 * fbm(d[0] * 1.3 + o, d[1] * 1.3 + d[2] * 1.7 + o, 3) + 0.12 * vnoise(d[0] * 5 + o, d[2] * 5 + d[1] * 4);
    mb.v(d[0] * r, d[1] * r * 0.7, d[2] * r, d[0], d[1] * 1.3, d[2], 0.55 + 0.45 * sstep(-0.6, 0.3, d[1]));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) { const a = i * (n * 2 + 1) + j; mb.quad(a, a + 1, a + n * 2 + 2, a + n * 2 + 1); }
  return mb.build();
}
// hovering craft: silver teardrop ~4.5 m long, nose +x
function meshCraft() {
  const mb = new MB(512), prof = []; mb.mat = M.ALLOY;
  for (let i = 0; i <= 14; i++) { const t = i / 14, r = 0.62 * pow(sin(PI * pow(t, 0.5)), 0.9) * (1 - 0.3 * t); prof.push([r, -2.2 + 4.5 * t]); }
  const lm = new MB(512); lm.mat = M.ALLOY; lm.lathe(prof, { seg: 16 }); const m = lm.build(), f = new Float32Array(m.vb), sb = new Int8Array(m.vb);
  // lay it on its side, slightly flattened
  for (let i = 0; i < m.nv; i++) { const o = i * 5, q = i * 20; mb.v(f[o + 1], f[o] * 0.85, f[o + 2], sb[q + 13], sb[q + 12] * 1.15, sb[q + 14]); }
  for (let i = 0; i < m.ib.length; i += 3) mb.tri(m.ib[i], m.ib[i + 1], m.ib[i + 2]);
  return mb.build();
}

// walls
// a frame maps (u along, v up, w out) to the world, so one bay builder makes straight walls and round drums.
// Perimeters run with rising angle; outward normal on the right.
const fStraight = (x0, z0, x1, z1) => {
  const L = hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / L, tz = (z1 - z0) / L, nx = tz, nz = -tx;
  return { L, P: (u, v, w) => [x0 + tx * u + nx * w, v, z0 + tz * u + nz * w], N: (u, a, b, c) => [tx * a + nx * c, b, tz * a + nz * c] };
};
// arc around (cx, cz) from a0 to a1; inward faces the centre
const fRound = (cx, cz, R, a0, a1, inward = false) => {
  const sg = inward ? -1 : 1, A = (u) => (inward ? a1 - u / R : a0 + u / R);
  return { L: abs(a1 - a0) * R, curved: true, P: (u, v, w) => { const a = A(u), r = R + sg * w; return [cx + r * cos(a), v, cz + r * sin(a)]; },
    N: (u, a, b, c) => { const an = A(u), co = cos(an), si = sin(an); return [-si * sg * a + co * sg * c, b, co * sg * a + si * sg * c]; } };
};
const rrect = (cx, cz, hx, hz, r) => [
  fStraight(cx + hx, cz - hz + r, cx + hx, cz + hz - r), fRound(cx + hx - r, cz + hz - r, r, 0, PI / 2), fStraight(cx + hx - r, cz + hz, cx - hx + r, cz + hz), fRound(cx - hx + r, cz + hz - r, r, PI / 2, PI),
  fStraight(cx - hx, cz + hz - r, cx - hx, cz - hz + r), fRound(cx - hx + r, cz - hz + r, r, PI, PI * 1.5), fStraight(cx - hx + r, cz - hz, cx + hx - r, cz - hz), fRound(cx + hx - r, cz - hz + r, r, PI * 1.5, TAU)];
// one bay from u0, w wide, y0 to y1. o.t: 0 blank, 1 arched window, 2 open arch, 3 door; m pier width, s sill,
// hs springing height, d reveal depth (wall thickness for an arcade)
function bay(mb, F, u0, w, y0, y1, o) {
  const V = (u, v, ww, a, b, c, ao) => { const p = F.P(u, v, ww), n = F.N(u, a, b, c); return mb.v(p[0], p[1], p[2], n[0], n[1], n[2], ao); };
  const Q = (p, n, ao) => mb.quad(V(p[0][0], p[0][1], p[0][2], n[0], n[1], n[2], ao), V(p[1][0], p[1][1], p[1][2], n[0], n[1], n[2], ao), V(p[2][0], p[2][1], p[2][2], n[0], n[1], n[2], ao), V(p[3][0], p[3][1], p[3][2], n[0], n[1], n[2], ao));
  const wall = mb.mat, lod = o.lod || 0, foot = (y) => (o.foot ? 0.55 + 0.45 * sstep(0, 1.4, y - y0) : 1); // walls darken at the ground
  const rect = (ua, ub, va, vb, ww, n, ao) => { const i = [V(ua, va, ww, n[0], n[1], n[2], ao * foot(va)), V(ub, va, ww, n[0], n[1], n[2], ao * foot(va)), V(ub, vb, ww, n[0], n[1], n[2], ao), V(ua, vb, ww, n[0], n[1], n[2], ao)]; mb.quad(i[0], i[1], i[2], i[3]); };
  // LOD 2 (Low, far villas): the wall one quad, a window a pointed pane just in front of it (5 triangles, not 40)
  if (lod > 1) {
    rect(u0, u0 + w, y0, y1, 0, [0, 0, 1], 1); if (!o.t) return;
    const a = u0 + o.m, b = u0 + w - o.m, ys = y0 + o.s, yh = y0 + o.hs, ra = (b - a) / 2;
    if (o.t === 2) { mb.mat = M.CORE; rect(a, b, ys, yh + ra * 0.7, 0.04, [0, 0, 1], 0.5); mb.mat = wall; return; } // arcade opening: a dark panel
    mb.mat = M.WINDOW; mb.ec = 1 + floor(h2(round(u0 * 9 + F.L * 31), round(y0 * 9 + w * 57)) * 254);
    const G = (u, v) => { mb.ea = round((u - a) / (b - a) * 255); mb.eb = round((v - ys) / (yh + ra - ys) * 255); return V(u, v, 0.04, 0, 0, 1, 0.8); };
    const p0 = G(a, yh), p1 = G(b, yh); mb.quad(G(a, ys), G(b, ys), p1, p0); mb.tri(p0, p1, G((a + b) / 2, yh + ra));
    mb.ea = mb.eb = mb.ec = 0; mb.mat = wall; return;
  }
  if (!o.t) { if (o.foot) { rect(u0, u0 + w, y0, y0 + 1.4, 0, [0, 0, 1], 1); const i = [V(u0, y0 + 1.4, 0, 0, 0, 1, 1), V(u0 + w, y0 + 1.4, 0, 0, 0, 1, 1), V(u0 + w, y1, 0, 0, 0, 1, 1), V(u0, y1, 0, 0, 0, 1, 1)]; mb.quad(i[0], i[1], i[2], i[3]); } else rect(u0, u0 + w, y0, y1, 0, [0, 0, 1], 1); return; }
  const a = u0 + o.m, b = u0 + w - o.m, uc = (a + b) / 2, ra = (b - a) / 2, ys = y0 + o.s, yh = y0 + o.hs, n = lod ? 5 : 10, d = o.d, arc = [];
  for (let i = 0; i <= n; i++) { const th = PI * (1 - i / n); arc.push([uc + ra * cos(th), yh + ra * sin(th), cos(th), sin(th)]); }
  const faces = o.t === 2 ? [[0, 1], [-d, -1]] : [[0, 1]];
  for (const [ww, sg] of faces) {
    rect(u0, a, y0, y1, ww, [0, 0, sg], 1); rect(b, u0 + w, y0, y1, ww, [0, 0, sg], 1); if (o.s > 0) rect(a, b, y0, ys, ww, [0, 0, sg], 1);
    for (let i = 0; i < n; i++) Q([[arc[i][0], arc[i][1], ww], [arc[i + 1][0], arc[i + 1][1], ww], [arc[i + 1][0], y1, ww], [arc[i][0], y1, ww]], [0, 0, sg], 1);
  }
  // reveal: jambs, sill and soffit, darker inside
  const ai = o.t === 2 ? 0.6 : 0.5;
  Q([[a, ys, 0], [a, yh, 0], [a, yh, -d], [a, ys, -d]], [1, 0, 0], ai); Q([[b, ys, 0], [b, yh, 0], [b, yh, -d], [b, ys, -d]], [-1, 0, 0], ai);
  if (o.s > 0) Q([[a, ys, 0], [b, ys, 0], [b, ys, -d], [a, ys, -d]], [0, 1, 0], ai);
  for (let i = 0; i < n; i++) { const p = arc[i], q = arc[i + 1]; mb.quad(V(p[0], p[1], 0, -p[2], -p[3], 0, ai + 0.2), V(q[0], q[1], 0, -q[2], -q[3], 0, ai + 0.2), V(q[0], q[1], -d, -q[2], -q[3], 0, ai), V(p[0], p[1], -d, -p[2], -p[3], 0, ai)); }
  if (o.t !== 2) {
    // glass set back in a gold frame with mullion and transom. Each vertex carries its 0-1 place in the pane and the pane
    // a per-pane random (the same at every LOD), from which the material builds a room behind the glass
    mb.mat = M.WINDOW; mb.ec = 1 + floor(h2(round(u0 * 9 + F.L * 31), round(y0 * 9 + w * 57)) * 254);
    const G = (u, v, ao) => { mb.ea = round((u - a) / (b - a) * 255); mb.eb = round((v - ys) / (yh + ra - ys) * 255); return V(u, v, -d, 0, 0, 1, ao); };
    mb.quad(G(a, ys, 0.8 * foot(ys)), G(b, ys, 0.8 * foot(ys)), G(b, yh, 0.8), G(a, yh, 0.8));
    const c = G(uc, yh, 0.8); for (let i = 0; i < n; i++) mb.tri(c, G(arc[i][0], arc[i][1], 0.75), G(arc[i + 1][0], arc[i + 1][1], 0.75));
    mb.ea = mb.eb = mb.ec = 0;
    if (!lod) {
      mb.mat = M.GOLD; const fw = min(0.14, ra * 0.16), z = -d + 0.04, g = [0, 0, 1];
      rect(a, a + fw, ys, yh, z, g, 0.9); rect(b - fw, b, ys, yh, z, g, 0.9); rect(a, b, ys, ys + fw, z, g, 0.9); rect(a, b, yh - 0.03, yh + 0.03, z, g, 0.9); rect(uc - 0.03, uc + 0.03, ys, yh + ra - fw, z, g, 0.9);
      for (let i = 0; i < n; i++) { const p = arc[i], q = arc[i + 1], k = 1 - fw / ra; Q([[p[0], p[1], z], [q[0], q[1], z], [uc + (q[0] - uc) * k, yh + (q[1] - yh) * k, z], [uc + (p[0] - uc) * k, yh + (p[1] - yh) * k, z]], g, 0.9); }
    }
  }
  if (!lod && o.t === 1) {
    // stone sill proud of the wall
    mb.mat = M.TRIM; const s0 = a - 0.14, s1 = b + 0.14, yt = ys + 0.03, yb = ys - 0.11, pw = 0.1;
    Q([[s0, yt, pw], [s1, yt, pw], [s1, yt, -d + 0.02], [s0, yt, -d + 0.02]], [0, 1, 0], 1); Q([[s0, yb, pw], [s1, yb, pw], [s1, yt, pw], [s0, yt, pw]], [0, 0, 1], 1);
    Q([[s0, yb, 0], [s1, yb, 0], [s1, yb, pw], [s0, yb, pw]], [0, -1, 0], 0.6);
    Q([[s0, yb, 0], [s0, yb, pw], [s0, yt, pw], [s0, yt, 0]], [-1, 0, 0], 0.9); Q([[s1, yb, 0], [s1, yb, pw], [s1, yt, pw], [s1, yt, 0]], [1, 0, 0], 0.9);
  }
  if (!lod) {
    // archivolt: a raised band around the arch
    mb.mat = M.TRIM; const k0 = 1 + 0.03 / ra, k1 = 1 + 0.24 / ra;
    for (let i = 0; i < n; i++) { const p = arc[i], q = arc[i + 1]; mb.quad(V(uc + (p[0] - uc) * k0, yh + (p[1] - yh) * k0, 0.045, -p[2] * 0.6, -p[3] * 0.6, 0.8, 1), V(uc + (q[0] - uc) * k0, yh + (q[1] - yh) * k0, 0.045, -q[2] * 0.6, -q[3] * 0.6, 0.8, 1), V(uc + (q[0] - uc) * k1, yh + (q[1] - yh) * k1, 0.045, q[2] * 0.6, q[3] * 0.6, 0.8, 1), V(uc + (p[0] - uc) * k1, yh + (p[1] - yh) * k1, 0.045, p[2] * 0.6, p[3] * 0.6, 0.8, 1)); }
  }
  mb.mat = wall;
}
// profile [[w, v, mat?], ...] swept along a frame from u0 to u1 (up the inside, over, down the outside)
function mould(mb, F, u0, u1, prof, steps = 1) {
  const pn = profNormals(prof), V = (u, p, n) => { const q = F.P(u, p[1], p[0]), m = F.N(u, 0, n[1], n[0]); return mb.v(q[0], q[1], q[2], m[0], m[1], m[2]); };
  for (let s = 0; s < steps; s++) { const ua = mix(u0, u1, s / steps), ub = mix(u0, u1, (s + 1) / steps);
    for (let i = 0; i < prof.length - 1; i++) { if (prof[i][2] !== undefined) mb.mat = prof[i][2]; mb.quad(V(ua, prof[i], pn[i][0]), V(ub, prof[i], pn[i][0]), V(ub, prof[i + 1], pn[i][1]), V(ua, prof[i + 1], pn[i][1])); } }
}
const fSteps = (F, lod) => (F.curved ? max(2, ceil(F.L / (lod > 1 ? 3.2 : 1.3))) : 1);
// storeyed volume on frames: bays from style(frame, bay, count, storey), string courses, cornice, parapet, terrace
// roof; returns the roof height
function volume(mb, frames, y0, heights, bayW, style, o = {}) {
  let y = y0; const lod = o.lod || 0, wallMat = o.mat === undefined ? M.PLASTER : o.mat;
  heights.forEach((h, s) => {
    frames.forEach((F, fi) => {
      mb.mat = wallMat;
      const n = F.curved && F.L < 4 ? fSteps(F, lod) : max(1, round(F.L / bayW)), w = F.L / n;
      for (let i = 0; i < n; i++) {
        const st = F.curved && F.L < 4 ? { t: 0, foot: !s, lod } : { ...style(fi, i, n, s), lod, foot: !s }; bay(mb, F, i * w, w, y, y + h, st);
        // plinth course (on the piers only where a door or arch opens to the ground)
        if (!s && !lod) for (const [ua, ub] of st.t > 1 ? [[i * w, i * w + st.m], [(i + 1) * w - st.m, (i + 1) * w]] : [[i * w, (i + 1) * w]]) mould(mb, F, ua, ub, [[0, y + 0.52, M.TRIM], [0.07, y + 0.45], [0.07, y - 0.3]], F.curved ? max(1, ceil((ub - ua) / 1.3)) : 1);
        mb.mat = wallMat;
      }
      if (!lod && s < heights.length - 1) mould(mb, F, 0, F.L, [[0, y + h + 0.1, M.TRIM], [0.06, y + h + 0.07], [0.06, y + h - 0.07], [0, y + h - 0.1]], fSteps(F));
    });
    y += h;
  });
  // parapet with coping, cornice under it
  const P = lod > 1 ? [[-0.3, y, M.TRIM], [-0.3, y + 0.95], [0.14, y + 0.95], [0.14, y - 0.12], [0, y - 0.3]]
    : lod ? [[-0.3, y, M.TRIM], [-0.3, y + 0.95], [0.12, y + 0.95], [0.12, y + 0.8], [0.02, y + 0.74, wallMat], [0.02, y + 0.1, M.TRIM], [0.24, y], [0.24, y - 0.12], [0, y - 0.3]]
    : [[-0.3, y, M.TRIM], [-0.3, y + 0.9], [-0.26, y + 0.95], [0.08, y + 0.95], [0.12, y + 0.9], [0.12, y + 0.8], [0.02, y + 0.74, wallMat], [0.02, y + 0.12, M.TRIM], [0.2, y + 0.06], [0.24, y], [0.24, y - 0.12], [0.1, y - 0.22], [0, y - 0.3]];
  const rim = [];
  for (const F of frames) { const st = fSteps(F, lod); mould(mb, F, 0, F.L, P, st); for (let i = 0; i < st; i++) rim.push(F.P(F.L * i / st, y, -0.3)); }
  mb.mat = M.TERRACE; let cx = 0, cz = 0; for (const p of rim) { cx += p[0] / rim.length; cz += p[2] / rim.length; }
  const c = mb.v(cx, y, cz, 0, 1, 0), ids = rim.map((p) => mb.v(p[0], y, p[2], 0, 1, 0, 0.8)); for (let i = 0; i < ids.length; i++) mb.tri(c, ids[i], ids[(i + 1) % ids.length]);
  return y;
}
// small cupola: marble ring, glass panes between gold ribs, finial
function cupola(mb, cx, y, cz, R, lod) {
  const seg = lod > 1 ? 6 : lod ? 8 : 12, H = R * 0.95, prof = [], np = lod > 1 ? 3 : 6;
  mb.lathe(lod > 1 ? [[R + 0.25, y, M.TRIM], [R + 0.25, y + 0.58], [R, y + 0.58]] : [[R + 0.25, y, M.TRIM], [R + 0.25, y + 0.5], [R + 0.18, y + 0.58], [R, y + 0.58]], { seg, cx, cz });
  for (let i = 0; i <= np; i++) { const t = i / np * PI / 2; prof.push([R * cos(t) + 0.02, y + 0.58 + H * sin(t), M.WINDOW]); }
  mb.lathe(prof, { seg, cx, cz, flat: true });
  mb.mat = M.GOLD;
  if (!lod) for (let k = 0; k < seg; k++) { const a = k / seg * TAU, rib = prof.map((p) => [cx + (p[0] + 0.03) * cos(a), p[1] + 0.02, cz + (p[0] + 0.03) * sin(a), 0.05]); mb.tube(rib, 4, false); }
  mb.lathe(lod > 1 ? [[0.35, y + 0.5 + H, M.GOLD], [0.12, y + 0.9 + H], [0, y + 1.7 + H]] : [[0.35, y + 0.5 + H, M.GOLD], [0.35, y + 0.75 + H], [0.12, y + 0.9 + H], [0.08, y + 1.5 + H], [0, y + 1.7 + H]], { seg: lod > 1 ? 4 : 6, cx, cz });
}
const WIN = { t: 1, m: 0.55, s: 0.95, hs: 2.0, d: 0.28 }, DOOR = { t: 3, m: 0.6, s: 0.02, hs: 2.25, d: 0.34 };
// garden villa: one or two rounded volumes of 2-3 storeys, arched windows, roof terraces, maybe a cupola. Returns
// the mesh and anchors [x, y, z, yaw, kind] (0 vine over a parapet, 1 roof shrub, 2 planter). Built twice: the first pass
// finds the wing (`wr` = [cx, cz, hx, hz]) so the second leaves the walls blank where the volumes meet.
function meshVilla(seed, lod, wr) {
  if (wr === undefined) wr = meshVilla(seed, lod, null).wr;
  const mb = new MB(8192), rng = RNG(seed * 131 + 7), anchors = [], circ = rng() < 0.28; let wOut = null, wTop = 0;
  const mid = (F, i, n) => F.P((i + 0.5) * F.L / n, 0, 0);
  const st = rng() < 0.45 ? 3 : 2, hs = [3.9, 3.2, 3.1].slice(0, st);
  const hx = circ ? 0 : 4.6 + rng() * 2.6, hz = circ ? 0 : 3.6 + rng() * 1.6, R = 4.5 + rng() * 1.6;
  const main = circ ? [fRound(0, 0, R, 0, TAU)] : rrect(0, 0, hx, hz, 0.9), ex = circ ? R : hx, ez = circ ? R : hz;
  // terrace slab with a step
  mb.mat = M.TERRACE; mb.lathe([[ex + ez + 0.4, -0.5], [ex + ez + 0.4, 0.14], [ex + ez + 0.34, 0.2], [0, 0.2]].map((p) => [p[0] * 0.62 + 2.2, p[1]]), { seg: lod > 1 ? 8 : lod ? 12 : 20 });
  // half a window opening plus a hand
  const GAP = 1.15, atWing = (fi, i, n) => { if (!wr) return false; const p = mid(main[fi], i, n); return abs(p[0] - wr[0]) < wr[2] + GAP && abs(p[2] - wr[1]) < wr[3] + GAP; };
  const inMain = (F, i, n) => { const p = mid(F, i, n); return circ ? hypot(p[0], p[2]) < R + GAP : abs(p[0]) < hx + GAP && abs(p[2]) < hz + GAP; };
  const style = (fi, i, n, s) => (s === 0 && fi === 0 && i === (n >> 1) ? DOOR : (atWing(fi, i, n) || h2(seed * 7 + fi * 13 + s, i) < 0.16 ? { t: 0 } : s === 0 ? { ...WIN, hs: 2.3, s: 0.8 } : WIN));
  const top = volume(mb, main, 0.2, hs, circ ? 2.6 : 3.0, style, { lod });
  const perim = (frames, y) => { for (const F of frames) { const n = max(1, round(F.L / 2.7)); for (let i = 0; i < n; i++) { const u = (i + 0.5) * F.L / n, p = F.P(u, y, 0.16), nn = F.N(u, 0, 0, 1); anchors.push([p[0], y, p[2], atan2(nn[0], nn[2]), 0]); } } };
  perim(main, top + 0.95);
  anchors.push([ex * 0.4 * (rng() - 0.5), top, ez * 0.4 * (rng() - 0.5), rng() * 6, 1], [ex + 1.2, 0.2, 1.9, PI / 2, 2], [ex + 1.2, 0.2, -1.9, PI / 2, 2]);
  if (rng() < 0.62) { // lower wing
    const wx = 3.2 + rng() * 1.6, wz = 2.8 + rng() * 1.4, sd = rng() < 0.5 ? 1 : -1, cx = (rng() - 0.5) * ex * 0.6, cz = sd * (ez + wz - 0.8);
    wOut = [cx, cz, wx, wz];
    const wing = rrect(cx, cz, wx, wz, 0.8), wt = volume(mb, wing, 0.2, hs.slice(0, st - 1), 3.0, (fi, i, n, s) => (inMain(wing[fi], i, n) || h2(seed * 3 + fi, i + s * 5) < 0.2 ? { t: 0 } : WIN), { lod });
    wTop = wt + 0.95;
    perim(wing, wt + 0.95); anchors.push([cx, wt, cz, rng() * 6, 1], [cx + 1.2, wt, cz - 0.5, rng() * 6, 1]);
    if (rng() < 0.4) cupola(mb, cx, wt, cz, 1.5 + rng() * 0.5, lod);
  }
  if (rng() < 0.5) cupola(mb, 0, top, 0, 1.7 + rng() * 0.9, lod);
  // collision shape: main radius if round, half sizes, parapet top; wing centre, half sizes (-1 if none), top
  return { mesh: mb.build(), anchors, wr: wOut, shape: [circ ? R : 0, hx, hz, top + 0.95, wOut ? wOut[0] : 0, wOut ? wOut[1] : 0, wOut ? wOut[2] : -1, wOut ? wOut[3] : -1, wTop] };
}

// arcaded hall along a ring
// built in place, a0 to a1 at radius rc, `dep` deep: arcade and loggia on the `front` side (+1 outer, -1 inner),
// windows on the other, attic storey, terrace roof with cupolas. No LODs; Low builds it at level 1.
function hall(mb, rc, a0, a1, dep, front, seed, anchors) {
  const lod = LV > 1 ? 1 : 0;
  const Ro = rc + dep / 2, Ri = rc - dep / 2, H1 = 7.4, H2 = 3.3, arc = { t: 2, m: 0.75, s: 0, hs: 4.5, d: 0.9 }, win = { t: 1, m: 0.9, s: 1.3, hs: 3.6, d: 0.3 }, att = { t: 1, m: 0.95, s: 0.7, hs: 1.5, d: 0.26 };
  const end = (a, flip) => { const p = [Ro * cos(a), Ro * sin(a)], q = [Ri * cos(a), Ri * sin(a)]; return flip ? fStraight(q[0], q[1], p[0], p[1]) : fStraight(p[0], p[1], q[0], q[1]); };
  const Fo = fRound(0, 0, Ro, a0, a1), Fi = fRound(0, 0, Ri, a0, a1, true), frames = [Fo, end(a1, false), Fi, end(a0, true)];
  const fa = front > 0 ? 0 : 2;
  const top = volume(mb, frames, LAND, [H1, H2], 4.4, (fi, i, n, s) => (s ? (fi % 2 ? { t: 0 } : att) : fi === fa ? arc : fi % 2 ? (i === (n >> 1) ? { ...DOOR, hs: 3.4, m: 1.2 } : { t: 0 }) : win), { mat: M.MARBLE, lod });
  // loggia: back wall 3.4 m behind the arcade, and a ceiling over the walk
  const Rb = front > 0 ? Ro - 3.4 : Ri + 3.4, Fb = fRound(0, 0, Rb, a0, a1, front < 0), n = max(1, round(Fb.L / 4.4));
  mb.mat = M.MARBLE; for (let i = 0; i < n; i++) bay(mb, Fb, i * Fb.L / n, Fb.L / n, LAND, LAND + H1 - 0.5, i % 3 === 1 ? { ...DOOR, hs: 3.1, m: 1.1, lod } : { ...win, s: 1.1, hs: 3.1, lod });
  const S = max(2, ceil((a1 - a0) * rc / 2)), Rf = front > 0 ? Ro - 0.9 : Ri + 0.9;
  for (let i = 0; i < S; i++) {
    const A = mix(a0, a1, i / S), B = mix(a0, a1, (i + 1) / S), y = LAND + H1 - 0.5;
    mb.mat = M.TRIM; mb.quad(mb.v(Rf * cos(A), y, Rf * sin(A), 0, -1, 0, 0.45), mb.v(Rf * cos(B), y, Rf * sin(B), 0, -1, 0, 0.45), mb.v(Rb * cos(B), y, Rb * sin(B), 0, -1, 0, 0.35), mb.v(Rb * cos(A), y, Rb * sin(A), 0, -1, 0, 0.35));
    mb.mat = M.PAVE; mb.quad(mb.v(Rf * cos(A), LAND + 0.04, Rf * sin(A), 0, 1, 0, 0.7), mb.v(Rf * cos(B), LAND + 0.04, Rf * sin(B), 0, 1, 0, 0.7), mb.v(Rb * cos(B), LAND + 0.04, Rb * sin(B), 0, 1, 0, 0.55), mb.v(Rb * cos(A), LAND + 0.04, Rb * sin(A), 0, 1, 0, 0.55));
  }
  // roof: cupolas along the middle, vines over the parapets
  const nc = max(1, round((a1 - a0) * rc / 19));
  for (let i = 0; i < nc; i++) { const a = mix(a0, a1, (i + 0.5) / nc); cupola(mb, rc * cos(a), top, rc * sin(a), 2.3 + 0.8 * h2(seed, i), lod); }
  for (const [F, sg] of [[Fo, 1], [Fi, -1]]) { const m = max(1, round(F.L / 2.7)); for (let i = 0; i < m; i++) { const u = (i + 0.5) * F.L / m, p = F.P(u, top + 0.95, 0.16), nn = F.N(u, 0, 0, 1); anchors.push([p[0], top + 0.95, p[2], atan2(nn[0], nn[2]), 0]); if (i % 3 === 0) { const q = F.P(u, top, -1.6); anchors.push([q[0], top, q[2], 0, 1]); } } }
}

// great glass dome on a marble drum
// { solid, glass }: drum with windows, floor and ribs; faceted glass shell
function meshDome(R, lod) {
  const mb = new MB(1 << 14), gl = new MB(4096), HD = 8.5 + R * 0.12, nb = round(TAU * R / (lod ? 9 : 4.6)) & ~1;
  mb.lathe([[R + 4.2, -0.6, M.TRIM], [R + 4.2, 0.22], [R + 4.1, 0.3, M.STEP], [R + 2.8, 0.3, M.TRIM], [R + 2.8, 0.52], [R + 2.7, 0.6, M.STEP], [R + 1.4, 0.6, M.TRIM], [R + 1.4, 0.82], [R + 1.3, 0.9, M.PAVE], [R - 1, 0.9]], { seg: lod ? 24 : 48 });
  const F = fRound(0, 0, R, 0, TAU), w = F.L / nb;
  mb.mat = M.MARBLE;
  for (let i = 0; i < nb; i++) bay(mb, F, i * w, w, 0.9, 0.9 + HD, i % (nb >> 2) === 0 ? { t: 3, m: w * 0.2, s: 0.02, hs: 4.6, d: 0.8, lod, foot: 1 } : { t: 1, m: w * 0.21, s: 1.5, hs: 5, d: 0.7, lod, foot: 1 });
  const y = 0.9 + HD;
  mould(mb, F, 0, F.L, [[-0.5, y, M.TRIM], [-0.5, y + 0.5], [0.3, y + 0.5], [0.36, y + 0.42], [0.36, y + 0.25], [0.1, y + 0.05], [0.1, y - 0.3], [0, y - 0.4]], lod ? 24 : 48);
  // inside: drum's inner face and floor, seen through the glass
  mb.lathe([[R - 0.5, y + 0.5, M.MARBLE], [R - 0.5, 0.9, M.GROUND], [0, 0.9]], { seg: lod ? 24 : 48, ao: (r, yy) => (yy < y ? 0.75 : 1) });
  // glass shell: slightly pointed dome of flat panes between ribs and rings
  const NR = lod ? 4 : 7, Rg = R - 0.25, prof = [], hgt = R * 0.92;
  for (let i = 0; i <= NR; i++) { const t = i / NR * PI / 2 * 0.985; prof.push([Rg * pow(cos(t), 0.85) + 0.3 * (1 - i / NR), y + 0.5 + hgt * sin(t)]); }
  const nm = lod ? nb : nb * 2;
  gl.mat = 0; gl.lathe(prof, { seg: nm, flat: true });
  mb.mat = M.GOLD;
  for (let k = 0; k < nm; k += lod ? 2 : 1) { const a = k / nm * TAU; mb.tube(prof.map((p) => [(p[0] + 0.04) * cos(a), p[1] + 0.03, (p[0] + 0.04) * sin(a), k % 2 ? 0.055 : 0.1]), lod ? 3 : 4, false); }
  for (let i = 1; i < NR; i++) { const ring = []; for (let k = 0; k <= nm; k++) { const a = k / nm * TAU; ring.push([(prof[i][0] + 0.04) * cos(a), prof[i][1] + 0.03, (prof[i][0] + 0.04) * sin(a), 0.07]); } mb.tube(ring, lod ? 3 : 4, false); }
  const ty = prof[NR][1], tr = prof[NR][0];
  mb.lathe([[tr + 0.4, ty - 0.3, M.GOLD], [tr + 0.4, ty + 0.3], [tr * 0.7, ty + 0.6], [tr * 0.7, ty + 2.2], [tr * 0.9, ty + 2.4], [0.3, ty + 3.6], [0.12, ty + 3.8], [0.1, ty + 5.4], [0, ty + 5.6]], { seg: lod ? 8 : 12 });
  return { solid: mb.build(), glass: gl.build(), top: ty };
}

// populating the world: domes, halls, villas, trees, flowers, vines, rocks, craft
// gH: land mesh height. hard (for collide.js): domes [x, z, R], halls [radius, mid angle, half angle, depth],
// villas [x, y, z, cos, sin, scale, variant], and each variant's shape
function populate({ type, put, paint, MAP, balRun, gH, hard }) {
  // farmland and wild land draw from their own stream, so changes there move nothing in the city
  const rngA = RNG(20261), rngB = RNG(90210); let rng = rngA; const rr = (a, b) => a + (b - a) * rng();
  // plant types
  // leaf tints are square roots (the shader squares them); alpha seeds the flower colour
  const TINT = { olive: [0.55, 0.59, 0.47], plane: [0.38, 0.49, 0.28], pine: [0.32, 0.42, 0.27], bloom: [0.4, 0.49, 0.3], cypress: [0.26, 0.34, 0.22], shrub: [0.36, 0.47, 0.28] };
  // no two crowns the same green
  const tintOf = (k, seed) => { const c = TINT[k], v = 0.78 + 0.34 * rng(), w = rng(); return rgb(c[0] * v * (0.92 + 0.22 * w), c[1] * v * (0.94 + 0.1 * rng()), c[2] * v * (1.12 - 0.25 * w), (seed & 255) / 255); };
  // trees: two variants per kind, four LODs. CROWN: each variant's crown reach at scale 1, the planting spacing. Fixed,
  // not measured: re-measuring would move every tree; a new kind needs its own entry.
  const CROWN = { olive: [5.091632558262888, 6.610734612997041], plane: [6.196414964566972, 7.050782126253885], pine: [6.66909194238408, 6.577589764967548], bloom: [4.719842778853082, 5.045086544746204], cypress: [1.3475943214130373, 1.3544764400252955] };
  const trees = {}, crowns = {};
  // Low: one level coarser, a fifth level from 250 m, forest thinning to a fifth beyond 750 m. Medium: the fifth level
  // replaces the fourth beyond 330 m. Distances in LODK units.
  const low = LV > 1, TL = QL([0, 1, 2, 3], [0, 1, 2, 4], [1, 2, 3, 4]);
  const treeType = (k, v, gen, ...d) => { const t = type(TL.map(gen), K.LEAF, ...d); crowns[t] = CROWN[k][v]; return t; };
  for (const k of ['olive', 'plane', 'pine', 'bloom']) trees[k] = [0, 1].map((v) => treeType(k, v, (l) => meshTree(k.length * 97 + v * 31 + 5, SPECIES[k], l), ...QL([85, 215, 3400, 0, 0, 330], [110, 280, 3400, 0, 0, 430], [90, 220, 3400, 1500, 0, 500])));
  trees.cypress = [0, 1].map((v) => treeType('cypress', v, (l) => meshCypress(41 + v, l), ...QL([90, 225, 3400, 0, 0, 340], [117, 292, 3400, 0, 0, 442], [95, 230, 3400, 1500, 0, 520])));
  // crowns may overlap by `lap` of their radii at most, so leaves don't cross leaves (a third cheaper to draw); rows
  // planted first (spoke cypresses) have right of way
  const CELL = 12, planted = new Map(); let nTree = 0, nCut = 0;
  const roomFor = (x, z, r, lap) => {
    const cx = floor(x / CELL), cz = floor(z / CELL), n = ceil((r + 14) * lap / CELL);
    for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) { const c = planted.get(i * 8192 + j); if (c) for (let q = 0; q < c.length; q += 3) if ((x - c[q]) ** 2 + (z - c[q + 1]) ** 2 < ((r + c[q + 2]) * lap) ** 2) return false; }
    const key = cx * 8192 + cz, c = planted.get(key); if (c) c.push(x, z, r); else planted.set(key, [x, z, r]);
    return true;
  };
  // all random numbers are drawn before deciding, so a skipped tree moves nothing else. `walls`: keep the crown off buildings
  const tree = (k, x, y, z, s = 1, seed = (rng() * 256) | 0, lap = 0.69, walls = false) => {
    const ty = trees[k][seed & 1], sc = s * rr(0.85, 1.2), q = qYaw(rng() * TAU), tint = tintOf(k, seed), sy = rr(0.9, 1.15);
    if ((walls && !free(x, z, crowns[ty] * sc * 0.45 - 1.2)) || !roomFor(x, z, crowns[ty] * sc, lap)) { nCut++; return false; }
    put(ty, x, y, z, sc, q, tint, sy); nTree++; return true;
  };
  const shrubDef = [[0.9, 0.8, LT.HYDRANGEA, 40, 0.34, { tile2: LT.BROAD, frac2: 0.5 }], [0.6, 0.55, LT.LAVENDER, 30, 0.34, { up: 1 }], [1.1, 0.9, LT.BLOSSOM, 44, 0.36, { tile2: LT.BROAD, frac2: 0.5 }], [1.0, 1.1, LT.BROAD, 30, 0.46, {}], [0.8, 0.5, LT.BLOSSOM, 30, 0.32, { tile2: LT.LAVENDER, frac2: 0.5 }]];
  const shrubs = shrubDef.map((d, i) => type([meshShrub(11 + i, d[0], d[1], d[2], d[3], d[4] * LEAFK, d[5]), meshShrub(11 + i, d[0], d[1], d[2], ceil(d[3] / 3), d[4] * 1.7 * LEAFK, d[5]), meshShrub(11 + i, d[0], d[1], d[2], 4, d[4] * 3.1 * LEAFK, d[5])], K.LEAF, 120, 290, 1400, 420));
  // flower seeds per kind: hydrangea blue / white / rose, lavender lilac, bougainvillea magenta, mixed
  const SEEDS = [[3, 3, 4, 1], [2, 6], [0, 5, 5, 1], [4], [1, 4, 7, 0]];
  const shrub = (k, x, y, z, s = 1) => put(shrubs[k], x, y, z, s * rr(0.8, 1.3), qYaw(rng() * TAU), tintOf('shrub', SEEDS[k][(rng() * SEEDS[k].length) | 0]), rr(0.85, 1.2));
  // width, drop, cards, blossom share
  const vines = [[2.8, 2.3, 36, 0.0], [2.8, 2.6, 40, 0.55], [2.6, 1.6, 30, 0.3]].map((d, i) => type([meshVine(71 + i, d[0], d[1], d[2], d[3]), meshVine(71 + i, d[0], d[1], ceil(d[2] / 3), d[3], 1.7), meshVine(71 + i, d[0], d[1], 7, d[3], 3.4)], K.LEAF, 140, 300, 1200, 400));
  const vine = (x, y, z, yaw, k = (rng() * 3) | 0) => put(vines[k], x, y, z, rr(0.9, 1.25), qYaw(yaw), tintOf('shrub', [0, 5, 1, 0, 2][(rng() * 5) | 0]), rr(0.8, 1.3));
  const tPlanter = type([meshPlanter(0), meshPlanter(1)], K.SOLID, 100, 1e9, 420), tUrn = type([meshUrn()], K.SOLID, 1e9, 1e9, 200);
  const planter = (x, y, z, yaw) => { put(tPlanter, x, y, z, 1, qYaw(yaw)); const c = cos(yaw), s = sin(yaw), k = (rng() * 5) | 0; for (const o of [-0.65, 0.65]) shrub(k, x + c * o, y + 0.7, z - s * o, 0.62); };
  // [x, z, radius] claimed by buildings
  const occ = [], free = (x, z, r) => { for (const o of occ) if ((x - o[0]) ** 2 + (z - o[1]) ** 2 < (r + o[2]) ** 2) return false; return true; };

  // civic ring: domes, halls, plazas
  const domes = [15, 18.5, 22].map((R) => { const a = meshDome(R, 0), b = meshDome(R, 1); return { R, solid: type([a.solid, b.solid], K.SOLID, 260, 1e9, 1e9), glass: type([a.glass, b.glass], K.GLASS, 260, 1e9, 1e9, 0, NO_NEAR) }; });
  const hm = new MB(1 << 16), hallAnchors = [];
  for (let k = 0; k < 6; k++) {
    const A = TOWERS[k];
    for (const sd of [-1, 1]) {
      let a = A + sd * rr(15.5, 18.5) * DEG, r = rr(170, 178), d = domes[(k * 2 + (sd > 0 ? 1 : 0)) % 3], tries = 0;
      // keep clear of bays and canal edges: step inwards, then try a smaller dome
      while (edgeDist(r * cos(a), r * sin(a)) < d.R + 9.5 && tries++ < 40) { if (tries % 4 === 0 && d.R > 15) d = domes[domes.indexOf(d) - 1]; else { r -= 2.5; a += sd * 0.6 * DEG; } }
      if (AUTO && edgeDist(r * cos(a), r * sin(a)) < d.R + 5) console.log(`dome ${k}/${sd} overhangs its quay`);
      const x = r * cos(a), z = r * sin(a);
      put(d.solid, x, LAND, z, 1, qYaw(rng() * 6)); put(d.glass, x, LAND, z); occ.push([x, z, d.R + 5.5]); hard.domes.push(x, z, d.R); paint(x, z, d.R + 9, 0, 255, 2);
      // a garden under the glass
      for (let i = 0; i < 9; i++) { const b = rng() * TAU, q = i ? rr(3, d.R - 6) : 0; tree(i ? ['olive', 'bloom', 'olive'][i % 3] : 'plane', x + q * cos(b), LAND + 0.9, z + q * sin(b), (i ? 0.95 : 1) * d.R / 18); }
      for (let i = 0; i < 26; i++) { const b = rng() * TAU, q = rr(1, d.R - 2.5); shrub((rng() * 5) | 0, x + q * cos(b), LAND + 0.9, z + q * sin(b)); }
      // beds and cypress around the steps, only on dry ground
      const dry = (X, Z, m) => zoneOf(X, Z) === 2 && edgeDist(X, Z) > m;
      for (let i = 0; i < 20; i++) {
        const b = i / 20 * TAU + rng() * 0.1, q = d.R + 6.6, X = x + q * cos(b), Z = z + q * sin(b), X2 = x + (q + 1.5) * cos(b), Z2 = z + (q + 1.5) * sin(b); if (i % 5 === 0) continue;
        if (dry(X, Z, 1.6)) shrub((k + i * 3) % 5, X, LAND, Z); if (i % 5 === 2 && dry(X2, Z2, 2)) tree('cypress', X2, LAND, Z2, 0.8);
      }
    }
    // arcaded hall along the moat, facing the sanctuary
    const a0 = A - 20.5 * DEG, a1 = A + 20.5 * DEG; let rm = 0; for (let t = a0; t <= a1; t += 0.02) rm = max(rm, RB.moat(t));
    const rc = rm + 10.5; hall(hm, rc, a0, a1, 11, -1, k, hallAnchors); hard.halls.push(rc, (a0 + a1) / 2, (a1 - a0) / 2, 11);
    for (let t = a0; t <= a1; t += 0.03) occ.push([rc * cos(t), rc * sin(t), 7]);
  }
  put(type([hm.build()], K.SOLID), 0, 0, 0);
  for (const a of hallAnchors) { if (a[4] === 0) { if (rng() < 0.5) vine(a[0], a[1], a[2], a[3]); } else shrub((rng() * 5) | 0, a[0], a[1], a[2], 1.1); }
  // towers stand clear
  for (let k = 0; k < 6; k++) occ.push([TOWER_R * cos(TOWERS[k]), TOWER_R * sin(TOWERS[k]), 12]);

  // garden quarter: villas
  const NV = 14, villas = [];
  // Low: one level coarser (far level: windows laid on plain walls, see `bay`)
  for (let v = 0; v < NV; v++) { const a = meshVilla(v + 1, low ? 1 : 0), b = meshVilla(v + 1, low ? 2 : 1); villas.push({ ty: type([a.mesh, b.mesh], K.SOLID, 330, 1e9, 3000), anchors: a.anchors }); hard.shapes.push(...a.shape); }
  const PLASTER = [[0.92, 0.85, 0.72], [0.9, 0.86, 0.78], [0.84, 0.84, 0.82], [0.72, 0.86, 0.84], [0.93, 0.74, 0.7], [0.93, 0.9, 0.84], [0.9, 0.8, 0.62]];
  let nVilla = 0;
  const villa = (x, y, z, yaw) => {
    const vi = (rng() * NV) | 0, v = villas[vi], s = rr(0.92, 1.1), c = PLASTER[(rng() * PLASTER.length) | 0], co = cos(yaw), si = sin(yaw);
    put(v.ty, x, y, z, s, qYaw(yaw), rgb(c[0], c[1], c[2])); occ.push([x, z, 8.2 * s]); nVilla++; hard.villas.push(x, y, z, co, si, s, vi);
    if (hypot(x, z) < 420) { paint(x, z, 9.5, 2, 200, 2.5); paint(x, z, 7, 1, 230, 2); }
    for (const a of v.anchors) {
      const X = x + (a[0] * co + a[2] * si) * s, Z = z + (-a[0] * si + a[2] * co) * s, Y = y + a[1] * s;
      if (a[4] === 0) { if (rng() < 0.7) vine(X, Y, Z, a[3] + yaw, rng() < 0.6 ? 1 : (rng() * 3) | 0); } else if (a[4] === 1) { shrub((rng() * 5) | 0, X, Y, Z, 1.1); if (rng() < 0.5) put(tUrn, X + 1, Y, Z + 0.6, 1.2); } else if (rng() < 0.8) planter(X, Y, Z, a[3] + yaw);
    }
  };
  for (const [fi, fo] of [[RB.mid, RB.chi], [RB.cho, RB.gar]]) for (let r = 262; r < 372; r += 21.5) {
    const n = floor(TAU * r / 25);
    for (let i = 0; i < n; i++) {
      const t = (i + rr(0.15, 0.85)) / n * TAU, q = r + rr(-6, 6), x = q * cos(t), z = q * sin(t);
      if (q < fi(t) + 12 || q > fo(t) - 12 || spokeLat(x, z) < 18 || !free(x, z, 9)) continue;
      villa(x, LAND, z, t + (rng() < 0.5 ? 0 : PI) + rr(-0.5, 0.5));
    }
  }

  // trees and flowers in the city
  // spoke cypress rows: the city's vertical rhythm
  for (const s of SPOKES) for (let r = 128; r < 640; r += 8.5) for (const sd of [-1, 1]) {
    const x = r * cos(s) - sd * 10.6 * sin(s), z = r * sin(s) + sd * 10.6 * cos(s), zn = zoneOf(x, z);
    if (r < 420 ? (zn === 4 || zn === 6) && edgeDist(x, z) > 13 && free(x, z, 1.5) : abs(angd(s, PI / 2)) > 0.1 && coastR(s) - r > 30 && rng() < 0.7) tree('cypress', x, r < 420 ? LAND : gH(x, z), z);
    // planters along the paved edge
    if (r < 420 && (zn === 2 || zn === 4 || zn === 6) && edgeDist(x, z) > 4) { const px = (r + 4.2) * cos(s) - sd * 8.4 * sin(s), pz = (r + 4.2) * sin(s) + sd * 8.4 * cos(s); if (zoneOf(px, pz) === zn && edgeDist(px, pz) > 3) planter(px, LAND, pz, -s); }
  }
  const pick = (x, z) => { const h = rng(), n = fbm(x / 60 + 5, z / 60 + 2, 2); return h < 0.17 ? 'cypress' : h < 0.17 + 0.28 * (1.3 - n) ? 'olive' : h < 0.56 ? 'plane' : h < 0.65 ? 'pine' : 'bloom'; };
  for (let gx = -420; gx < 420; gx += 6.3) for (let gz = -420; gz < 420; gz += 6.3) {
    const x = gx + rr(0, 5.8), z = gz + rr(0, 5.8), zn = zoneOf(x, z);
    if (zn !== 2 && zn !== 4 && zn !== 6) continue;
    const ed = edgeDist(x, z); if (ed < 2.6 || spokeLat(x, z) < 12.5 || !free(x, z, zn === 2 ? 2 : -1.2)) continue;
    if (rng() > (zn === 2 ? 0.42 : 0.86)) continue;
    const k = pick(x, z); tree(k, x, LAND, z, zn === 2 ? 0.9 : 1, undefined, undefined, zn !== 2); if (zn !== 2) paint(x, z, 1.4, 1, 180, 1.5); else { paint(x, z, 1.2, 0, 0, 0.8); paint(x, z, 1.2, 1, 255, 0.8); shrub(3, x + 0.5, LAND, z + 0.3, 0.6); shrub((rng() * 5) | 0, x - 0.4, LAND, z - 0.5, 0.6); }
  }
  // flower beds: drifts of one kind, thickest by villas and paths
  for (let gx = -420; gx < 420; gx += 2.5) for (let gz = -420; gz < 420; gz += 2.5) {
    const x = gx + rr(0, 2.3), z = gz + rr(0, 2.3), zn = zoneOf(x, z);
    if (zn !== 4 && zn !== 6 && zn !== 2) continue;
    const n = fbm(x / 23 + 9, z / 23 + 1, 3), ed = edgeDist(x, z);
    if (ed < 1.4 || spokeLat(x, z) < 8.3 || !free(x, z, 0.3)) continue;
    const bed = zn === 2 ? (n > 0.64 && MAP[((floor(z + 1024) * 2048 + floor(x + 1024)) * 4)] < 128) : n > 0.43 || ed < 5 && n > 0.3;
    if (!bed || rng() < 0.2) continue;
    shrub(floor(fbm(x / 41 + 3, z / 41 + 7, 2) * 9) % 5, x, LAND, z); paint(x, z, 1.3, 1, 255, 1);
  }
  // civic plazas: beds cut into the paving
  for (let i = 0; i < 2600; i++) {
    const t = rng() * TAU, r = rr(130, 214), x = r * cos(t), z = r * sin(t);
    if (zoneOf(x, z) !== 2 || edgeDist(x, z) < 3.2 || spokeLat(x, z) < 9 || !free(x, z, 1.2) || fbm(x / 19 + 2, z / 19 + 6, 2) < 0.52) continue;
    shrub(floor(fbm(x / 37 + 13, z / 37 + 1, 2) * 9) % 5, x, LAND, z); paint(x, z, 1.5, 0, 0, 1.2); paint(x, z, 1.5, 1, 255, 1.2);
  }
  // vines over the quay walls; here and there steps down to the water
  const tLanding = type([meshLanding(0), meshLanding(1)], K.SOLID, 75, 1e9, 1500);
  for (const [f, land] of [[RB.moat, 1], [RB.civ, -1], [RB.mid, 1], [RB.chi, -1], [RB.cho, 1], [RB.gar, -1], [RB.out, 1]]) {
    let next = rr(10, 50);
    for (let t = 0; t < TAU;) {
      const R = f(t), x = R * cos(t), z = R * sin(t), dR = (f(t + 1e-3) - f(t - 1e-3)) / 2e-3, tx = dR * cos(t) - R * sin(t), tz = dR * sin(t) + R * cos(t), l = hypot(tx, tz);
      // outward boundary normal; the vine faces the water
      const nx = tz / l * -land, nz = -tx / l * -land;
      next -= 2.7;
      if (f === RB.out && abs(angd(t, RIV_MOUTH.t)) * R < 16) { t += 2.7 / l; continue; } // river mouth: see below
      if (next < 0 && f !== RB.moat && f !== RB.chi && f !== RB.cho && spokeLat(x, z) > 18) { put(tLanding, x + nx * 0.25, 10.3, z + nz * 0.25, 1, qYaw(atan2(nx, nz))); next = rr(45, 85); t += 6 / l; continue; }
      if (spokeLat(x, z) > 9 && fbm(t * R / 26 + R, 3.3, 2) > (f === RB.moat ? 0.6 : 0.47) && rng() < 0.8) vine(x + nx * 0.1, 10.28, z + nz * 0.1, atan2(nx, nz));
      t += 2.7 / l;
    }
  }

  // outer shelf: villas, woods, shore rocks
  const inWood = (x, z) => woodAt(x, z) > 0.62;
  const onMap = (x, z, ch) => (abs(x) < 1023 && abs(z) < 1023 ? MAP[(floor(z + 1024) * 2048 + floor(x + 1024)) * 4 + ch] : 0);
  for (let i = 0, n = 0; i < 900 && n < 46; i++) {
    const t = rng() * TAU, r = rr(455, 800), x = r * cos(t), z = r * sin(t);
    if (coastR(t) - r < 45 || spokeLat(x, z) < 20 || !free(x, z, 22) || abs(angd(t, PI / 2)) < 0.85 || riverDist(x, z) < 45) continue;
    const h = gH(x, z); if (abs(gH(x + 6, z) - h) + abs(gH(x, z + 6) - h) > 1.3 || h < 6) continue;
    villa(x, h - 0.1, z, rng() * TAU); n++; paint(x, z, 15, 3, 0, 6);
    for (let k = 0; k < 9; k++) { const b = rng() * TAU, q = rr(10, 20), X = x + q * cos(b), Z = z + q * sin(b); tree(k < 3 ? 'cypress' : pick(X, Z), X, gH(X, Z), Z); }
    for (let k = 0; k < 14; k++) { const b = rng() * TAU, q = rr(8.5, 13), X = x + q * cos(b), Z = z + q * sin(b); shrub((rng() * 5) | 0, X, gH(X, Z), Z); }
  }
  for (let gx = -1000; gx < 1000; gx += 8) for (let gz = -1000; gz < 1000; gz += 8) {
    const x0 = gx + 4, z0 = gz + 4, r = hypot(x0, z0), t = atan2(z0, x0); if (r < RB.out(t) + 14 || coastR(t) - r < 12 || r > 1050) continue;
    if (spokeLat(x0, z0) < 9 || !free(x0, z0, 6) || riverDist(x0, z0) < 19) continue;
    if (inWood(x0, z0)) { const x = gx + rr(0, 8), z = gz + rr(0, 8); tree(pick(x, z), x, gH(x, z), z, 1.1, undefined, 0.6); } // woods: a closed canopy, crowns may meet
    else if (rng() < 0.05 && onMap(x0, z0, 3) < 80) { const x = gx + rr(0, 8), z = gz + rr(0, 8); tree(rng() < 0.5 ? 'cypress' : 'olive', x, gH(x, z), z); } // a lone tree, not in a tilled field
  }
  // Medium: coarse level from 150 m; Low: only a coarse one
  const rocks = [1, 2, 3].map((s) => type(QL([meshRock(s)], [meshRock(s), meshRock(s, 4)], [meshRock(s, 3)]), K.SOLID, LV === 1 ? 150 : 1e9, 1e9, 1500));
  for (let t = 0; t < TAU; t += 0.004) {
    if (abs(angd(t, PI / 2)) < 0.8 || rng() < 0.35) continue;
    const r = coastR(t) + rr(-16, 26), x = r * cos(t), z = r * sin(t), h = gH(x, z); if (h > 3.5 || h < -3) continue;
    put(rocks[(rng() * 3) | 0], x, h - 0.2, z, rr(0.8, 4.2), qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.5, 0.5))), 0xffffffff, rr(0.6, 1.1));
  }
  // forest on the lower mountain slopes, thinning with height
  for (let gx = -2900; gx < 3100; gx += 15) for (let gz = -3300; gz < -430; gz += 15) {
    const x = gx + rr(0, 15), z = gz + rr(0, 15), r = hypot(x, z); if (r < 700 || northOf(x, z) < 0.25) continue;
    const h = gH(x, z); if (h < 12 || h > 330 + 130 * fbm(x / 300, z / 300, 2)) continue;
    if (abs(gH(x + 8, z) - h) + abs(gH(x, z + 8) - h) > 9 || fbm(x / 210 + 1, z / 210 + 5, 3) < 0.36 + h / 1400 || riverDist(x, z) < 15) continue;
    tree(rng() < 0.55 ? 'pine' : rng() < 0.6 ? 'plane' : 'cypress', x, h, z, rr(1.2, 1.9), undefined, 0.55);
  }

  // farmland: lanes, farms, orchards, hedges and walls
  // what stands on the parcels (painted in world.js); the wild land below uses the second random stream
  rng = rngB;
  // clear of canal, coast, river, spoke roads, harbour and buildings
  const open = (x, z, m = 3) => { const r = hypot(x, z), t = atan2(z, x); return r - RB.out(t) > 26 && coastT(t) - r > 28 && riverDist(x, z) > RIV_SHELF + 6 && spokeLat(x, z) > 8.5 && abs(angd(t, PI / 2)) > 48 * DEG && free(x, z, m); };
  // is a circle clear of the trees planted so far?
  const noTree = (x, z, r) => { const cx = floor(x / CELL), cz = floor(z / CELL), n = ceil((r + 8) / CELL); for (let i = cx - n; i <= cx + n; i++) for (let j = cz - n; j <= cz + n; j++) { const c = planted.get(i * 8192 + j); if (c) for (let q = 0; q < c.length; q += 3) if ((x - c[q]) ** 2 + (z - c[q + 1]) ** 2 < (r + c[q + 2] * 0.5) ** 2) return false; } return true; };
  const tHedge = [0, 1].map((v) => type([0, 1, 2].map((l) => meshHedge(v, l)), K.LEAF, 110, 260, 1500, 500)), tWall = type([meshFieldWall()], K.SOLID, 1e9, 1e9, 1300);
  const tFarm = [0, 1, 2].map((v) => type([meshFarm(v, 0), meshFarm(v, 1)], K.SOLID, 300, 1e9, 3000));
  const FIELDSTONE = rgb(0.74, 0.69, 0.62); // darker than the shore rocks
  const NBAND = 11, LANES = [2, 5], secLen = (b) => TAU * (440 + (b + 0.5) * PB) / parcelN(b);
  // lanes: a track along two rings of boundaries, all the way round
  for (const b of LANES) { const n = parcelN(b); for (let v = 0; v < n; v += 1.5 / secLen(b)) { const [x, z] = parcelPt(b, v, b); if (open(x, z, 4)) { paint(x, z, 1.5, 0, 255, 1.3); paint(x, z, 2.4, 3, 0, 1.5); paint(x, z, 1.4, 2, 0, 1.5); } } }
  let nFarm = 0, nEdge = 0;
  for (let b = 0; b < NBAND; b++) for (let s = 0, n = parcelN(b); s < n; s++) {
    const use = parcelUse(b, s); if (!use.farm) continue;
    // a farmstead with trees in the corner of every other parcel with level ground
    if (h2(b * 3 + 1, s * 11 + 5) < 0.5) {
      const [x, z] = parcelPt(b + 0.24, s + 0.26, b), h = gH(x, z);
      if (open(x, z, 15) && noTree(x, z, 11) && h > 6 && abs(gH(x + 8, z) - h) + abs(gH(x, z + 8) - h) < 1.1) {
        const c = PLASTER[(rng() * PLASTER.length) | 0], yaw = -atan2(z, x) + (rng() < 0.5 ? 0 : PI) + rr(-0.3, 0.3);
        put(tFarm[nFarm++ % 3], x, h - 0.12, z, rr(0.95, 1.1), qYaw(yaw), rgb(c[0], c[1], c[2])); occ.push([x, z, 11.5]); paint(x, z, 13, 3, 0, 4); paint(x, z, 12, 2, 0, 3); paint(x, z, 9.5, 0, 255, 3);
        for (let k = 0; k < 5; k++) { const a = rng() * TAU, q = rr(12.5, 17), X = x + q * cos(a), Z = z + q * sin(a); tree(k < 2 ? 'cypress' : k < 4 ? 'olive' : 'plane', X, gH(X, Z), Z); }
        for (let k = 0; k < 6; k++) { const a = rng() * TAU, q = rr(11.5, 14), X = x + q * cos(a), Z = z + q * sin(a); shrub((rng() * 5) | 0, X, gH(X, Z), Z); }
      }
    }
    // orchard rows following the parcel
    if (use.kind === 4) for (let fu = 0.1; fu < 0.92; fu += 7.6 / PB) for (let fv = 0.08; fv < 0.94; fv += 7.6 / secLen(b)) {
      const [x, z] = parcelPt(b + fu, s + fv, b); if (open(x, z, 5)) tree(use.id < 0.5 ? 'olive' : 'bloom', x, gH(x, z), z, 0.62, undefined, 0.6);
    }
  }
  // a boundary from one parcel corner to the next: nothing, hedge, dry-stone wall or tree row; pts ~6 m apart
  const edgeRun = (pts, pick01) => {
    const kind = pick01 < 0.26 ? 0 : pick01 < 0.62 ? 1 : pick01 < 0.8 ? 2 : 3, sort = ['cypress', 'olive', 'plane'][floor(pick01 * 97) % 3]; if (!kind) return;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], c = pts[i + 1], x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2, L = hypot(c[0] - a[0], c[1] - a[1]), y = gH(x, z); if (L < 2 || y < 3 || !open(x, z) || onMap(x, z, 0) > 60) continue;
      const q = qYaw(-atan2(c[1] - a[1], c[0] - a[0])), k = L / 6.2; nEdge++;
      if (kind === 1) put(tHedge[i & 1], x, y - 0.1, z, k, q, tintOf('shrub', 0), rr(0.85, 1.25) / k);
      else if (kind === 2) put(tWall, x, y, z, k, q, FIELDSTONE, 1 / k);
      else if (i % 2 === 0) tree(sort, x, y, z, 0.85, undefined, 0.6);
    }
  };
  const line = (n, f) => { const p = []; for (let i = 0; i <= n; i++) p.push(f(i / n)); return p; };
  for (let b = 0; b < NBAND; b++) for (let s = 0, n = parcelN(b), sl = secLen(b); s < n; s++) {
    const use = parcelUse(b, s), m = parcelPt(b - 0.1, s + 0.5, b), pin = parcelAt(m[0], m[1]), lane = LANES.includes(b);
    // inner edge (a lane has one each side), then the edge towards the next sector
    if (use.farm || parcelUse(pin.b, pin.s).farm) for (const off of lane ? [-3.3, 3.3] : [0]) edgeRun(line(max(1, round(sl / 6.2)), (f) => parcelPt(b + off / PB, s + f, b)), h2(b * 13 + 7 + (off > 0 ? 50 : 0), s * 5 + 2) * (lane ? 0.74 : 1) + (lane ? 0.26 : 0));
    if (use.farm || parcelUse(b, (s + 1) % n).farm) edgeRun(line(10, (f) => parcelPt(b + f, s + 1, b)), h2(b * 13 + 1, s * 5 + 2));
  }
  if (AUTO) console.log(`farms ${nFarm} · boundary segments ${nEdge}`);

  // wild land: bushes, flower drifts, boulders
  // wherever nothing else stands, on the shelf and the open foothills
  const wild = (x, z, hill) => {
    const dn = fbm(x / 75 + 2.2, z / 75 + 9.1, 2), q = rng();
    if (q < 0.12 + 0.5 * sstep(0.4, 0.7, dn)) { // bushes, alone or a few
      for (let i = 0, n = 1 + ((rng() * 3) | 0); i < n; i++) { const X = x + rr(-3.5, 3.5), Z = z + rr(-3.5, 3.5); put(shrubs[3], X, gH(X, Z) - 0.1, Z, rr(1.3, 2.7), qYaw(rng() * TAU), tintOf(rng() < 0.4 ? 'olive' : 'shrub', 4), rr(0.7, 1.1)); }
    } else if (q < 0.75 && fbm(x / 38 + 6.1, z / 38 + 1.7, 2) > 0.58) { // a drift of one flower
      const k = [1, 4, 0, 2][floor(fbm(x / 160 + 3, z / 160 + 8, 2) * 8) & 3]; for (let i = 0; i < 4; i++) { const X = x + rr(-5, 5), Z = z + rr(-5, 5); shrub(k, X, gH(X, Z), Z, 0.8); }
    } else if (q > (hill ? 0.8 : 0.9)) { // boulders, half sunk
      for (let i = 0, n = 1 + ((rng() * 3) | 0); i < n; i++) { const X = x + rr(-4, 4), Z = z + rr(-4, 4), s = rr(0.5, hill ? 3.2 : 1.9); put(rocks[(rng() * 3) | 0], X, gH(X, Z) - 0.3 * s, Z, s, qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.4, 0.4))), FIELDSTONE, rr(0.6, 1.1)); }
    }
  };
  for (let gx = -1160; gx < 1160; gx += 13) for (let gz = -1160; gz < 1160; gz += 13) {
    const x = gx + rr(0, 13), z = gz + rr(0, 13), r = hypot(x, z), t = atan2(z, x);
    if (r < RB.out(t) + 16 || r > 1160 || coastT(t) - r < 8 || abs(angd(t, PI / 2)) < 45 * DEG || onMap(x, z, 3) > 80 || onMap(x, z, 0) > 80 || spokeLat(x, z) < 7 || riverDist(x, z) < RIV_SHELF || !free(x, z, 2) || gH(x, z) < 2.5) continue;
    wild(x, z, false);
  }
  for (let gx = -2900; gx < 3100; gx += 16) for (let gz = -3400; gz < -500; gz += 16) {
    const x = gx + rr(0, 16), z = gz + rr(0, 16), r = hypot(x, z); if (r <= 1160 || northOf(x, z) < 0.15 || riverDist(x, z) < RIV_SHELF) continue;
    const h = gH(x, z); if (h < 2.5 || h > 520 || abs(gH(x + 8, z) - h) + abs(gH(x, z + 8) - h) > 11) continue;
    wild(x, z, true);
  }
  rng = rngA;

  // moored craft stay put; flying ones are moved by the vertex shader, so never culled and not baked into shadows
  const tCraftIdle = type([meshCraft()], K.SOLID, 1e9, 1e9, 2500), tCraft = type([meshCraft()], K.SOLID, 1e9, 1e9, 1e9, 0, ALWAYS | NO_BAKE);
  // harbour: stepped quays, south pier, breakwaters
  const xm = new MB(1 << 15), S90 = PI / 2;
  // steps rising 0.18 m up and in from (r, y)
  const steps = (r, y, n) => { const p = []; for (let i = 0; i < n; i++) { p.push([r, y + 0.18, M.STEP]); r -= 0.3; y += 0.18; p.push([r, y, M.STEP]); } return p; };
  // occlusion for flights [r, y, n]: the back of each tread is darker, so a stair reads as steps from any side
  const stepAO = (...fl) => (r, y) => { for (const [r0, y0, n] of fl) if (r <= r0 + 0.01 && r >= r0 - n * 0.3 - 0.01 && y >= y0 - 0.01) return (r0 - r) / 0.3 - (y - y0) / 0.18 > -0.5 ? 0.5 : 1; return y < 1 ? 0.6 + 0.4 * sstep(-6, 1, y) : 1; };
  // quays: ten sectors of one mesh, each with its own LOD (a ramp beyond ~130 m, see meshPodiumStair)
  const QC = 466, QS = 8.6 * DEG;
  const quay = (far) => { const m = new MB(1 << 13), st = (r, y, n) => (far ? [] : steps(r, y, n)), fl = (r) => (r < 479.3 && r > 471.9) || (r < 461.3 && r > 453.9); m.ea = 255;
    m.lathe([[487, -7, M.QUAY], [487, 1.26, M.TRIM], [486.9, 1.36, M.TERRACE], [479.2, 1.36, M.STEP], ...st(479.2, 1.36, 24), [472, 5.68, M.TERRACE], [461.2, 5.68, M.STEP], ...st(461.2, 5.68, 24), [454, 10, M.TERRACE], [444, 10, M.TRIM], [444, 9.6]],
      { seg: 11, cx: -QC, a0: -QS / 2 - 3e-4, a1: QS / 2 + 3e-4, up: far ? M.STEP : undefined, ao: far ? (r, y) => (y < 1 ? 0.6 + 0.4 * sstep(-6, 1, y) : fl(r) ? 0.8 : 1) : stepAO([479.2, 1.36, 24], [461.2, 5.68, 24]) }); return m.build(); };
  const tQuay = type([quay(0), quay(1)], K.SOLID, 105, 1e9, 1e9);
  for (let k = 0; k < 10; k++) { const a = S90 + (k - 4.5) * QS; put(tQuay, QC * cos(a), 0, QC * sin(a), 1, qYaw(-a)); }
  // quay ends: a closing wall and a kerb; the terrain beside takes the same section (quayY)
  for (const sd of [-1, 1]) {
    const a = S90 + sd * QUAY_END, c = cos(a), s = sin(a), tx = -s * sd, tz = c * sd; // t: away from the quays
    const Wp = (r, y, w) => [r * c + tx * w, y, r * s + tz * w], sec = [[444, 10], [454, 10], [461.2, 5.68], [472, 5.68], [479.2, 1.36], [487, 1.36]];
    const Qd = (p, n, ao = 1) => xm.quad(...p.map((q) => xm.v(q[0], q[1], q[2], n[0], n[1], n[2], ao)));
    xm.mat = M.QUAY; xm.ea = 255; xm.poly([[444, -7], ...sec, [487, -7]].map((p) => Wp(p[0], p[1], 0)), [tx, 0, tz], 0.85); xm.ea = 0;
    xm.mat = M.TRIM;
    for (let i = 0; i < sec.length - 1; i++) {
      const [r0, y0] = sec[i], [r1, y1] = sec[i + 1], sl = (y1 - y0) / (r1 - r0), T = 0.4, B = 0.6;
      Qd([Wp(r0, y0 + T, 0), Wp(r1, y1 + T, 0), Wp(r1, y1 + T, B), Wp(r0, y0 + T, B)], [-sl * c, 1, -sl * s]);
      Qd([Wp(r0, y0 + T, B), Wp(r1, y1 + T, B), Wp(r1, y1 - 1.4, B), Wp(r0, y0 - 1.4, B)], [tx, 0, tz]);
      Qd([Wp(r0, y0 + T, 0), Wp(r1, y1 + T, 0), Wp(r1, y1 - 0.25, 0), Wp(r0, y0 - 0.25, 0)], [-tx, 0, -tz]);
    }
    Qd([Wp(487, 1.76, 0), Wp(487, 1.76, 0.6), Wp(487, -7, 0.6), Wp(487, -7, 0)], [c, 0, s], 0.9);
    Qd([Wp(444, 10.4, 0), Wp(444, 10.4, 0.6), Wp(444, 8.6, 0.6), Wp(444, 8.6, 0)], [-c, 0, -s]);
  }
  xm.ea = 255;
  for (const sd of [-1, 1]) {
    const a0 = S90 + sd * 8 * DEG, a1 = S90 + sd * 37 * DEG;
    xm.lathe([[646, -7, M.QUAY], [646, 2.6, M.TRIM], [645.9, 2.7, M.PAVE], [634.1, 2.7, M.TRIM], [634, 2.6, M.QUAY], [634, -7]], { seg: 50, a0: min(a0, a1), a1: max(a0, a1) });
    // round heads a step above the arm, against z-fighting
    xm.lathe([[9, -7, M.QUAY], [9, 2.72, M.TRIM], [8.9, 2.82, M.PAVE], [5, 2.82, M.TRIM], [5, 3.6], [4.9, 3.7, M.PAVE], [0, 3.7]], { seg: 20, cx: 640 * cos(a0), cz: 640 * sin(a0) });
    cupola(xm, 640 * cos(a0), 3.7, 640 * sin(a0), 2.6, 0);
    xm.lathe([[7.6, -7, M.QUAY], [7.6, 2.72, M.TRIM], [7.5, 2.82, M.PAVE], [0, 2.82]], { seg: 16, cx: 640 * cos(a1), cz: 640 * sin(a1) });
  }
  xm.ea = 0;
  const pier = bridge(xm, 0, 446, 0, 598, SPOKE_W, 10.3, 10.3, 0, 9, -7, 1);
  for (const sd of [-1, 1]) for (let i = 0; i < 19; i++) balRun([sd * (SPOKE_W - 0.19), 10.64, 446 + i * 8], [sd * (SPOKE_W - 0.19), 10.64, 454 + i * 8]);
  // pier deck lies on the round head (a little lower, same reason)
  xm.ea = 255; xm.lathe([[16, -7, M.QUAY], [16, 9.96, M.TRIM], [15.9, 10.26, M.PAVE], [0, 10.26]], { seg: 32, cz: 608, ao: (r, y) => 0.6 + 0.4 * sstep(0, 4, y) }); xm.ea = 0;
  cupola(xm, 0, 10.26, 608, 4.2, 0);
  for (let i = 3; i < 21; i++) { const a = i / 24 * TAU - S90 + PI / 24, b = (i + 1) / 24 * TAU - S90 + PI / 24; balRun([15.4 * cos(a), 10.26, 608 + 15.4 * sin(a)], [15.4 * cos(b), 10.26, 608 + 15.4 * sin(b)]); }

  // finger piers with moored craft, pavilions on the middle terrace
  xm.ea = 255;
  for (let k = -5; k <= 5; k++) {
    if (!k) continue; const a = S90 + k * 6.6 * DEG, c = cos(a), s = sin(a);
    xm.fr = [487 * c, 0, 487 * s, cos(-a), sin(-a), 1]; xm.mat = M.QUAY; xm.box(-0.5, -7, -1.6, 26, 1.1, 1.6, 0.06); xm.mat = M.TERRACE; xm.box(-0.5, 1.1, -1.7, 26.1, 1.36, 1.7, 0.05); xm.fr = null;
    put(tCraftIdle, 505 * c - 3.6 * s, 1.5, 505 * s + 3.6 * c, 1, qYaw(-a), rgb(1, 1, 1, (k + 6) / 12));
    if (k % 2) cupola(xm, 466.5 * c, 5.68, 466.5 * s, 2.4, 0);
  }
  xm.ea = 0;
  // harbour terraces: planters and trees, two halls above, moored craft below
  for (let a = S90 - 40 * DEG; a < S90 + 40 * DEG; a += 8.6 / 460) {
    if (abs(a - S90) < 0.03) continue; const c = cos(a), s = sin(a), i = round(a * 460 / 8.6);
    planter(450.5 * c, 10, 450.5 * s, -a + S90); planter(470.6 * c, 5.68, 470.6 * s, -a + S90);
    if (i % 3 === 0) { tree('cypress', 447 * c, 10, 447 * s, 0.9); tree(i % 2 ? 'bloom' : 'olive', 465 * c, 5.68, 465 * s, 0.9); put(tUrn, 484.5 * c, 1.36, 484.5 * s, 1.5); }
    if (i % 5 === 2) put(tCraftIdle, 491.5 * c, 1.5, 491.5 * s, 1, qYaw(-a + (i % 2 ? 0.3 : 2.8)), rgb(1, 1, 1, (i * 37 % 255) / 255));
  }
  { const hm2 = new MB(1 << 15), an = []; for (const sd of [-1, 1]) { hall(hm2, 433, S90 + min(sd * 4.5, sd * 23) * DEG, S90 + max(sd * 4.5, sd * 23) * DEG, 9, 1, 9 + sd, an); hard.halls.push(433, S90 + sd * 13.75 * DEG, 9.25 * DEG, 9); }
    put(type([hm2.build()], K.SOLID), 0, 0, 0); for (const a of an) { if (a[4] === 0) { if (rng() < 0.5) vine(a[0], a[1], a[2], a[3]); } else shrub((rng() * 5) | 0, a[0], a[1], a[2], 1.1); } }

  // west quay: a bastion on a headland, steps down to the sea
  {
    const [cx, cz] = WQ, a0 = 205 * DEG, a1 = 290 * DEG, top = 16.3, n = 82, re = 24 + n * 0.3 + 3.4;
    // the steps: own mesh around the sector's middle, a ramp from afar
    { const am = (a0 + a1) / 2, ox = 38 * cos(am), oz = 38 * sin(am);
      const fl = (far) => { const m = new MB(1 << 14); m.ea = 255;
        m.lathe([[re, -6, M.QUAY], [re, 1.44, M.TRIM], [re - 0.1, 1.54, M.PAVE], [24 + n * 0.3, 1.54, M.STEP], ...(far ? [] : steps(24 + n * 0.3, 1.54, n)), [24, top, M.PAVE], [22, top, M.PAVE]],
          { seg: 44, cx: -ox, cz: -oz, a0, a1, up: far ? M.STEP : undefined, ao: far ? (r, y) => (y < 1 ? 0.6 + 0.4 * sstep(-6, 1, y) : r > 24.1 && r < 24 + n * 0.3 ? 0.8 : 1) : stepAO([24 + n * 0.3, 1.54, n]) }); return m.build(); };
      put(type([fl(0), fl(1)], K.SOLID, 105, 1e9, 1e9), cx + ox, 0, cz + oz); }
    xm.ea = 255;
    xm.lathe([[24.4, 2, M.QUAY], [24.4, top - 0.3, M.TRIM], [24.3, top, M.PAVE], [0, top]], { seg: 64, cx, cz, a0: a1, a1: a0 + TAU }); xm.lathe([[22, top, M.PAVE], [0, top]], { seg: 24, cx, cz, a0, a1 });
    // side walls of the stepped sector
    for (const [a, sg] of [[a0, -1], [a1, 1]]) { const c = cos(a), s = sin(a); xm.mat = M.QUAY; xm.quad(xm.v(cx + 24 * c, top, cz + 24 * s, -s * sg, 0, c * sg), xm.v(cx + re * c, 1.5, cz + re * s, -s * sg, 0, c * sg), xm.v(cx + re * c, -6, cz + re * s, -s * sg, 0, c * sg), xm.v(cx + 24 * c, -6, cz + 24 * s, -s * sg, 0, c * sg)); }
    xm.ea = 0;
    // balustrades around the terrace
    const m = 42; for (let i = 0; i < m; i++) { const a = mix(a1, a0 + TAU, i / m), b = mix(a1, a0 + TAU, (i + 1) / m); balRun([cx + 23.7 * cos(a), top, cz + 23.7 * sin(a)], [cx + 23.7 * cos(b), top, cz + 23.7 * sin(b)]); }
    // the steps run between sloping cheek walls (a level balustrade can't follow a flight)
    for (const [a, sg] of [[a0, 1], [a1, -1]]) {
      const c = cos(a), s = sin(a), nx = -s * sg, nz = c * sg, r0 = 24, r1 = 24 + n * 0.3, W = 0.55, yy = (r) => top - (r - 24) * 0.6 + 0.95;
      const P = (r, y, w, n0, n1, n2, ao = 1) => xm.v(cx + r * c + nx * w, y, cz + r * s + nz * w, n0, n1, n2, ao);
      xm.mat = M.TRIM;
      xm.quad(P(r0, yy(r0), W, nx, 0, nz), P(r1, yy(r1), W, nx, 0, nz), P(r1, yy(r1) - 1.3, W, nx, 0, nz, 0.6), P(r0, yy(r0) - 1.3, W, nx, 0, nz, 0.6));
      xm.quad(P(r0, yy(r0), 0, -nx, 0, -nz), P(r1, yy(r1), 0, -nx, 0, -nz), P(r1, yy(r1) - 1, 0, -nx, 0, -nz), P(r0, yy(r0) - 1, 0, -nx, 0, -nz));
      xm.quad(P(r0, yy(r0), 0, 0.6 * c, 1, 0.6 * s), P(r1, yy(r1), 0, 0.6 * c, 1, 0.6 * s), P(r1, yy(r1), W, 0.6 * c, 1, 0.6 * s), P(r0, yy(r0), W, 0.6 * c, 1, 0.6 * s));
      xm.quad(P(r1, yy(r1), 0, c, 0, s), P(r1, yy(r1), W, c, 0, s), P(r1, yy(r1) - 1.3, W, c, 0, s), P(r1, yy(r1) - 1.3, 0, c, 0, s));
      xm.quad(P(r0, yy(r0), 0, -c, 0, -s), P(r0, yy(r0), W, -c, 0, -s), P(r0, top, W, -c, 0, -s), P(r0, top, 0, -c, 0, -s));
    }
    // terrace planting, a villa behind
    for (let i = 0; i < 12; i++) { const a = a1 + 0.2 + i * 0.2, r = 20.5; planter(cx + r * cos(a), top, cz + r * sin(a), -a + PI / 2); if (i % 3 === 1) tree('cypress', cx + (r - 2.5) * cos(a), top, cz + (r - 2.5) * sin(a)); }
    // by the head of the steps (shot P6)
    for (let i = 0; i < 5; i++) { const a = a0 + 0.12 + i * 0.13, r = 20.8; planter(cx + r * cos(a), top, cz + r * sin(a), -a + PI / 2); }
    tree('cypress', cx + 17 * cos(a0 + 0.3), top, cz + 17 * sin(a0 + 0.3), 1.1); tree('bloom', cx + 15 * cos(a0 + 0.75), top, cz + 15 * sin(a0 + 0.75));
    for (let i = 0; i < 40; i++) { const a = a1 + 0.3 + rng() * 2.2, r = rr(13, 19.5); shrub((rng() * 5) | 0, cx + r * cos(a), top, cz + r * sin(a)); }
    tree('olive', cx + 9, top, cz - 12); tree('pine', cx + 15, top, cz + 3); villa(cx + 40, gH(cx + 40, cz + 16) - 0.2, cz + 16, 2.9);
    for (let i = 0; i < 110; i++) { const a = rng() * TAU, r = rr(30, 95), x = cx + 14 + r * cos(a), z = cz + 14 + r * sin(a), h = gH(x, z); if (h < 5 && h > -3.5 && hypot(x - cx, z - cz) > re + 2) put(rocks[(rng() * 3) | 0], x, h - 0.3, z, rr(1, 4.5), qMul(qYaw(rng() * 6), qAxis(1, 0, 0.3, rr(-0.5, 0.5))), 0xffffffff, rr(0.6, 1.1)); }
  }
  put(type([xm.build()], K.SOLID), 0, 0, 0);

  // the river and the mountain waterfalls
  // river: a ribbon at the level layout.js found, white where its bed drops, a fall above its source. At the mouth it
  // runs a few metres into the canal, just under its surface (against z-fighting). FALL params: a across, b bed steepness.
  const rv = new MB(4096), fm = new MB(1 << 14), RV = river(), tops = []; rv.mat = 0; rv.ea = 0; fm.mat = M.FALL;
  { let pa = -1, pb = -1, qa = -1, qb = -1, py = WATER;
    for (let z = RIV_MOUTH.z + 4; z > RV.zh + 34; z -= 3) {
      const x = riverX(z), y = riverLevel(z) - (z > RIV_MOUTH.z - 2 ? 0.012 : 0), dx = riverX(z - 1) - x, l = hypot(dx, 1), w = RIV_SHELF - 2, v = 5;
      const A = rv.v(x - w / l, y, z - w * dx / l, 0, 1, 0), B = rv.v(x + w / l, y, z + w * dx / l, 0, 1, 0); if (pa >= 0) rv.quad(pa, A, B, pb); pa = A; pb = B;
      const sl = (y - py) / (3 * l); fm.eb = round(clamp(sl * 2.5, 0, 1) * 255);
      fm.ea = 0; const C = fm.v(x - v / l, y + 0.1, z - v * dx / l, 0, 1, 0.3); fm.ea = 255; const D = fm.v(x + v / l, y + 0.1, z + v * dx / l, 0, 1, 0.3); if (qa >= 0 && sl > 0.16) fm.quad(qa, C, D, qb); qa = C; qb = D; py = y;
    } }
  put(type([rv.build()], K.WATER), 0, 0, 0);
  // a one-arched bridge carries the quay over the mouth, between abutments closing the quay wall
  { const cm = new MB(2048), t = RIV_MOUTH.t, R = RB.out(t) + 0.33, tx = -sin(t), tz = cos(t), cx = R * cos(t), cz = R * sin(t), L = RIV_GAP + 1.2;
    bridge(cm, cx - tx * L, cz - tz * L, cx + tx * L, cz + tz * L, 2.4, 10.31, 10.31, 0.3, 1, FLOOR_Y.out);
    for (const sd of [-1, 1]) { cm.fr = [cx + tx * sd * (L + 0.9), 0, cz + tz * sd * (L + 0.9), tx, -tz, 1]; cm.mat = M.QUAY; cm.box(-1.7, FLOOR_Y.out - 0.2, -2.9, 1.7, 10.2, 2.9, 0.08, false); cm.mat = M.TRIM; cm.box(-1.8, 10.2, -3, 1.8, 10.4, 3, 0.05); cm.fr = null; }
    put(type([cm.build()], K.SOLID), 0, 0, 0); occ.push([cx, cz, 14]); }
  const grad = (x, z) => [(gH(x + 4, z) - gH(x - 4, z)) / 8, (gH(x, z + 4) - gH(x, z - 4)) / 8];
  // walk the fall line a step at a time; keeps its heading across the mountains' level benches. Returns the points
  const fallLine = (x, z, sg, step, n, stop) => {
    const pts = []; let dx = 0, dz = -sg, flat = 0;
    for (let i = 0; i < n; i++) {
      const [gx, gz] = grad(x, z), g = hypot(gx, gz), k = min(1, g / 0.12); flat = g < 0.05 ? flat + 1 : 0;
      if (g > 1e-3) { dx = dx * (1 - k) + sg * gx / g * k; dz = dz * (1 - k) + sg * gz / g * k; const l = hypot(dx, dz) || 1; dx /= l; dz /= l; }
      pts.push([x, z, g, dx, dz]); if (flat * step > 60 || stop(x, z)) break;
      x += dx * step; z += dz * step;
    }
    return pts;
  };
  // the river's fall: the way up the face from the source, reversed
  tops.push(fallLine(riverX(RV.zh + 40), RV.zh + 40, 1, 1.6, 280, (x, z) => gH(x, z) > 330).reverse());
  for (const fx of FALL_X) {
    // the others start above the steepest place on their line and find their own way down
    let z = -1300, best = 0;
    for (let q = -1250; q > -2700; q -= 12) { const h = gH(fx, q), g = abs(gH(fx, q - 6) - gH(fx, q + 6)) / 12; if (h > 110 && h < 420 && g > best) { best = g; z = q; } }
    const up = fallLine(fx, z, 1, 4, 16, () => false), p = up[up.length - 1]; tops.push(fallLine(p[0], p[1], -1, 1.6, 420, (x, z) => riverDist(x, z) < 4));
  }
  // each lies on the rock: five points across on the mesh (gH), a hand above it, 1.6 m steps; narrow where steep
  for (const path of tops) {
    let prev = null, d = 0; const x0 = path[0][0];
    for (const [x, z, g, dx, dz] of path) {
      const wd = mix(7, 3.6, sstep(0.3, 0.9, g)) * (0.75 + 0.5 * fbm((d += 1.6) * 0.07 + x0, 3.3, 2)), row = [], [gx, gz] = grad(x, z);
      fm.eb = round(sstep(0.15, 0.7, g) * 255);
      for (let k = -2; k <= 2; k++) { const px = x - dz * wd * k / 2, pz = z + dx * wd * k / 2; fm.ea = round((k + 2) / 4 * 255); row.push(fm.v(px, gH(px, pz) + 0.12 + 0.2 * (1 - abs(k) / 2), pz, -gx, 1, -gz)); }
      if (prev) for (let k = 0; k < 4; k++) fm.quad(prev[k], row[k], row[k + 1], prev[k + 1]);
      prev = row;
    }
  }
  if (AUTO) console.log('falls from ' + tops.map((p) => `${p[0][0].toFixed(0)},${gH(p[0][0], p[0][1]).toFixed(0)},${p[0][1].toFixed(0)} (${p.length} steps)`).join(' · '));
  fm.ea = fm.eb = 0;
  put(type([fm.build()], K.SOLID, 1e9, 1e9, 1e9, 0, NO_NEAR), 0, 0, 0);

  // hovering craft (moved by the shader, see sh_scene.js)
  for (let i = 0; i < 13; i++) { const t = rr(0, TAU), r = [232, 232, 398, 398, 105, 300, 232, 398, 232, 398, 105, 232, 300][i]; put(tCraft, r * cos(t), rr(9, 26), r * sin(t), 1, qYaw(-t - PI / 2), rgb(1, 1, 1, i / 13)); }
  if (AUTO) console.log(`villas ${nVilla} · trees ${nTree} (${nCut} left out for room)`);
}

// the world: which meshes exist and where every instance stands
const K = { SOLID: 0, LEAF: 1, CRYSTAL: 2, GLASS: 3, WATER: 4, CASCADE: 5 };
// flags: not in the camera cascade / mirror / any shadow map / baked shadows (moving things); never culled; drawn
// last (ground); thin crystal, drawn after the solid crystals so they show through
const NO_NEAR = 1, NO_MIRROR = 2, NO_SHADOW = 4, NO_BAKE = 8, ALWAYS = 16, DRAW_LAST = 32, THIN = 64;
const Q0 = [0, 0, 0, 1];
const rgb = (r, g, b, a = 1) => (round(clamp(a, 0, 1) * 255) << 24 | round(clamp(b, 0, 1) * 255) << 16 | round(clamp(g, 0, 1) * 255) << 8 | round(clamp(r, 0, 1) * 255)) >>> 0;

function buildWorld() {
  const meshes = [], types = [];
  let IB = new ArrayBuffer(48 << 14), IF = new Float32Array(IB), IU = new Uint32Array(IB), nI = 0;
  // up to four LODs switched at d01, d12, d23, gone beyond dmax; thin > 0: distance where instances start thinning out
  const type = (lods, kind, d01 = 1e9, d12 = 1e9, dmax = 1e9, thin = 0, flags = 0, d23 = 1e9) => { types.push({ lods: lods.map((m) => meshes.push(m) - 1), kind, d: [d01, d12, dmax, thin], d23, flags, n: 0 }); return types.length - 1; };
  const put = (ty, x, y, z, s = 1, q = Q0, tint = 0xffffffff, sy = 1) => {
    if ((nI + 1) * 48 > IB.byteLength) { const n = new ArrayBuffer(IB.byteLength * 2); new Uint8Array(n).set(new Uint8Array(IB)); IB = n; IF = new Float32Array(n); IU = new Uint32Array(n); }
    const o = nI++ * 12; IF[o] = x; IF[o + 1] = y; IF[o + 2] = z; IF[o + 3] = s; IF[o + 4] = q[0]; IF[o + 5] = q[1]; IF[o + 6] = q[2]; IF[o + 7] = q[3];
    IU[o + 8] = tint; IU[o + 9] = ty; IF[o + 10] = types[ty].flags & ALWAYS ? 1e6 : meshes[types[ty].lods[0]].rad * s * max(1, sy); IF[o + 11] = sy; types[ty].n++;
  };
  // ground masks, 1 m/texel over +-1024 m. City: r paved, g planting bed, b worn path. Farmed shelf: r track, g wide-row
  // crop, b parcel verge, a tilled field; LANDMAP there: crop colour (sqrt) and in alpha the earth between rows.
  // CROP per parcel kind: colour, earth between rows, wide rows.
  const MAP = new Uint8Array(2048 * 2048 * 4), LANDMAP = new Uint8Array(2048 * 2048 * 4);
  const CROP = [null, [0.4, 0.31, 0.12, 0.3, 0], [0.26, 0.2, 0.4, 0.85, 1], [0.1, 0.19, 0.055, 0.9, 1], null, [0.2, 0.145, 0.095, 0.5, 0], [0.085, 0.2, 0.06, 0.22, 0]];
  const paint = (x, z, rad, ch, val, soft = 1.5) => {
    const x0 = max(0, floor(x + 1024 - rad - soft)), x1 = min(2047, ceil(x + 1024 + rad + soft)), z0 = max(0, floor(z + 1024 - rad - soft)), z1 = min(2047, ceil(z + 1024 + rad + soft));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const d = hypot(i + 0.5 - 1024 - x, j + 0.5 - 1024 - z), k = clamp((rad + soft - d) / soft, 0, 1), o = (j * 2048 + i) * 4 + ch; MAP[o] = MAP[o] + (val - MAP[o]) * k; }
  };
  for (let j = 0; j < 2048; j++) for (let i = 0; i < 2048; i++) {
    const x = i + 0.5 - 1024, z = j + 0.5 - 1024, r = hypot(x, z), o = (j * 2048 + i) * 4;
    if (r < 420) { const zn = zoneOf(x, z), lat = spokeLat(x, z); MAP[o] = zn === 2 || lat < 8.5 ? 255 : 0; }
    else {
      LANDMAP[o] = 140; LANDMAP[o + 1] = 162; LANDMAP[o + 2] = 115; // grass, for a crop's edge to blend into
      // no fields at the canal, coast, river or under the woods
      const t = atan2(z, x), zone = r < 1250 ? sstep(20, 50, r - RB.out(t)) * sstep(25, 60, coastT(t) - r) * sstep(RIV_SHELF + 2, RIV_SHELF + 10, riverDist(x, z)) * (1 - sstep(0.57, 0.62, woodAt(x, z))) : 0;
      if (zone > 0) {
        const pa = parcelAt(x, z), use = parcelUse(pa.b, pa.s), C = CROP[use.kind], tone = 0.8 + 0.4 * use.id;
        if (use.farm) MAP[o + 2] = 255 * zone * (1 - sstep(1, 3.2, pa.edge));
        if (C) { MAP[o + 3] = 255 * zone * sstep(1.4, 3.4, pa.edge); MAP[o + 1] = 255 * C[4]; for (let k = 0; k < 3; k++) LANDMAP[o + k] = 255 * sqrt(min(1, C[k] * tone)); LANDMAP[o + 3] = 255 * C[3]; }
      }
    }
  }

  // ground, podium, terrain
  put(type([meshCityGround()], K.SOLID, 1e9, 1e9, 1e9, 0, DRAW_LAST), 0, 0, 0);
  put(type([meshPodium()], K.SOLID), 0, 0, 0);
  const tStair = type([meshPodiumStair(0), meshPodiumStair(1)], K.SOLID, 125, 1e9, 1e9);
  for (const a of SPOKES) put(tStair, STAIR_C[0] * cos(a), STAIR_C[1], STAIR_C[0] * sin(a), 1, qYaw(-a));
  const land = meshTerrain();
  // Medium/Low: three LODs per chunk, distances in LODK units. LOD distance is measured from the sphere's edge less half
  // its radius, so chunks count as twice their size: the one under the camera must be finest (collision follows it).
  for (const ch of land.chunks) { put(type(ch.lods, K.SOLID, QL(1e9, 650, 500), QL(1e9, 1950, 1500), 1e9, 0, NO_NEAR | DRAW_LAST), ch.c[0], ch.c[1], ch.c[2]); if (LV) IF[(nI - 1) * 12 + 10] *= 2; }

  // bridges and their balustrades
  const tPost = type([meshBalPost(0), meshBalPost(1)], K.SOLID, 130, 1e9, 700), tPanel = type([meshBalPanel(0), meshBalPanel(1)], K.CRYSTAL, 130, 1e9, 420, 0, NO_NEAR | THIN);
  // balustrade from a to b, posts at both ends
  const balRun = (a, b) => {
    const L = hypot(b[0] - a[0], b[2] - a[2]), n = max(1, round(L / BAL)), k = L / n / BAL, q = qYaw(-atan2(b[2] - a[2], b[0] - a[0]));
    for (let i = 0; i < n; i++) { const t = i / n, x = mix(a[0], b[0], t), y = mix(a[1], b[1], t), z = mix(a[2], b[2], t); put(tPost, x, y, z, k, q, 0xffffffff, 1 / k); put(tPanel, x, y, z, k, q, 0xffffffff, 1 / k); }
  };
  const balArc = (r, y, a0, a1) => { const n = max(1, round(abs(a1 - a0) * r / BAL)); for (let i = 0; i < n; i++) { const t0 = mix(a0, a1, i / n), t1 = mix(a0, a1, (i + 1) / n); balRun([r * cos(t0), y, r * sin(t0)], [r * cos(t1), y, r * sin(t1)]); } };
  const brm = new MB(1 << 15);
  for (let k = 0; k < 6; k++) {
    const t = SPOKES[k], c = cos(t), s = sin(t);
    const span = (r0, r1, ya, yb, hump, arches, floor) => {
      const b = bridge(brm, r0 * c, r0 * s, r1 * c, r1 * s, SPOKE_W, ya, yb, hump, arches, floor), S = max(2, round(b.L / 7.8));
      for (const sd of [-1, 1]) for (let i = 0; i < S; i++) {
        const u0 = b.L * i / S, u1 = b.L * (i + 1) / S, v = sd * (SPOKE_W - 0.19), P = (u) => [r0 * c + b.ux * u + b.vx * v, b.top(u) + 0.34, r0 * s + b.uz * u + b.vz * v];
        balRun(P(u0), P(u1));
      }
    };
    // decks 1 cm above the quays' copings, against z-fighting
    span(RB.moat(t) + 0.4, STAIR.r0, 10.31, STAIR.y0, 0.5, 3, FLOOR_Y.moat);
    span(RB.civ(t) - 0.4, RB.mid(t) + 0.4, 10.31, 10.31, 1.15, 3, FLOOR_Y.mid);
    span(RB.chi(t) - 0.4, RB.cho(t) + 0.4, 10.31, 10.31, k ? 0.5 : 1.0, k ? 1 : 3, FLOOR_Y.ch);
    span(RB.gar(t) - 0.4, RB.out(t) + 0.4, 10.31, 10.31, 1.15, 3, FLOOR_Y.out);
  }
  put(type([brm.build()], K.SOLID), 0, 0, 0);
  // podium balustrades: plaza edge and the two ledges, between the stairways
  for (let k = 0; k < 6; k++) for (const [R, y] of [[57.2, 40.46], [69.3, 30.46], [83.8, 20.46]]) { const c = asin((STAIR.hw + 1) / R); balArc(R, y, SPOKES[k] + c, SPOKES[k] + PI / 3 - c); }

  // crystal, lotus, pylons, towers
  const tCrystal = type([meshCrystal([[8.5, 0], [7.25, 84], [3.5, 95.5], [0, 101]])], K.CRYSTAL);
  put(tCrystal, 0, 44.4, 0);
  const tPetal = type([meshPetal()], K.CRYSTAL, 1e9, 1e9, 1e9, 0, THIN), tRim = type([meshPetalRim()], K.SOLID);
  for (let i = 0; i < 16; i++) {
    const inner = i % 2 === 0, a = i / 16 * TAU + 0.11, tilt = (inner ? 25 : 47) * DEG, len = inner ? 33 : 28, br = inner ? 10.4 : 13.2;
    const y = [sin(tilt) * cos(a), cos(tilt), sin(tilt) * sin(a)], x = [-sin(a), 0, cos(a)], z = vcross(x, y), q = qBasis(x, y, z);
    put(tPetal, br * cos(a), 44.5, br * sin(a), len, q); put(tRim, br * cos(a), 44.5, br * sin(a), len, q);
  }
  const tPylon = type([meshCrystal([[0.25, 0], [1.2, 2.4], [1.32, 7], [0.95, 10.4], [0, 12.6]], true)], K.CRYSTAL), tPyBase = type([meshPylonBase()], K.SOLID);
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, x = 50.4 * cos(a), z = 50.4 * sin(a); put(tPyBase, x, 40, z, 1, qYaw(-a)); put(tPylon, x, 41.7, z, 1, qYaw(-a)); }
  const tw = [72, 80, 88].map((h) => { TOWER.h = h; return [type([meshCrystal([[TOWER.r0, 0], [TOWER.r1, h - TOWER.tip], [TOWER.r1 * 0.78, h - TOWER.tip * 0.72], [0, h]])], K.CRYSTAL), type([meshTowerTrim()], K.SOLID)]; });
  for (let k = 0; k < 6; k++) { const a = TOWERS[k], v = tw[[72, 80, 88].indexOf(TOWER_HS[k])], x = TOWER_R * cos(a), z = TOWER_R * sin(a); put(v[0], x, 12.6, z, 1, qYaw(k * 0.4)); put(v[1], x, 0, z, 1, qYaw(k * 1.3)); }

  // water
  const wm = new MB(1 << 14);
  waterRing(wm, RB.civ, RB.mid, WATER, 0); waterRing(wm, RB.chi, RB.cho, WATER, 0); waterRing(wm, RB.gar, RB.out, WATER, 0);
  waterRing(wm, 85, RB.moat, WATER, 1); waterRing(wm, POOL[0], POOL[1], 39.95, 1, 96); waterRing(wm, 58, 60.4, 29.9, 1, 192); waterRing(wm, 70.5, 72.9, 19.9, 1, 192);
  waterRing(wm, 15.5, 20.1, 42.0, 1, 64); waterRing(wm, 57, 57.8, 39.84, 1, 192); waterRing(wm, 69.5, 70.3, 29.84, 1, 192); waterRing(wm, 84, 84.8, 19.84, 1, 192);
  put(type([wm.build()], K.WATER), 0, 0, 0);
  put(type([meshSea()], K.WATER), 0, 0, 0);
  put(type([meshCascades()], K.CASCADE), 0, 0, 0);

  const hard = { domes: [], halls: [], villas: [], shapes: [] };
  populate({ type, put, paint, MAP, balRun, gH: land.heightAt, hard });
  return { meshes, types, inst: IB.slice(0, nI * 48), nI, MAP, LANDMAP, ground: land.drawnAt, hard };
}


  // ---- WebGPU renderer & KPanel host loop ----
  const hasTS = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({
    requiredFeatures: hasTS ? ['timestamp-query', 'indirect-first-instance'] : ['indirect-first-instance'],
  });

  let dead = false;
  let paused = false;
  let rafId = 0;

  device.lost.then((l) => {
    if (l.reason === 'destroyed') return;
    dead = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    onError('device_lost');
  });

  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    onError('webgpu_unavailable');
    return;
  }
  const FMT = navigator.gpu.getPreferredCanvasFormat();
  const Q = device.queue;
  const HDR = 'rgba16float';
  const DEPTH = 'depth32float';
  const TU = GPUTextureUsage;
  const BU = GPUBufferUsage;
  const SS = GPUShaderStage;
  const VF = SS.VERTEX | SS.FRAGMENT;
  const RT = TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING;

  const mod = (code) => device.createShaderModule({ code });
  const buf = (data, usage) => {
    const b = device.createBuffer({ size: max(16, (data.byteLength + 3) & ~3), usage: usage | BU.COPY_DST });
    Q.writeBuffer(b, 0, data.buffer || data, data.byteOffset || 0, data.byteLength);
    return b;
  };
  const tex = (w, h, format, usage, o = {}) =>
    device.createTexture({ size: [w, h, o.layers || 1], format, usage, mipLevelCount: o.mips || 1 });
  const layoutBG = (spec, visibility = VF) =>
    device.createBindGroupLayout({
      entries: [...spec].map((t, binding) => ({
        binding,
        visibility,
        ...(t === 'u' ? { buffer: {} }
          : t === 'r' ? { buffer: { type: 'read-only-storage' } }
          : t === 'w' ? { buffer: { type: 'storage' } }
          : t === 's' ? { sampler: {} }
          : t === 'c' ? { sampler: { type: 'comparison' } }
          : t === 'd' ? { texture: { sampleType: 'depth' } }
          : t === 'k' ? { texture: { viewDimension: 'cube' } }
          : { texture: {} }),
      })),
    });
  const group = (lay, res) =>
    device.createBindGroup({
      layout: lay,
      entries: res.map((r, binding) => ({
        binding,
        resource: r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r,
      })),
    });
  const plOf = (...l) => device.createPipelineLayout({ bindGroupLayouts: l });
  const colorAtt = (view, clear) => ({ view, loadOp: clear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] });
  const fsPipe = (m, lay, format, entry = 'fs', blend) =>
    device.createRenderPipeline({
      layout: plOf(lay),
      vertex: { module: m, entryPoint: 'vs' },
      fragment: { module: m, entryPoint: entry, targets: [{ format, blend }] },
    });

  const sRep = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: QL(8, 4, 1) });
  const sLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: QL(4, 2, 1) });
  const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
  const lBlit = layoutBG('ts', SS.FRAGMENT);
  const mBlit = mod(W_BLIT);
  const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
  const blitPipe = (entry, format, blend) => fsPipe(mBlit, lBlit, format, entry, blend);
  const pMip = { rgba8unorm: blitPipe('fsMip', 'rgba8unorm'), [HDR]: blitPipe('fsMip', HDR), r16float: blitPipe('fsMip', 'r16float') };
  const pDown0 = blitPipe('fsDown0', HDR);
  const pDown = blitPipe('fsDown', HDR);
  const pUp = blitPipe('fsUp', HDR, ADD);
  const blitBG = (view) => group(lBlit, [view, sLin]);
  const mipView = (t, m) => t.createView({ baseMipLevel: m, mipLevelCount: 1 });
  const genMips = (e, t) => {
    for (let i = 1; i < t.mipLevelCount; i++) {
      const r = e.beginRenderPass({ colorAttachments: [colorAtt(mipView(t, i), true)] });
      r.setPipeline(pMip[t.format]);
      r.setBindGroup(0, blitBG(mipView(t, i - 1)));
      r.draw(3);
      r.end();
    }
  };
  const ck = async () => { await Q.onSubmittedWorkDone(); };

  onProgress(0.06);
  await yieldTick();
  const mipsOf = (n) => 32 - Math.clz32(n);
  const tNoiseA = tex(NOISEPX, NOISEPX, 'rgba8unorm', RT, { mips: mipsOf(NOISEPX) });
  const tNoiseN = tex(NOISEPX, NOISEPX, 'rgba8unorm', RT, { mips: mipsOf(NOISEPX) });
  const tLeaf = tex(LEAFPX * 4, LEAFPX * 3, 'rgba8unorm', RT, { mips: mipsOf(LEAFPX) - 1 });
  {
    const m = mod(W_NOISE);
    for (const [t, entry] of [[tNoiseA, 'fsA'], [tNoiseN, 'fsN'], [tLeaf, 'fsLeaf']]) {
      const p = device.createRenderPipeline({ layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: entry, targets: [{ format: 'rgba8unorm' }] } });
      const e = device.createCommandEncoder();
      const r = e.beginRenderPass({ colorAttachments: [colorAtt(mipView(t, 0), true)] });
      r.setPipeline(p); r.draw(3); r.end();
      genMips(e, t);
      Q.submit([e.finish()]);
      await ck();
    }
  }

  const tWater = tex(WAVEPX, WAVEPX, HDR, RT, { mips: 6 });
  const WT = new Float32Array(4);
  const uboW = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST });
  const lWaves = layoutBG('u', SS.FRAGMENT);
  const pWaves = fsPipe(mod(W_WAVES), lWaves, HDR);
  const bgWaves = group(lWaves, [uboW]);
  const waterBG = [0, 1, 2, 3, 4].map((m) => blitBG(mipView(tWater, m)));

  const NU = 216, V_MAIN = 0, V_MIR = 1, V_SH = 2;
  const UB = [0, 1, 2].map(() => new Float32Array(NU));
  const ubo = UB.map(() => device.createBuffer({ size: NU * 4, usage: BU.UNIFORM | BU.COPY_DST }));
  const O_SM = 48, O_CAM = 112, O_RES = 116, O_JIT = 120, O_SUN = 124, O_SUNC = 128, O_RIGHT = 132, O_UP = 136, O_FWD = 140, O_PL = 144, O_PULSE = 168, O_MISC = 172, O_LODC = 176, O_LODB = 180;
  const TANH = tan(30 * DEG), NEAR = 0.3, EXPO = 0.8;
  const AT = atmo();
  const SUNC = AT.Ts.map((t) => t * E0 * 1.35);
  for (const U of UB) { U.set(SUN, O_SUN); U.set(SUNC, O_SUNC); U[O_SUNC + 3] = EXPO; U[O_MISC + 2] = 1; U[O_LODC + 3] = 1; }

  function plane(U, k, nx, ny, nz, px, py, pz, w) {
    const o = O_PL + k * 4;
    U[o] = nx; U[o + 1] = ny; U[o + 2] = nz; U[o + 3] = w - (nx * px + ny * py + nz * pz);
  }
  function setCam(U, cx, cy, cz, yaw, pitch, W, H, jx, jy) {
    const cp = cos(pitch), fy = sin(pitch), rx = cos(yaw), rz = sin(yaw), fx = cp * rz, fz = -cp * rx;
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy, asp = W / H, tx = TANH * asp, sx = 1 / tx, sy = 1 / TANH;
    const tw = -(fx * cx + fy * cy + fz * cz), ox = -(rx * cx + rz * cz) * sx, oy = -(ux * cx + uy * cy + uz * cz) * sy;
    U[0] = rx * sx + jx * fx; U[4] = jx * fy; U[8] = rz * sx + jx * fz; U[12] = ox + jx * tw;
    U[1] = ux * sy + jy * fx; U[5] = uy * sy + jy * fy; U[9] = uz * sy + jy * fz; U[13] = oy + jy * tw;
    U[2] = 0; U[6] = 0; U[10] = 0; U[14] = NEAR;
    U[3] = fx; U[7] = fy; U[11] = fz; U[15] = tw;
    U[O_CAM] = cx; U[O_CAM + 1] = cy; U[O_CAM + 2] = cz;
    U[O_RES] = W; U[O_RES + 1] = H; U[O_RES + 2] = 1 / W; U[O_RES + 3] = 1 / H; U[O_JIT] = jx; U[O_JIT + 1] = jy;
    U[O_RIGHT] = rx; U[O_RIGHT + 1] = 0; U[O_RIGHT + 2] = rz; U[O_RIGHT + 3] = tx;
    U[O_UP] = ux; U[O_UP + 1] = uy; U[O_UP + 2] = uz; U[O_UP + 3] = TANH;
    U[O_FWD] = fx; U[O_FWD + 1] = fy; U[O_FWD + 2] = fz; U[O_FWD + 3] = NEAR;
    const lx = 1 / sqrt(tx * tx + 1), ly = 1 / sqrt(TANH * TANH + 1);
    plane(U, 0, (fx * tx + rx) * lx, fy * tx * lx, (fz * tx + rz) * lx, cx, cy, cz, 0);
    plane(U, 1, (fx * tx - rx) * lx, fy * tx * lx, (fz * tx - rz) * lx, cx, cy, cz, 0);
    plane(U, 2, (fx * TANH + ux) * ly, (fy * TANH + uy) * ly, (fz * TANH + uz) * ly, cx, cy, cz, 0);
    plane(U, 3, (fx * TANH - ux) * ly, (fy * TANH - uy) * ly, (fz * TANH - uz) * ly, cx, cy, cz, 0);
    plane(U, 4, fx, fy, fz, cx, cy, cz, 0);
    plane(U, 5, 0, 0, 0, 0, 0, 0, 1e9);
  }

  const LR = vnorm([SUN[2], 0, -SUN[0]]);
  const LU = vcross(SUN, LR);
  function shadowMat(at, cx, cy, cz, R, d0, d1, size, cull) {
    const tx = (2 * R) / size;
    const px = round((LR[0] * cx + LR[1] * cy + LR[2] * cz) / tx) * tx;
    const py = round((LU[0] * cx + LU[1] * cy + LU[2] * cz) / tx) * tx;
    const pz = SUN[0] * cx + SUN[1] * cy + SUN[2] * cz;
    const D = d1 - d0;
    const m = UB[V_SH];
    for (let i = 0; i < 3; i++) { m[at + i * 4] = LR[i] / R; m[at + i * 4 + 1] = LU[i] / R; m[at + i * 4 + 2] = -SUN[i] / D; m[at + i * 4 + 3] = 0; }
    m[at + 12] = -px / R; m[at + 13] = -py / R; m[at + 14] = (d1 + pz) / D; m[at + 15] = 1;
    for (let i = 0; i < 16; i++) { UB[V_MAIN][at + i] = m[at + i]; UB[V_MIR][at + i] = m[at + i]; }
    if (cull) {
      for (let i = 0; i < 16; i++) m[i] = m[at + i];
      plane(m, 0, LR[0], LR[1], LR[2], 0, 0, 0, R - px); plane(m, 1, -LR[0], -LR[1], -LR[2], 0, 0, 0, R + px);
      plane(m, 2, LU[0], LU[1], LU[2], 0, 0, 0, R - py); plane(m, 3, -LU[0], -LU[1], -LU[2], 0, 0, 0, R + py);
      plane(m, 4, 0, 0, 0, 0, 0, 0, 1e9); plane(m, 5, 0, 0, 0, 0, 0, 0, 1e9);
    }
  }

  onProgress(0.14);
  await yieldTick();
  const tSky = tex(256, 128, HDR, RT);
  const tEnvRaw = tex(256, 256, HDR, RT, { layers: 6, mips: 9 });
  const tEnv = tex(256, 256, HDR, RT, { layers: 6, mips: 6 });
  const tIrr = tex(16, 16, HDR, RT, { layers: 6 });
  const cubeView = (t, o = {}) => t.createView({ dimension: 'cube', ...o });
  {
    const ms = mod(W_SKYLUT(AT));
    let e = device.createCommandEncoder();
    const flush = async () => { Q.submit([e.finish()]); await ck(); e = device.createCommandEncoder(); };
    let r = e.beginRenderPass({ colorAttachments: [colorAtt(tSky.createView(), true)] });
    r.setPipeline(device.createRenderPipeline({ layout: 'auto', vertex: { module: ms, entryPoint: 'vs' }, fragment: { module: ms, entryPoint: 'fs', targets: [{ format: HDR }] } }));
    r.draw(3); r.end();
    Q.writeBuffer(ubo[V_MAIN], 0, UB[V_MAIN]);
    await flush();
    const lEnv = layoutBG('ussttk', VF);
    const me = mod(W_ENV);
    const pEnv = device.createRenderPipeline({ layout: plOf(lEnv), vertex: { module: me, entryPoint: 'vs' }, fragment: { module: me, entryPoint: 'fs', targets: [{ format: HDR }] } });
    const face = (t, f, m) => t.createView({ dimension: '2d', baseArrayLayer: f, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
    const pass = (dst, f, m, mode, src) => {
      r = e.beginRenderPass({ colorAttachments: [colorAtt(face(dst, f, m), true)] });
      r.setPipeline(pEnv);
      r.setBindGroup(0, group(lEnv, [ubo[V_MAIN], sRep, sLin, tSky, tNoiseA, src]));
      r.draw(3, 1, 0, f + 6 * mode);
      r.end();
    };
    for (let f = 0; f < 6; f++) pass(tEnvRaw, f, 0, 0, cubeView(tIrr));
    for (let m = 1; m < 9; m++) for (let f = 0; f < 6; f++) pass(tEnvRaw, f, m, 1, cubeView(tEnvRaw, { baseMipLevel: m - 1, mipLevelCount: 1 }));
    await flush();
    for (let m = 0; m < 6; m++) { for (let f = 0; f < 6; f++) pass(tEnv, f, m, 2 + m, cubeView(tEnvRaw)); await flush(); }
    for (let f = 0; f < 6; f++) pass(tIrr, f, 0, 9, cubeView(tEnvRaw));
    Q.submit([e.finish()]);
    await ck();
  }

  onProgress(0.28);
  await yieldTick();
  const Wd = buildWorld();
  onProgress(0.68);
  await yieldTick();
  let nV = 0, nIx = 0;
  for (const m of Wd.meshes) { m.v0 = nV; m.i0 = nIx; m.ni = m.ib.length; nV += m.nv; nIx += m.ni; }
  const vbMesh = device.createBuffer({ size: max(16, nV * 20), usage: BU.VERTEX | BU.COPY_DST });
  const ibMesh = device.createBuffer({ size: max(16, nIx * 4), usage: BU.INDEX | BU.COPY_DST });
  for (const m of Wd.meshes) {
    if (m.nv) Q.writeBuffer(vbMesh, m.v0 * 20, m.vb);
    if (m.ni) Q.writeBuffer(ibMesh, m.i0 * 4, m.ib);
    m.vb = m.ib = null;
  }
  const bInst = buf(new Uint8Array(Wd.inst), BU.STORAGE);
  await ck();

  const slots = [], NONE = 0xffffffff;
  const tyData = new ArrayBuffer(Wd.types.length * 48);
  const tyU = new Uint32Array(tyData);
  const tyF = new Float32Array(tyData);
  let nVis = 0;
  Wd.types.forEach((t, i) => {
    for (let l = 0; l < 4; l++) {
      if (l < t.lods.length) { tyU[i * 12 + l] = slots.length; slots.push({ mesh: Wd.meshes[t.lods[l]], kind: t.kind, flags: t.flags, first: nVis, n: t.n, lod: l }); nVis += t.n; }
      else tyU[i * 12 + l] = NONE;
    }
    tyF.set(t.d, i * 12 + 4); tyF[i * 12 + 8] = t.d23;
  });
  const argData = new Uint32Array(slots.length * 5);
  slots.forEach((s, i) => argData.set([s.mesh.ni, 0, s.mesh.i0, s.mesh.v0, s.first], i * 5));
  const bTypes = buf(new Uint8Array(tyData), BU.STORAGE);
  const bArgs = [0, 1, 2].map(() => buf(argData, BU.STORAGE | BU.INDIRECT | BU.COPY_SRC));
  const bVis = [0, 1, 2].map(() => device.createBuffer({ size: max(16, nVis * 4), usage: BU.STORAGE }));
  const lCull = layoutBG('urrww', SS.COMPUTE);
  const mCull = mod(W_CULL);
  const pReset = device.createComputePipeline({ layout: plOf(lCull), compute: { module: mCull, entryPoint: 'reset' } });
  const pCull = device.createComputePipeline({ layout: plOf(lCull), compute: { module: mCull, entryPoint: 'cull' } });
  const bgCull = [0, 1, 2].map((v) => group(lCull, [ubo[v], bInst, bTypes, bArgs[v], bVis[v]]));
  const NG_R = ceil(slots.length / 64), NG_C = ceil(Wd.nI / 64);
  const listOf = (kind, skip = 0, need = 0) => new Uint32Array(slots.map((s, i) => (s.kind === kind && !(s.flags & skip) && (s.flags & need) === need ? i : -1)).filter((i) => i >= 0));
  const LS = [K.SOLID, K.LEAF, K.CRYSTAL, K.GLASS, K.WATER, K.CASCADE].map((k) => ({
    all: listOf(k, DRAW_LAST), mir: listOf(k, NO_MIRROR | DRAW_LAST), gnd: listOf(k, 0, DRAW_LAST),
    gndMir: listOf(k, NO_MIRROR, DRAW_LAST), near: listOf(k, NO_NEAR | NO_SHADOW), cast: listOf(k, NO_SHADOW | NO_BAKE),
  }));
  const lsSolidX = listOf(K.CRYSTAL, THIN);
  const lsThinX = listOf(K.CRYSTAL, 0, THIN);
  const tMap = tex(MAPPX, MAPPX, 'rgba8unorm', RT | TU.COPY_DST, { mips: 5 });
  const tLand = tex(MAPPX, MAPPX, 'rgba8unorm', RT | TU.COPY_DST, { mips: 5 });
  const mapOf = (a) => {
    if (MAPPX === 2048) return a;
    const o = new Uint8Array(MAPPX * MAPPX * 4);
    for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) for (let c = 0; c < 4; c++) {
      const s = (j * 4096 + i * 2) * 4 + c;
      o[(j * 1024 + i) * 4 + c] = (a[s] + a[s + 4] + a[s + 8192] + a[s + 8196] + 2) >> 2;
    }
    return o;
  };
  Q.writeTexture({ texture: tMap }, mapOf(Wd.MAP), { bytesPerRow: MAPPX * 4 }, [MAPPX, MAPPX]);
  Q.writeTexture({ texture: tLand }, mapOf(Wd.LANDMAP), { bytesPerRow: MAPPX * 4 }, [MAPPX, MAPPX]);
  Wd.MAP = Wd.LANDMAP = null;
  { const e = device.createCommandEncoder(); genMips(e, tMap); genMips(e, tLand); Q.submit([e.finish()]); }
  await ck();

  const lScene = layoutBG('ussrrttttt');
  const lFx = layoutBG('tdttkddddtc', SS.FRAGMENT);
  const plScene = plOf(lScene);
  const plFx = plOf(lScene, lFx);
  const bgScene = [0, 1, 2].map((v) => group(lScene, [ubo[v], sRep, sLin, bInst, bVis[v], tNoiseA, tNoiseN, tLeaf, tMap, tLand]));
  const A = (shaderLocation, offset, format) => ({ shaderLocation, offset, format });
  const vbLay = [{ arrayStride: 20, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4'), A(2, 16, 'unorm8x4')] }];
  const mG = mod(LV > 1 ? W_GBUF_LOW : W_GBUF);
  const mSh = mod(W_SHADOW);
  const mFx = mod(W_FX + W_FX2);
  const gPipe = (cull, refl, eq, pre) => device.createRenderPipeline({
    layout: plScene, vertex: { module: mG, entryPoint: 'vs', buffers: vbLay },
    fragment: { module: mG, entryPoint: pre ? 'fsDepth' : 'fs', targets: ['rgba8unorm', HDR, 'rgba8unorm'].map((format) => ({ format, writeMask: pre ? 0 : 15 })), constants: { REFL: refl } },
    primitive: { cullMode: cull }, depthStencil: { format: DEPTH, depthWriteEnabled: !eq, depthCompare: eq ? 'equal' : 'greater' },
  });
  const TWO = LV < 2;
  const leafPipes = (refl) => [gPipe('back', refl), TWO ? gPipe('none', refl, true) : gPipe('none', refl), TWO && gPipe('none', refl, false, true)];
  const pG = LV < 2 ? leafPipes(0) : [gPipe('back', 0)];
  const pGm = MIRROR && leafPipes(1);
  const drawList = (r, v, list) => { for (let i = 0; i < list.length; i++) r.drawIndexedIndirect(bArgs[v], list[i] * 20); };
  const drawLeaves = (r, v, P, list) => { if (TWO) { r.setPipeline(P[2]); drawList(r, v, list); } r.setPipeline(P[1]); drawList(r, v, list); };
  const lowLeaf = (entry, write, compare, mask) => device.createRenderPipeline({
    layout: plScene, vertex: { module: mG, entryPoint: 'vs', buffers: vbLay },
    fragment: { module: mG, entryPoint: entry, targets: ['rgba8unorm', HDR, 'rgba8unorm'].map((format) => ({ format, writeMask: mask })) },
    primitive: { cullMode: 'none' }, depthStencil: { format: DEPTH, depthWriteEnabled: write, depthCompare: compare },
  });
  const pPre = LV > 1 && lowLeaf('fsPre', true, 'greater', 0);
  const pLeafLow = LV > 1 && lowLeaf('fsLeafLow', false, 'equal', 15);
  const shPipe = (format, entry, cull) => device.createRenderPipeline({
    layout: plScene, vertex: { module: mSh, entryPoint: 'vs', buffers: vbLay },
    fragment: entry ? { module: mSh, entryPoint: entry, targets: [] } : undefined,
    primitive: { cullMode: cull },
    depthStencil: { format, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2.2 },
  });
  const shPipes = (f) => [shPipe(f, null, 'back'), shPipe(f, 'fsLeaf', 'none'), shPipe(f, 'fsCrystal', 'none'), shPipe(f, 'fsGlass', 'none')];
  const PREMUL = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
  const fxPipe = (entry, cull, write, blend) => device.createRenderPipeline({
    layout: plFx, vertex: { module: mFx, entryPoint: 'vs', buffers: vbLay },
    fragment: { module: mFx, entryPoint: entry, targets: [{ format: HDR, blend }] },
    primitive: { cullMode: cull }, depthStencil: { format: DEPTH, depthWriteEnabled: write, depthCompare: 'greater' },
  });
  const pCrystal = fxPipe('fsCrystal', 'back', true);
  const pWater = fxPipe('fsWater', 'none', true);
  const pGlassB = fxPipe('fsGlass', 'front', false, PREMUL);
  const pGlassF = fxPipe('fsGlass', 'back', false, PREMUL);
  const pCascade = fxPipe('fsCascade', 'none', false, PREMUL);

  onProgress(0.82);
  await yieldTick();
  const D16 = 'depth16unorm', DFAR = SH32 ? DEPTH : D16;
  const tSh = [tex(SHN[0] || 1, SHN[0] || 1, DEPTH, RT), tex(SHN[1], SHN[1], D16, RT), tex(SHN[2], SHN[2], DFAR, RT), tex(SHN[3], SHN[3], DFAR, RT)];
  const pSh32 = CASC ? shPipes(DEPTH) : null, pSh16 = shPipes(D16), pShFar = SH32 ? pSh32 : pSh16;
  const tTop = tex(TOPPX, TOPPX, 'r16float', RT, { mips: 8 });
  const depthPass = (t, clear = true) => ({ colorAttachments: [], depthStencilAttachment: { view: t.createView(), depthClearValue: 1, depthLoadOp: clear ? 'clear' : 'load', depthStoreOp: 'store' } });
  const cullView = (c, v) => { c.setBindGroup(0, bgCull[v]); c.setPipeline(pReset); c.dispatchWorkgroups(NG_R); c.setPipeline(pCull); c.dispatchWorkgroups(NG_C); };
  const BAKEN = QL(1, mob ? 4 : 1, 4);
  const castInto = async (t, pipes, stat, R = 0, Aaxis = LR, Baxis = LU) => {
    const n = R ? BAKEN : 1, U = UB[V_SH], sz = t.width / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (n > 1) {
        const a0 = R * ((2 * i) / n - 1), a1 = a0 + (2 * R) / n, b0 = R * ((2 * j) / n - 1), b1 = b0 + (2 * R) / n;
        plane(U, 0, Aaxis[0], Aaxis[1], Aaxis[2], 0, 0, 0, -a0); plane(U, 1, -Aaxis[0], -Aaxis[1], -Aaxis[2], 0, 0, 0, a1);
        plane(U, 2, Baxis[0], Baxis[1], Baxis[2], 0, 0, 0, -b0); plane(U, 3, -Baxis[0], -Baxis[1], -Baxis[2], 0, 0, 0, b1);
      }
      Q.writeBuffer(ubo[V_SH], 0, U);
      const e = device.createCommandEncoder(), c = e.beginComputePass(); cullView(c, V_SH); c.end();
      const r = e.beginRenderPass(depthPass(t, i + j === 0));
      r.setBindGroup(0, bgScene[V_SH]); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      if (n > 1) r.setScissorRect(sz * i, sz * (n - 1 - j), sz, sz);
      r.setPipeline(pipes[0]); drawList(r, V_SH, LS[K.SOLID].cast);
      r.setPipeline(pipes[1]); drawList(r, V_SH, LS[K.LEAF].cast);
      if (stat) { r.setPipeline(pipes[2]); drawList(r, V_SH, LS[K.CRYSTAL].cast); r.setPipeline(pipes[3]); drawList(r, V_SH, LS[K.GLASS].cast); }
      r.end();
      Q.submit([e.finish()]);
      if (n > 1) await ck();
    }
  };
  {
    const U = UB[V_SH]; U[O_MISC + 1] = 2; U[O_MISC + 2] = 0; U[O_MISC + 3] = 0; U[O_LODC] = 0; U[O_LODC + 1] = 0; U[O_LODC + 2] = 0;
    U[O_LODB] = QL(0, mob ? 250 : 100, 250);
    shadowMat(O_SM + 16, 0, 0, 0, 480, -900, 900, SHN[1], true); await castInto(tSh[1], pSh16, true, 480); await ck();
    shadowMat(O_SM + 32, 0, 0, 0, 1400, -2600, 2600, SHN[2], true); U[O_MISC + 2] = 0.2; await castInto(tSh[2], pShFar, true, 1400); await ck();
    shadowMat(O_SM + 48, 0, 0, 0, 6800, -9000, 9000, SHN[3], true); U[O_MISC + 2] = 1; await castInto(tSh[3], pShFar, true, 6800); await ck();
    U.fill(0, 0, 16); U[0] = 1 / 512; U[9] = -1 / 512; U[6] = -1 / 260; U[14] = 200 / 260; U[15] = 1; U[O_MISC + 2] = 0;
    plane(U, 0, 1, 0, 0, 0, 0, 0, 512); plane(U, 1, -1, 0, 0, 0, 0, 0, 512); plane(U, 2, 0, 0, 1, 0, 0, 0, 512); plane(U, 3, 0, 0, -1, 0, 0, 0, 512);
    const tT = tex(TOPPX, TOPPX, CASC ? DEPTH : D16, RT); await castInto(tT, pSh32 || pSh16, true, 512, [1, 0, 0], [0, 0, -1]);
    const lT = layoutBG('d', SS.FRAGMENT);
    const mT = mod(W_FS + '@group(0) @binding(0) var t: texture_depth_2d; @fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f { return vec4f(200. - 260. * textureLoad(t, vec2i(fc.xy), 0), 0., 0., 1.); }');
    const e = device.createCommandEncoder(), r = e.beginRenderPass({ colorAttachments: [colorAtt(mipView(tTop, 0), true)] });
    r.setPipeline(fsPipe(mT, lT, 'r16float')); r.setBindGroup(0, group(lT, [tT])); r.draw(3); r.end();
    genMips(e, tTop);
    Q.submit([e.finish()]);
    tT.destroy();
    U[O_MISC + 2] = 1; U[O_MISC + 3] = 1; U[O_LODB] = 0;
  }
  const passShadow = depthPass(tSh[0]);

  const lLight = layoutBG('usscttt' + 'dttkk' + 'dddd' + 'tttt', SS.FRAGMENT);
  const lAO = layoutBG('udtt', SS.FRAGMENT);
  const lPolish = layoutBG('ustdttk', SS.FRAGMENT);
  const pPolish = POLISH && fsPipe(mod(W_POLISH), lPolish, HDR, 'fs', ADD);
  const lVol = layoutBG('ucddd', SS.FRAGMENT);
  const pVol = SHAFTS && fsPipe(mod(W_VOL), lVol, 'rg16float');
  const lTAA = layoutBG('ustt' + 'd', SS.FRAGMENT);
  const lPost = layoutBG('ustt', SS.FRAGMENT);
  const pLight = fsPipe(mod(W_LIGHT), lLight, HDR);
  const pAO = SSAO && fsPipe(mod(W_AO), lAO, 'rg16float');
  const pTAA = fsPipe(mod(W_TAA), lTAA, HDR);
  const pPost = fsPipe(mod(W_POST), lPost, FMT);
  const pFit = device.createRenderPipeline({ layout: plOf(lBlit), vertex: { module: mBlit, entryPoint: 'vsFit' }, fragment: { module: mBlit, entryPoint: 'fsFit', targets: [{ format: HDR }] } });
  const tWhite = tex(1, 1, 'rg16float', RT | TU.COPY_DST);
  const tDummyD = tex(1, 1, DEPTH, RT);
  const tDummyC = tex(1, 1, HDR, RT);
  Q.writeTexture({ texture: tWhite }, new Uint16Array([0x3c00, 0x3c00]), {}, [1, 1]);

  const passWaves = [0, 1, 2, 3, 4, 5].map((m) => ({ colorAttachments: [colorAtt(mipView(tWater, m), true)] }));
  let W = 0, H = 0, MW = 0, MH = 0, DW = 0, DH = 0, targets = [], hist = null;
  let passG, passG2, passGm, passAO, passVol, bgVol, passPolish, bgPolish, passLight, passLightM, passX1, passX1b, passXm, passWater, passX2, passTAA = [], passPost, bloomPass = [], bloomBG = [];
  let bgLight, bgLightM, bgAO, bgFx, bgFxM, bgTAA = [], bgPost = [], cpA, cpB, cpD, cpDc, cpSize;
  const NB = NBLOOM;
  const PIXTOP = QL(2560 * 1440, 1920 * 1080, 1280 * 720);
  const PIXMIN = mob ? 25e4 : 4e5;
  let pix = mob && LV > 1 ? 41e4 : PIXTOP;
  let dynN = 0, dynT = 0, dynMax = 0, dynBad = 0, dynOk = 0, dynWait = 3;

  const F = new Float64Array(16), P6 = new Float64Array(6);
  const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, TIME = 8, LAST = 10, RESET = 13, FRAME = 14;
  function lookAt(x, y, z, tx, ty, tz) {
    const dx = tx - x, dy = ty - y, dz = tz - z;
    F[CX] = x; F[CY] = y; F[CZ] = z;
    F[YAW] = atan2(dx, -dz);
    F[PIT] = atan2(dy, sqrt(dx * dx + dz * dz));
  }

  function resize() {
    const dpr = min(window.devicePixelRatio || 1, 1.5);
    DW = max(2, round((canvas.clientWidth || window.innerWidth) * dpr));
    DH = max(2, round((canvas.clientHeight || window.innerHeight) * dpr));
    const sc = min(1, sqrt(min(pix, PIXTOP) / (DW * DH)));
    const w = max(2, round(DW * sc) & ~1);
    const h = max(2, round(DH * sc) & ~1);
    if (w === W && h === H) return;
    const old = hist && hist[(F[FRAME] + 1) & 1];
    W = w; H = h; MW = W >> 1; MH = H >> 1; canvas.width = W; canvas.height = H;
    ctx.configure({ device, format: FMT, alphaMode: 'opaque' });
    for (const t of targets) if (t !== old) t.destroy();
    targets = [];
    const T = (tw, th, f, u = RT) => { const t = tex(tw, th, f, u); targets.push(t); return t; };
    const gset = (tw, th) => [T(tw, th, 'rgba8unorm'), T(tw, th, HDR), T(tw, th, 'rgba8unorm'), T(tw, th, DEPTH, RT | TU.COPY_SRC)];
    const g = gset(W, H), gm = MIRROR ? gset(MW, MH) : null;
    const tA = T(W, H, HDR, RT | TU.COPY_SRC), tB = T(W, H, HDR, TU.TEXTURE_BINDING | TU.COPY_DST), tDc = T(W, H, DEPTH, TU.TEXTURE_BINDING | TU.COPY_DST);
    const tMA = MIRROR ? T(MW, MH, HDR) : tDummyC, tAO = SSAO ? T(W >> 1, H >> 1, 'rg16float') : tWhite;
    hist = [T(W, H, HDR), T(W, H, HDR)];
    const gPass = (gg) => ({ colorAttachments: [colorAtt(gg[0].createView(), true), colorAtt(gg[1].createView(), true), colorAtt(gg[2].createView(), true)], depthStencilAttachment: { view: gg[3].createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    const cPass = (c, d) => ({ colorAttachments: [colorAtt(c.createView(), false)], depthStencilAttachment: { view: d.createView(), depthLoadOp: 'load', depthStoreOp: 'store' } });
    passG = gPass(g); if (MIRROR) passGm = gPass(gm);
    passG2 = { colorAttachments: [0, 1, 2].map((i) => colorAtt(g[i].createView(), false)), depthStencilAttachment: { view: g[3].createView(), depthLoadOp: 'load', depthStoreOp: 'store' } };
    const tVol = SHAFTS ? T(W >> 2, H >> 2, 'rg16float') : tWhite;
    if (SSAO) { passAO = { colorAttachments: [colorAtt(tAO.createView(), true)] }; bgAO = group(lAO, [ubo[V_MAIN], g[3], g[1], g[2]]); }
    if (SHAFTS) { passVol = { colorAttachments: [colorAtt(tVol.createView(), true)] }; bgVol = group(lVol, [ubo[V_MAIN], sCmp, g[3], tSh[1], tSh[2]]); }
    passLight = { colorAttachments: [colorAtt(tA.createView(), true)] }; if (MIRROR) passLightM = { colorAttachments: [colorAtt(tMA.createView(), true)] };
    if (POLISH) { passPolish = { colorAttachments: [colorAtt(tA.createView(), false)] }; bgPolish = group(lPolish, [ubo[V_MAIN], sLin, tB, tDc, g[1], g[2], cubeView(tEnv)]); }
    passX1 = cPass(tA, g[3]); passX1b = cPass(tA, g[3]); passWater = cPass(tA, g[3]); passX2 = cPass(tA, g[3]); if (MIRROR) passXm = cPass(tMA, gm[3]);
    const lightBG = (u, gg, ao, vol) => group(lLight, [u, sLin, sRep, sCmp, gg[0], gg[1], gg[2], gg[3], ao, tSky, cubeView(tEnv), cubeView(tIrr), tSh[0], tSh[1], tSh[2], tSh[3], tWater, tNoiseA, tTop, vol]);
    bgLight = lightBG(ubo[V_MAIN], g, tAO, tVol); if (MIRROR) bgLightM = lightBG(ubo[V_MIR], gm, tWhite, tWhite);
    const fxBG = (sc, d, rf) => group(lFx, [sc, d, rf, tSky, cubeView(tEnv), tSh[0], tSh[1], tSh[2], tSh[3], tWater, sCmp]);
    bgFx = fxBG(tB, tDc, tMA); if (MIRROR) bgFxM = fxBG(tDummyC, tDummyD, tDummyC);
    passTAA = [0, 1].map((i) => ({ colorAttachments: [colorAtt(hist[i].createView(), true)] }));
    bgTAA = [0, 1].map((i) => group(lTAA, [ubo[V_MAIN], sLin, tA, hist[1 - i], g[3]]));
    const bl = []; for (let i = 0; i < NB; i++) bl.push(T(max(1, W >> (i + 1)), max(1, H >> (i + 1)), HDR));
    bloomPass = []; bloomBG = [[], []];
    for (let i = 0; i < NB; i++) { bloomPass.push({ colorAttachments: [colorAtt(bl[i].createView(), true)] }); for (const k of [0, 1]) bloomBG[k].push(blitBG(i ? bl[i - 1].createView() : hist[k].createView())); }
    for (let i = NB - 1; i > 0; i--) { bloomPass.push({ colorAttachments: [colorAtt(bl[i - 1].createView(), false)] }); for (const k of [0, 1]) bloomBG[k].push(blitBG(bl[i].createView())); }
    passPost = { colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    bgPost = [0, 1].map((i) => group(lPost, [ubo[V_MAIN], sLin, hist[i], bl[0]]));
    cpA = { texture: tA }; cpB = { texture: tB }; cpD = { texture: g[3] }; cpDc = { texture: tDc }; cpSize = [W, H];
    if (old) {
      const e = device.createCommandEncoder(), bg = blitBG(old.createView());
      for (const t of hist) { const r = e.beginRenderPass({ colorAttachments: [colorAtt(t.createView(), true)] }); r.setPipeline(pFit); r.setBindGroup(0, bg); r.draw(3); r.end(); }
      Q.submit([e.finish()]); old.destroy();
    } else F[RESET] = 1;
    dynN = dynMax = 0; dynT = -300;
  }
  resize();
  window.addEventListener('resize', resize);

  const JIT = new Float32Array(32);
  for (let i = 0; i < 16; i++) {
    const h = (n, b) => { let f = 1, r = 0; while (n > 0) { f /= b; r += f * (n % b); n = floor(n / b); } return r; };
    JIT[i * 2] = h(i + 1, 2) - 0.5; JIT[i * 2 + 1] = h(i + 1, 3) - 0.5;
  }
  const PVP = new Float32Array(16), submitList = [null];

  function render(fade) {
    const U = UB[V_MAIN], M = UB[V_MIR], S = UB[V_SH], fr = F[FRAME], t = F[TIME], par = fr & 1;
    const cx = F[CX], cy = F[CY], cz = F[CZ], j = (fr & 15) * 2;
    setCam(U, cx, cy, cz, F[YAW], F[PIT], W, H, 0, 0);
    for (let i = 0; i < 16; i++) { U[32 + i] = PVP[i]; PVP[i] = U[i]; }
    setCam(U, cx, cy, cz, F[YAW], F[PIT], W, H, (JIT[j] * 2) / W, (JIT[j + 1] * 2) / H);
    U[O_CAM + 3] = t; U[O_JIT + 2] = fr; U[O_JIT + 3] = -1e9;
    U[O_SUNC + 3] = EXPO * fade;
    const tp = t % PULSE, tq = (tp < PULSE / 2 ? tp : tp - PULSE) / 0.7;
    U[O_PULSE] = tp; U[O_PULSE + 1] = 0.5 + 0.5 * sin((t * TAU) / 7); U[O_PULSE + 2] = exp(-tq * tq);
    U[O_MISC] = F[RESET]; U[O_MISC + 1] = 0; U[O_MISC + 2] = LODK; U[O_MISC + 3] = 1;
    U[O_LODC] = cx; U[O_LODC + 1] = cy; U[O_LODC + 2] = cz; U[O_LODC + 3] = 1 / LODK;
    let mir = MIRROR ? 1 - sstep(170, 235, cy) : 0;
    for (let k = 0; k < 5; k++) { const o = O_PL + k * 4; if (U[o + 1] * WATER + U[o + 3] < -445) mir = 0; }
    U[O_PULSE + 3] = mir;
    if (CASC) {
      shadowMat(O_SM, cx + U[O_FWD] * 36, cy + U[O_FWD + 1] * 36, cz + U[O_FWD + 2] * 36, 46, -420, 700, CASC, true);
      S[O_CAM + 3] = t; S[O_MISC + 1] = 2; S[O_MISC + 2] = 1.85 * LODK; S[O_MISC + 3] = 1; S[O_LODC] = cx; S[O_LODC + 1] = cy; S[O_LODC + 2] = cz;
      Q.writeBuffer(ubo[V_SH], 0, S);
    }
    if (MIRROR) {
      setCam(M, cx, 2 * WATER - cy, cz, F[YAW], -F[PIT], MW, MH, 0, 0);
      M[O_CAM + 3] = t; M[O_JIT + 2] = fr; M[O_JIT + 3] = WATER - 0.05;
      for (let i = 0; i < 4; i++) M[O_PULSE + i] = U[O_PULSE + i];
      M[O_MISC + 1] = 1; M[O_MISC + 2] = 3 * LODK; M[O_MISC + 3] = 1; M[O_LODC] = cx; M[O_LODC + 1] = cy; M[O_LODC + 2] = cz;
      Q.writeBuffer(ubo[V_MIR], 0, M);
    }
    Q.writeBuffer(ubo[V_MAIN], 0, U);
    WT[0] = t; Q.writeBuffer(uboW, 0, WT);

    const e = device.createCommandEncoder();
    let r = e.beginRenderPass(passWaves[0]); r.setPipeline(pWaves); r.setBindGroup(0, bgWaves); r.draw(3); r.end();
    for (let i = 1; i < 6; i++) { r = e.beginRenderPass(passWaves[i]); r.setPipeline(pMip[HDR]); r.setBindGroup(0, waterBG[i - 1]); r.draw(3); r.end(); }
    const c = e.beginComputePass(); cullView(c, V_MAIN); if (mir > 0) cullView(c, V_MIR); if (CASC) cullView(c, V_SH); c.end();
    if (CASC) {
      r = e.beginRenderPass(passShadow); r.setBindGroup(0, bgScene[V_SH]); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setPipeline(pSh32[0]); drawList(r, V_SH, LS[K.SOLID].near); r.setPipeline(pSh32[1]); drawList(r, V_SH, LS[K.LEAF].near); r.end();
    }
    if (mir > 0) {
      r = e.beginRenderPass(passGm); r.setBindGroup(0, bgScene[V_MIR]); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setPipeline(pGm[0]); drawList(r, V_MIR, LS[K.SOLID].mir); drawLeaves(r, V_MIR, pGm, LS[K.LEAF].mir); r.setPipeline(pGm[0]); drawList(r, V_MIR, LS[K.SOLID].gndMir); r.end();
      r = e.beginRenderPass(passLightM); r.setPipeline(pLight); r.setBindGroup(0, bgLightM); r.draw(3); r.end();
      r = e.beginRenderPass(passXm); r.setBindGroup(0, bgScene[V_MIR]); r.setBindGroup(1, bgFxM); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setPipeline(pCrystal); drawList(r, V_MIR, LS[K.CRYSTAL].mir); r.setPipeline(pCascade); drawList(r, V_MIR, LS[K.CASCADE].mir);
      r.setPipeline(pGlassB); drawList(r, V_MIR, LS[K.GLASS].mir); r.setPipeline(pGlassF); drawList(r, V_MIR, LS[K.GLASS].mir); r.end();
    }
    r = e.beginRenderPass(passG); r.setBindGroup(0, bgScene[V_MAIN]); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    r.setPipeline(pG[0]); drawList(r, V_MAIN, LS[K.SOLID].all);
    if (LV < 2) drawLeaves(r, V_MAIN, pG, LS[K.LEAF].all);
    else {
      r.setPipeline(pPre); drawList(r, V_MAIN, LS[K.LEAF].all);
      r.end(); r = e.beginRenderPass(passG2); r.setBindGroup(0, bgScene[V_MAIN]); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setPipeline(pLeafLow); drawList(r, V_MAIN, LS[K.LEAF].all);
    }
    r.setPipeline(pG[0]); drawList(r, V_MAIN, LS[K.SOLID].gnd); r.end();
    if (SSAO) { r = e.beginRenderPass(passAO); r.setPipeline(pAO); r.setBindGroup(0, bgAO); r.draw(3); r.end(); }
    if (SHAFTS) { r = e.beginRenderPass(passVol); r.setPipeline(pVol); r.setBindGroup(0, bgVol); r.draw(3); r.end(); }
    r = e.beginRenderPass(passLight); r.setPipeline(pLight); r.setBindGroup(0, bgLight); r.draw(3); r.end();
    e.copyTextureToTexture(cpA, cpB, cpSize); e.copyTextureToTexture(cpD, cpDc, cpSize);
    if (POLISH) { r = e.beginRenderPass(passPolish); r.setPipeline(pPolish); r.setBindGroup(0, bgPolish); r.draw(3); r.end(); }
    r = e.beginRenderPass(passX1); r.setBindGroup(0, bgScene[V_MAIN]); r.setBindGroup(1, bgFx); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    r.setPipeline(pCrystal); drawList(r, V_MAIN, lsSolidX); r.end();
    if (LV < 2) {
      e.copyTextureToTexture(cpA, cpB, cpSize); e.copyTextureToTexture(cpD, cpDc, cpSize);
      r = e.beginRenderPass(passX1b); r.setBindGroup(0, bgScene[V_MAIN]); r.setBindGroup(1, bgFx); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setPipeline(pCrystal); drawList(r, V_MAIN, lsThinX); r.end();
      e.copyTextureToTexture(cpA, cpB, cpSize); e.copyTextureToTexture(cpD, cpDc, cpSize);
      r = e.beginRenderPass(passWater); r.setBindGroup(0, bgScene[V_MAIN]); r.setBindGroup(1, bgFx); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setPipeline(pWater); drawList(r, V_MAIN, LS[K.WATER].all); r.end();
      r = e.beginRenderPass(passX2); r.setBindGroup(0, bgScene[V_MAIN]); r.setBindGroup(1, bgFx); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    } else {
      e.copyTextureToTexture(cpA, cpB, cpSize);
      r = e.beginRenderPass(passX2); r.setBindGroup(0, bgScene[V_MAIN]); r.setBindGroup(1, bgFx); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
      r.setPipeline(pCrystal); drawList(r, V_MAIN, lsThinX); r.setPipeline(pWater); drawList(r, V_MAIN, LS[K.WATER].all);
    }
    r.setPipeline(pCascade); drawList(r, V_MAIN, LS[K.CASCADE].all);
    r.setPipeline(pGlassB); drawList(r, V_MAIN, LS[K.GLASS].all); r.setPipeline(pGlassF); drawList(r, V_MAIN, LS[K.GLASS].all); r.end();
    r = e.beginRenderPass(passTAA[par]); r.setPipeline(pTAA); r.setBindGroup(0, bgTAA[par]); r.draw(3); r.end();
    for (let i = 0; i < bloomPass.length; i++) { r = e.beginRenderPass(bloomPass[i]); r.setPipeline(i === 0 ? pDown0 : i < NB ? pDown : pUp); r.setBindGroup(0, bloomBG[par][i]); r.draw(3); r.end(); }
    passPost.colorAttachments[0].view = ctx.getCurrentTexture().createView();
    r = e.beginRenderPass(passPost); r.setPipeline(pPost); r.setBindGroup(0, bgPost[par]); r.draw(3); r.end();
    submitList[0] = e.finish(); Q.submit(submitList);
    F[FRAME] = fr + 1; F[RESET] = 0;
  }

  function tune() {
    const top = min(PIXTOP, DW * DH), was = pix > top ? top : pix;
    const a = dynN > 1 ? (dynT - dynMax) / (dynN - 1) : dynT;
    let k = 1;
    if (a > 19.0) { dynOk = 0; if (++dynBad > 1) { k = 15 / a; dynBad = 0; dynWait = min(dynWait * 2, 60); } }
    else { dynBad = 0; if (was < top) { if (a < 12.5) k = 15 / a; else if (++dynOk > dynWait) { k = 1.15; dynOk = 0; } } }
    k = clamp(k, 0.5, 1.6);
    if (k > 0.96 && k < 1.04) k = 1;
    const to = clamp(was * k, min(PIXMIN, top), top);
    pix = to < top ? to : PIXTOP;
    dynN = dynT = dynMax = 0;
    if (to !== was) resize();
  }

  function frame(now) {
    rafId = 0;
    if (dead || paused) return;
    rafId = requestAnimationFrame(frame);
    const dtr = F[LAST] ? now - F[LAST] : 16.67;
    F[LAST] = now;
    const dt = clamp(dtr / 1000, 0, 0.08);
    if (dtr > 0 && dtr < 1e3 && (dynT += dtr) > 0) {
      dynN++; if (dtr > dynMax) dynMax = dtr;
      if (dynT > 1000) tune();
    }
    F[TIME] += dt;
    const st = director.update(dt, F[TIME]);
    if (st.resetHistory) F[RESET] = 1;
    lookAt(...st.cam);
    render(st.fade);
  }

  function startLoop() {
    if (dead || paused || rafId) return;
    F[LAST] = 0;
    rafId = requestAnimationFrame(frame);
  }
  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }

  onHostCommand((cmd) => {
    if (cmd.type === 'pause') { paused = true; stopLoop(); }
    else if (cmd.type === 'resume') { paused = false; startLoop(); }
    else if (cmd.type === 'camera') { director.cut(typeof cmd.index === 'number' ? cmd.index : undefined); }
  });

  // Render initial frame before signalling ready
  onProgress(0.96);
  const first = director.update(0, 0);
  F[RESET] = 1;
  lookAt(...first.cam);
  render(first.fade);
  await ck();
  onProgress(1);
  onReady(cameraIds);
  startLoop();
}
