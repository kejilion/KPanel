// Abyssal Garden — KPanel desktop 3D scene pack entry.
// Adapted from https://github.com/Noniv/abyssal-garden (MIT License).
import { onHostCommand, reportCamera, reportError, reportProgress, reportReady } from './bridge.js';
import { Director, SHOTS } from './director.js';
import { AA, LV, mob, PARAMS, SHADOW, WATER } from './quality.js';
import {
  abs, atan2, CELLS, CELLW, clamp, cos, floor, hypot, max, min, NCHUNK, NX, NY, NZ, OX, OY, OZ, round, sin, sqrt, VS,
} from './math.js';
import {
  W_ANIM, W_BLIT, W_DENS, W_DETAIL, W_LEAF, W_POST, W_RAYS, W_RBLUR, W_SOLID, W_SPR, W_SURF, W_WATER,
} from './shaders.js';
import {
  ARCHES, buildTerrain, CLEARS, HOLES, makeWorld, MESAS, meshChunk, meshCoral, meshFish, meshFluke, meshLathe,
  meshManta, meshShip, meshTubes, primBuffer, PURPLE,
} from './world.js';

const yieldTick = () => new Promise((r) => setTimeout(r, 0));

async function boot() {
  const canvas = document.getElementById('c') || document.body.appendChild(document.createElement('canvas'));

  if (!navigator.gpu) {
    reportError('webgpu_unavailable');
    return;
  }
  const adapter =
    (await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null)) ||
    (await navigator.gpu.requestAdapter().catch(() => null));
  if (!adapter) {
    reportError('webgpu_unavailable');
    return;
  }

  const hasTS = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({ requiredFeatures: hasTS ? ['timestamp-query'] : [] });
  let dead = false;
  let paused = false;
  let rafId = 0;

  device.lost.then((info) => {
    if (info.reason === 'destroyed') return;
    dead = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    reportError('device_lost');
  });

  const ctx = canvas.getContext('webgpu');
  if (!ctx) {
    reportError('webgpu_unavailable');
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

  const mod = (code) => device.createShaderModule({ code });
  const buf = (data, usage) => {
    const b = device.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | BU.COPY_DST });
    Q.writeBuffer(b, 0, data.buffer || data, data.byteOffset || 0, data.byteLength);
    return b;
  };
  const tex = (w, h, format, usage, o = {}) =>
    device.createTexture({
      size: [w, h, o.d || 1],
      format,
      usage,
      mipLevelCount: o.mips || 1,
      sampleCount: o.samples || 1,
      dimension: o.d ? '3d' : '2d',
    });

  const sRep = device.createSampler({
    addressModeU: 'repeat',
    addressModeV: 'repeat',
    magFilter: 'linear',
    minFilter: 'linear',
    mipmapFilter: 'linear',
    maxAnisotropy: LV > 1 ? 1 : 8,
  });
  const sClamp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const sCmp = device.createSampler({ compare: 'less-equal', magFilter: 'linear', minFilter: 'linear' });
  const tShadow = tex(SHADOW, SHADOW, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  const tDummy = tex(1, 1, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
  const tWater = tex(WATER, WATER, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 5 });
  const tDetail = tex(1024, 1024, 'rgba8unorm', TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { mips: 11 });
  const tVol = tex(NX / 2, NY / 2, 'rg8unorm', TU.TEXTURE_BINDING | TU.COPY_DST, { d: NZ / 2 });
  const tMap = tex(512, 512, 'rgba8unorm', TU.TEXTURE_BINDING | TU.COPY_DST);

  const UB = new Float32Array(60);
  const UBS = new Float32Array(60);
  const ubo = device.createBuffer({ size: 240, usage: BU.UNIFORM | BU.COPY_DST });
  const uboS = device.createBuffer({ size: 240, usage: BU.UNIFORM | BU.COPY_DST });
  const WT = new Float32Array(4);
  const uboW = device.createBuffer({ size: 16, usage: BU.UNIFORM | BU.COPY_DST });

  const bgl0 = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: VF, buffer: {} },
      { binding: 1, visibility: VF, sampler: {} },
      { binding: 2, visibility: VF, sampler: {} },
      { binding: 3, visibility: VF, sampler: { type: 'comparison' } },
      { binding: 4, visibility: VF, texture: { sampleType: 'depth' } },
      { binding: 5, visibility: VF, texture: {} },
      { binding: 6, visibility: VF, texture: {} },
      { binding: 7, visibility: VF, texture: { viewDimension: '3d' } },
      { binding: 8, visibility: VF, texture: {} },
    ],
  });
  const mkBG0 = (u, sh) =>
    device.createBindGroup({
      layout: bgl0,
      entries: [
        { binding: 0, resource: { buffer: u } },
        { binding: 1, resource: sRep },
        { binding: 2, resource: sClamp },
        { binding: 3, resource: sCmp },
        { binding: 4, resource: sh.createView() },
        { binding: 5, resource: tWater.createView() },
        { binding: 6, resource: tDetail.createView() },
        { binding: 7, resource: tVol.createView() },
        { binding: 8, resource: tMap.createView() },
      ],
    });
  const bg0 = mkBG0(ubo, tShadow);
  const bg0s = mkBG0(uboS, tDummy);
  const pl0 = device.createPipelineLayout({ bindGroupLayouts: [bgl0] });

  const bglBlit = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: SS.FRAGMENT, texture: {} },
      { binding: 1, visibility: SS.FRAGMENT, sampler: {} },
    ],
  });
  const plBlit = device.createPipelineLayout({ bindGroupLayouts: [bglBlit] });
  const mBlit = mod(W_BLIT);
  const blitPipe = (entry, format, add) =>
    device.createRenderPipeline({
      layout: plBlit,
      vertex: { module: mBlit, entryPoint: 'vs' },
      fragment: {
        module: mBlit,
        entryPoint: entry,
        targets: [
          {
            format,
            blend: add
              ? { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } }
              : undefined,
          },
        ],
      },
    });
  const pMip8 = blitPipe('fsMip', 'rgba8unorm');
  const pMip16 = blitPipe('fsMip', HDR);
  const pDown0 = blitPipe('fsDown0', HDR);
  const pDown = blitPipe('fsDown', HDR);
  const pUp = blitPipe('fsUp', HDR, true);
  const blitBG = (view) =>
    device.createBindGroup({
      layout: bglBlit,
      entries: [
        { binding: 0, resource: view },
        { binding: 1, resource: sClamp },
      ],
    });
  const colorAtt = (view, clear) => ({
    view,
    loadOp: clear ? 'clear' : 'load',
    storeOp: 'store',
    clearValue: [0, 0, 0, 0],
  });

  const A = (shaderLocation, offset, format) => ({ shaderLocation, offset, format });
  const vbSolid = { arrayStride: 16, attributes: [A(0, 0, 'float32x3'), A(1, 12, 'snorm8x4')] };
  const ibSolid = {
    arrayStride: 48,
    stepMode: 'instance',
    attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4'), A(4, 32, 'float32x4')],
  };
  const ibLeaf = {
    arrayStride: 36,
    stepMode: 'instance',
    attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4'), A(2, 32, 'unorm8x4')],
  };
  const ibAnim = {
    arrayStride: 32,
    stepMode: 'instance',
    attributes: [A(2, 0, 'float32x4'), A(3, 16, 'float32x4')],
  };
  const ibBub = {
    arrayStride: 32,
    stepMode: 'instance',
    attributes: [A(0, 0, 'float32x4'), A(1, 16, 'float32x4')],
  };
  const ibSnow = { arrayStride: 16, stepMode: 'instance', attributes: [A(0, 0, 'float32x4')] };

  const scenePipe = (m, vsE, fsE, buffers, o = {}) =>
    device.createRenderPipeline({
      layout: pl0,
      vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
      fragment: { module: m, entryPoint: fsE, targets: [{ format: HDR, blend: o.blend }] },
      primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
      depthStencil: { format: DEPTH, depthWriteEnabled: !o.blend, depthCompare: 'greater' },
      multisample: { count: AA },
    });
  const shadowPipe = (m, vsE, buffers, o = {}) =>
    device.createRenderPipeline({
      layout: pl0,
      vertex: { module: m, entryPoint: vsE, buffers, constants: o.constants },
      primitive: { topology: o.strip ? 'triangle-strip' : 'triangle-list', cullMode: o.cull || 'none' },
      depthStencil: { format: DEPTH, depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 1.5 },
    });

  reportProgress(0.08);
  await yieldTick();
  const mSolid = mod(W_SOLID);
  const mLeaf = mod(W_LEAF);
  const mAnim = mod(W_ANIM);
  const mSurf = mod(W_SURF);
  const mSpr = mod(W_SPR);
  const pTerrain = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid], { cull: 'back' });
  const pSolid = scenePipe(mSolid, 'vs', 'fs', [vbSolid, ibSolid]);
  const pLeaf = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 9 } });
  const pLeaf5 = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 5 } });
  const pLeafS = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3, FAR: 70 } });
  const pLeafF = scenePipe(mLeaf, 'vs', 'fs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });
  const pFish = scenePipe(mAnim, 'vsFish', 'fsFish', [vbSolid, ibAnim]);
  const pManta = scenePipe(mAnim, 'vsManta', 'fsManta', [vbSolid, ibAnim]);
  const pSurf = scenePipe(mSurf, 'vs', 'fs', [], { strip: true });
  const pBack = scenePipe(mSurf, 'vsB', 'fsB', [], { strip: true });
  const pBub = scenePipe(mSpr, 'vsBub', 'fsBub', [ibBub], {
    strip: true,
    blend: {
      color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
    },
  });
  const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
  const pSnow = scenePipe(mSpr, 'vsSnow', 'fsSnow', [ibSnow], { strip: true, blend: ADD });
  const pGl = scenePipe(mLeaf, 'vsGl', 'fsGl', [ibBub], { strip: true, blend: ADD, constants: { ROWS: 7 } });
  const pSolidSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid]);
  const pTerrSh = shadowPipe(mSolid, 'vs', [vbSolid, ibSolid], { cull: 'front' });
  const pLeafSh = shadowPipe(mLeaf, 'vs', [ibLeaf], { strip: true, constants: { ROWS: 3 } });

  const mWater = mod(W_WATER);
  const pWater = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: mWater, entryPoint: 'vs' },
    fragment: { module: mWater, entryPoint: 'fs', targets: [{ format: HDR }] },
  });
  const bgWater = device.createBindGroup({
    layout: pWater.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uboW } }],
  });
  const waterViews = [0, 1, 2, 3, 4].map((m) => tWater.createView({ baseMipLevel: m, mipLevelCount: 1 }));
  const waterBG = waterViews.map((v) => blitBG(v));
  const waterPass = waterViews.map((v) => ({ colorAttachments: [colorAtt(v, true)] }));

  const mRays = mod(W_RAYS);
  const mPost = mod(W_POST);
  const mRB = mod(W_RBLUR);
  const pRB = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: mRB, entryPoint: 'vs' },
    fragment: { module: mRB, entryPoint: 'fs', targets: [{ format: HDR }] },
  });
  const pRays = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: mRays, entryPoint: 'vs' },
    fragment: { module: mRays, entryPoint: 'fs', targets: [{ format: HDR }] },
  });
  const pPost = device.createRenderPipeline({
    layout: 'auto',
    vertex: { module: mPost, entryPoint: 'vs' },
    fragment: { module: mPost, entryPoint: 'fs', targets: [{ format: FMT }] },
  });

  // Sun + shadow matrix
  const SUN = (() => {
    const v = [0.27, 1, -0.24];
    const l = hypot(...v);
    return v.map((c) => c / l);
  })();
  {
    const L = SUN;
    const lr = [L[1], -L[0], 0];
    const ll = hypot(...lr);
    lr[0] /= ll;
    lr[1] /= ll;
    const lu = [L[1] * lr[2] - L[2] * lr[1], L[2] * lr[0] - L[0] * lr[2], L[0] * lr[1] - L[1] * lr[0]];
    const R = 225;
    const d0 = -175;
    const d1 = 125;
    const m = UBS;
    m[0] = lr[0] / R; m[4] = lr[1] / R; m[8] = lr[2] / R; m[12] = 0;
    m[1] = lu[0] / R; m[5] = lu[1] / R; m[9] = lu[2] / R; m[13] = 0;
    m[2] = -L[0] / (d1 - d0); m[6] = -L[1] / (d1 - d0); m[10] = -L[2] / (d1 - d0); m[14] = d1 / (d1 - d0);
    m[3] = 0; m[7] = 0; m[11] = 0; m[15] = 1;
    for (let i = 0; i < 16; i++) { UBS[16 + i] = m[i]; UB[16 + i] = m[i]; }
    for (let i = 0; i < 3; i++) { UB[48 + i] = UBS[48 + i] = SUN[i]; }
    UBS[32] = 0; UBS[33] = -20; UBS[34] = 0; UBS[35] = 0; UBS[58] = 1;
    Q.writeBuffer(uboS, 0, UBS);
  }

  // World density generation
  reportProgress(0.24);
  await yieldTick();
  let D;
  {
    const prims = primBuffer();
    const m = mod(W_DENS);
    const p = device.createComputePipeline({ layout: 'auto', compute: { module: m, entryPoint: 'main' } });
    const size = NX * NY * NZ * 4;
    const u = new ArrayBuffer(48);
    const uu = new Uint32Array(u);
    const uf = new Float32Array(u);
    uu[0] = NX; uu[1] = NY; uu[2] = NZ; uf[4] = OX; uf[5] = OY; uf[6] = OZ; uf[7] = VS;
    uu[8] = MESAS.length; uu[9] = ARCHES.length; uu[10] = HOLES.length; uu[11] = CLEARS.length;
    const bu = buf(new Uint8Array(u), BU.UNIFORM);
    const bp = buf(prims, BU.STORAGE);
    const bd = device.createBuffer({ size, usage: BU.STORAGE | BU.COPY_SRC });
    const br = device.createBuffer({ size, usage: BU.MAP_READ | BU.COPY_DST });
    const bg = device.createBindGroup({
      layout: p.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: bu } },
        { binding: 1, resource: { buffer: bd } },
        { binding: 2, resource: { buffer: bp } },
      ],
    });
    const e = device.createCommandEncoder();
    const c = e.beginComputePass();
    c.setPipeline(p); c.setBindGroup(0, bg); c.dispatchWorkgroups(NX / 4, NY / 4, NZ / 4); c.end();
    e.copyBufferToBuffer(bd, 0, br, 0, size);
    Q.submit([e.finish()]);
    await br.mapAsync(GPUMapMode.READ);
    D = new Float32Array(br.getMappedRange().slice(0));
    br.unmap(); br.destroy(); bd.destroy();
    const S = NX * NY;
    const R = new Uint8Array(D.length);
    const O = [1, -1, NX, -NX, S, -S];
    const b = new Uint8Array(NX);
    const L = [];
    for (let i = 0; i < D.length;) {
      b.fill(1);
      for (let y = 0; y < NY; y++) {
        for (let x = 0; x < NX; x++, i++) {
          if (D[i] <= 0) b[x] = 0;
          else if (b[x]) R[i] = 1;
          else L.push(i);
        }
      }
    }
    for (let k = 1; k; L.reverse()) {
      k = 0;
      for (const i of L) if (!R[i] && O.some((o) => R[i + o])) R[i] = k = 1;
    }
    for (const i of L) if (!R[i]) D[i] = -D[i];
  }

  reportProgress(0.42);
  await yieldTick();
  const T = buildTerrain(D);

  // Preset viewpoints (position with seabed offset y, look-at); world generator dresses around them
  const POSES = [
    [10, 1.3, 7, -9, -31, -10],
    [50, 1.3, 34, 58, -23, 8],
    [-26, 2.2, -100, 0, -9, -108],
    [-55, 1.5, -18, -60, -30, 8],
    [10, 1.2, -62, 6, -22, -90],
    [3, 1.6, 62, 1, -28, 100],
  ];
  const FLY = new Float32Array([
    10, -42.2, 7, -9, -31, -10,
    7.5, -41.8, 5.5, -10, -31, -12,
    9, -40.5, 18, 17, -37, 42,
    22, -39.2, 40, 48, -36, 45,
    38, -39.2, 46, 57, -27, 18,
    50, -40.4, 35, 58, -24, 8,
    55, -39, 20, 60, -18, -10,
    58, -34, -12, 40, -26, -60,
    50, -30, -44, 10, -26, -80,
    30, -30, -70, 4, -28, -90,
    12, -38.5, -62, 6, -27, -90,
    -4, -36.5, -70, 0, -14, -100,
    -16, -37, -84, 0, -22, -108,
    -29, -38, -90, -44, -34, -60,
    -41, -38, -70, -56, -34, -40,
    -53, -38, -50, -60, -34, -20,
    -58, -38, -28, -60, -32, 0,
    -57, -38, -10, -60, -30, 16,
    -60, -38, 10, -50, -36, 40,
    -52, -37, 36, -20, -35, 44,
    -22, -38, 43, 4, -38, 52,
    -6, -39.2, 44.5, 4, -37, 70,
    3, -40.6, 53, 3, -35, 84,
    3, -41.5, 62, 1, -30, 100,
    4, -39, 76, 3, -22, 100,
  ]);
  const FLYN = FLY.length / 6;
  const FLYT = 60;
  const LUTN = 1024;
  const flyLUT = new Float32Array(LUTN + 1);
  const flyPts = [];
  const F = new Float64Array(32);
  const P6 = new Float64Array(6);
  const CX = 0, CY = 1, CZ = 2, YAW = 3, PIT = 4, FX = 5, FY = 6, FZ = 7, RX = 8, RZ = 9, UX = 10, UY = 11, UZ = 12, TIME = 16, FLT = 17, LAST = 18, GPU = 19, SPL = 21;

  function aim() {
    const dx = P6[3] - P6[0];
    const dy = P6[4] - P6[1];
    const dz = P6[5] - P6[2];
    F[CX] = P6[0]; F[CY] = P6[1]; F[CZ] = P6[2];
    F[YAW] = atan2(dx, -dz);
    F[PIT] = atan2(dy, sqrt(dx * dx + dz * dz));
  }
  const lookAt = (x, y, z, tx, ty, tz) => {
    P6[0] = x; P6[1] = y; P6[2] = z; P6[3] = tx; P6[4] = ty; P6[5] = tz;
    aim();
  };
  function flyRaw() {
    const s = F[SPL];
    let i = floor(s) | 0;
    if (i > FLYN - 2) i = FLYN - 2;
    const u = s - i;
    const i0 = (i > 0 ? i - 1 : 0) * 6;
    const i1 = i * 6;
    const i2 = (i + 1) * 6;
    const i3 = (i + 2 < FLYN ? i + 2 : FLYN - 1) * 6;
    for (let o = 0; o < 6; o++) {
      const a = FLY[i0 + o], b = FLY[i1 + o], c = FLY[i2 + o], d = FLY[i3 + o];
      P6[o] = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
    }
    aim();
  }
  {
    const M = 4096;
    const len = new Float32Array(M + 1);
    let px = 0, py = 0, pz = 0;
    for (let k = 0; k <= M; k++) {
      F[SPL] = (k / M) * (FLYN - 1);
      flyRaw();
      if (k) len[k] = len[k - 1] + hypot(F[CX] - px, F[CY] - py, F[CZ] - pz);
      px = F[CX]; py = F[CY]; pz = F[CZ];
    }
    for (let k = 0, j = 0; k <= LUTN; k++) {
      const d = (k / LUTN) * len[M];
      while (j < M - 1 && len[j + 1] < d) j++;
      flyLUT[k] = ((j + (d - len[j]) / max(len[j + 1] - len[j], 1e-6)) / M) * (FLYN - 1);
    }
  }
  function flyAt() {
    let s = F[FLT] / FLYT;
    s = clamp(s, 0, 1);
    s = s * s * (3 - 2 * s) * 0.25 + s * 0.75;
    s *= LUTN;
    let k = floor(s) | 0;
    if (k > LUTN - 1) k = LUTN - 1;
    F[SPL] = flyLUT[k] + (flyLUT[k + 1] - flyLUT[k]) * (s - k);
    flyRaw();
  }
  for (let t = 0; t <= FLYT; t += 0.1) {
    F[FLT] = t;
    flyAt();
    flyPts.push([F[CX], F[CY], F[CZ]]);
  }
  for (const p of POSES) flyPts.push([p[0], -40, p[2]]);

  reportProgress(0.68);
  await yieldTick();
  const Wd = makeWorld(D, T, flyPts, POSES);
  for (const p of POSES) p[1] += Wd.gy(p[0], p[2]);
  D = Wd.gy = T.smp = null;

  reportProgress(0.86);
  await yieldTick();
  const meshes = [
    meshChunk(1, 3), meshChunk(7, 3), meshChunk(13, 3), meshChunk(22, 3),
    meshLathe([[0, 0, 0.5], [0.34, 0, 0.6], [0.5, 0.2, 0.85], [0.6, 0.6, 1], [0.55, 0.95, 1], [0.47, 1.08, 1], [0.38, 1.1, 0.9], [0.3, 1.0, 0.45], [0.26, 0.6, 0.15], [0, 0.35, 0.05]], 18, 0.3, 9),
    meshLathe([[0, 0, 0.5], [0.2, 0, 0.6], [0.26, 0.5, 0.85], [0.4, 1.25, 1], [0.4, 1.42, 1], [0.33, 1.48, 0.9], [0.26, 1.38, 0.4], [0.18, 0.8, 0.12], [0, 0.5, 0.05]], 16, 0.35, 8),
    meshLathe([[0, 0, 0.5], [0.5, 0, 0.7], [0.72, 0.18, 1], [0.74, 0.38, 1], [0.62, 0.5, 0.9], [0.48, 0.42, 0.45], [0.4, 0.2, 0.15], [0, 0.14, 0.06]], 18, 0.25, 10),
    meshCoral(0), meshCoral(1), meshTubes(),
  ].map((m) => m.build());
  meshes.push(
    meshFluke(), meshShip().build(), meshManta().build(), meshFish().build(),
    meshChunk(3).build(), meshChunk(11).build(), meshChunk(29).build(), meshChunk(5, 3).build(),
    meshChunk(17, 3).build(), meshChunk(41, 3).build(), meshChunk(9, 1).build(),
    meshCoral(0, 1).build(), meshCoral(1, 1).build(),
    meshChunk(5, 2, 1).build(), meshChunk(17, 2, 1).build(), meshChunk(41, 2, 1).build()
  );
  let nV = 0, nI = 0;
  for (const m of meshes) { m.v0 = nV; m.i0 = nI; nV += m.nv; nI += m.ib.length; }
  const allV = new Uint8Array(nV * 16);
  const allI = new Uint32Array(nI);
  for (const m of meshes) { allV.set(new Uint8Array(m.vb), m.v0 * 16); allI.set(m.ib, m.i0); }
  const vbMesh = buf(allV, BU.VERTEX);
  const ibMesh = buf(allI, BU.INDEX);
  const vbTerrain = buf(new Uint8Array(T.vb), BU.VERTEX);
  const ibTerrain = buf(T.ib, BU.INDEX);
  const nSolid = Wd.solids.data.length / 12;
  const solidData = new Float32Array((nSolid + 1) * 12);
  solidData.set(Wd.solids.data);
  solidData.set([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0], nSolid * 12);
  const ibSolids = buf(solidData, BU.VERTEX);
  const ibChunk = Wd.chunks.map((c) => buf(c.data, BU.VERTEX));
  const ibProp = Wd.props.map((c) => buf(c.data, BU.VERTEX));
  const ibBig = buf(new Uint8Array(Wd.big.buf), BU.VERTEX);
  const ibBigF = buf(new Uint8Array(Wd.bigF.buf), BU.VERTEX);
  const ibSmall = buf(new Uint8Array(Wd.small.buf), BU.VERTEX);
  const ibFish = buf(Wd.fish, BU.VERTEX);
  const ibManta = buf(Wd.mantas, BU.VERTEX);
  const ibBubbles = buf(Wd.bubbles, BU.VERTEX);
  const ibSnowB = buf(Wd.snow, BU.VERTEX);
  const ibGl = buf(Wd.glints, BU.VERTEX);
  const nGl = Wd.glints.length / 8;
  const nFish = Wd.fish.length / 8;
  const nManta = Wd.mantas.length / 8;
  const nBub = Wd.bubbles.length / 8;
  const nSnow = Wd.snow.length / 4;
  const MANTA = meshes[12];
  const FISH = meshes[13];
  Q.writeTexture({ texture: tVol }, Wd.volD, { bytesPerRow: NX, rowsPerImage: NY / 2 }, [NX / 2, NY / 2, NZ / 2]);
  Q.writeTexture({ texture: tMap }, Wd.gm, { bytesPerRow: 2048 }, [512, 512]);

  // One-time bakes: detail texture + shadow map
  {
    const m = mod(W_DETAIL);
    const p = device.createRenderPipeline({
      layout: 'auto',
      vertex: { module: m, entryPoint: 'vs' },
      fragment: { module: m, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] },
    });
    const e = device.createCommandEncoder();
    let r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: 0, mipLevelCount: 1 }), true)] });
    r.setPipeline(p); r.draw(3); r.end();
    for (let i = 1; i < 11; i++) {
      r = e.beginRenderPass({ colorAttachments: [colorAtt(tDetail.createView({ baseMipLevel: i, mipLevelCount: 1 }), true)] });
      r.setPipeline(pMip8); r.setBindGroup(0, blitBG(tDetail.createView({ baseMipLevel: i - 1, mipLevelCount: 1 }))); r.draw(3); r.end();
    }
    r = e.beginRenderPass({
      colorAttachments: [],
      depthStencilAttachment: { view: tShadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' },
    });
    r.setBindGroup(0, bg0s);
    r.setPipeline(pTerrSh);
    r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
    r.drawIndexed(T.ib.length, 1, 0, 0, nSolid);
    r.setPipeline(pSolidSh); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    for (let i = 0; i < 12; i++) {
      const g = Wd.solids.ranges[i];
      if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]);
    }
    if (!LV) for (let i = 0; i < NCHUNK; i++) { r.setVertexBuffer(1, ibChunk[i]); r.drawIndexed(meshes[14 + i].ib.length, Wd.chunks[i].n, meshes[14 + i].i0, meshes[14 + i].v0, 0); }
    if (!LV) for (let i = 0; i < 6; i++) if (Wd.props[i].n) { r.setVertexBuffer(1, ibProp[i]); r.drawIndexed(meshes[4 + i].ib.length, Wd.props[i].n, meshes[4 + i].i0, meshes[4 + i].v0, 0); }
    r.setPipeline(pLeafSh); r.setVertexBuffer(0, ibBig); r.draw(6, Wd.big.n);
    r.end();
    Q.submit([e.finish()]);
  }
  for (const o of [Wd.big, Wd.bigF, Wd.small, ...Wd.chunks, ...Wd.props]) o.buf = o.data = 0;
  Wd.glints = Wd.volD = Wd.gm = T.vb = T.ib = T.wp = T.wn = 0;

  // Render targets (DPR capped at 1.75 for desktop wallpaper efficiency)
  const PIXMAX = 2560 * 1440;
  const PIXMIN = mob ? 25e4 : 5e5;
  const DETMIN = 0.4;
  let W = 0, H = 0, DW = 0, DH = 0;
  let pix = LV > 1 ? 41e4 : mob ? 1280 * 720 : PIXMAX;
  let det = 1;
  let dynN = 0, dynT = 0, dynG = 0, dynGN = 0, dynBad = 0, dynOk = 0, dynWait = 3;
  let passScene, passRays, passBlur, bgBlur, passPost, bgRays, bgPost, bloomPass = [], bloomBG = [], targets = [];
  const NB = 6;

  function resize() {
    const dpr = min(window.devicePixelRatio || 1, 1.75);
    DW = max(2, round((canvas.clientWidth || window.innerWidth) * dpr));
    DH = max(2, round((canvas.clientHeight || window.innerHeight) * dpr));
    const s = min(1, sqrt(pix / (DW * DH)));
    const w = max(2, round(DW * s) & ~1);
    const h = max(2, round(DH * s) & ~1);
    if (w === W && h === H) return;
    dynN = dynG = dynGN = 0; dynT = -300;
    W = w; H = h; canvas.width = W; canvas.height = H;
    ctx.configure({ device, format: FMT, alphaMode: 'opaque' });
    for (const t of targets) t.destroy();
    const tMS = tex(AA > 1 ? W : 1, H, HDR, TU.RENDER_ATTACHMENT, { samples: AA });
    const tDp = tex(W, H, DEPTH, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING, { samples: AA });
    const tRes = tex(W, H, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    const tRay = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    const tRay2 = tex(W / 2, H / 2, HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
    targets = [tMS, tDp, tRes, tRay, tRay2];
    const bl = [];
    for (let i = 0; i < NB; i++) {
      const t = tex(max(1, W >> (i + 1)), max(1, H >> (i + 1)), HDR, TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING);
      bl.push(t);
      targets.push(t);
    }
    const vDp = tDp.createView(), vRes = tRes.createView(), vRay = tRay.createView(), vRay2 = tRay2.createView();
    const vBl = bl.map((t) => t.createView());
    passScene = {
      colorAttachments: [{ view: AA > 1 ? tMS.createView() : vRes, resolveTarget: AA > 1 ? vRes : undefined, loadOp: 'clear', storeOp: AA > 1 ? 'discard' : 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: vDp, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' },
    };
    passRays = { colorAttachments: [colorAtt(vRay, true)] };
    passBlur = { colorAttachments: [colorAtt(vRay2, true)] };
    bgBlur = device.createBindGroup({ layout: pRB.getBindGroupLayout(0), entries: [{ binding: 0, resource: vRay }] });
    passPost = { colorAttachments: [{ view: null, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    bgRays = device.createBindGroup({
      layout: pRays.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sRep }, { binding: 2, resource: sCmp },
        { binding: 3, resource: tShadow.createView() }, { binding: 4, resource: tWater.createView() },
        { binding: 5, resource: vDp }, { binding: 6, resource: tVol.createView() }, { binding: 7, resource: sClamp },
      ],
    });
    bgPost = device.createBindGroup({
      layout: pPost.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: ubo } }, { binding: 1, resource: sClamp }, { binding: 2, resource: vRes },
        { binding: 3, resource: vRay2 }, { binding: 4, resource: vBl[0] }, { binding: 5, resource: vDp },
      ],
    });
    bloomPass = []; bloomBG = [];
    for (let i = 0; i < NB; i++) {
      bloomPass.push({ colorAttachments: [colorAtt(vBl[i], true)] });
      bloomBG.push(blitBG(i ? vBl[i - 1] : vRes));
    }
    for (let i = NB - 1; i > 0; i--) {
      bloomPass.push({ colorAttachments: [colorAtt(vBl[i - 1], false)] });
      bloomBG.push(blitBG(vBl[i]));
    }
    UB[52] = W; UB[53] = H; UB[54] = 1 / W; UB[55] = 1 / H;
  }
  resize();
  window.addEventListener('resize', resize);

  // GPU timestamp queries for adaptive resolution
  let qs, qResolve, qRead = [], tsBegin, tsEnd;
  if (hasTS) {
    qs = device.createQuerySet({ type: 'timestamp', count: 2 });
    qResolve = device.createBuffer({ size: 16, usage: BU.QUERY_RESOLVE | BU.COPY_SRC });
    for (let i = 0; i < 6; i++) {
      const b = device.createBuffer({ size: 16, usage: BU.MAP_READ | BU.COPY_DST });
      const o = { b, busy: false, done: null };
      o.done = () => {
        const a = new BigInt64Array(b.getMappedRange());
        const ms = Number(a[1] - a[0]) / 1e6;
        F[GPU] = ms;
        b.unmap();
        o.busy = false;
        if (dynT > 0 && ms > 0 && ms < 1e3) { dynG += ms; dynGN++; }
      };
      qRead.push(o);
    }
    tsBegin = { querySet: qs, beginningOfPassWriteIndex: 0 };
    tsEnd = { querySet: qs, endOfPassWriteIndex: 1 };
  }

  const TANH = 0.6;
  const NEAR = 0.1;
  const EXPO = 0.62;
  const RAYS = 0.54;
  const submitList = [null];
  const rowOrd = new Uint8Array(CELLS);

  function drawCells(r, start, lo, hi, mar, indexed, verts, minD, maxD) {
    const cx = F[CX], cy = F[CY], cz = F[CZ], fx = F[FX], fy = F[FY], fz = F[FZ], rx = F[RX], rz = F[RZ], ux = F[UX], uy = F[UY], uz = F[UZ];
    const ds = indexed === 1 ? 1 : det * det;
    const tx = (TANH * W) / H, hw = CELLW * 0.5, ex = hw + mar, min2 = minD * minD * ds, max2 = maxD * maxD * ds;
    for (let k = 0; k < CELLS; k++) {
      const rw = rowOrd[k], row = rw * CELLS, pz = OZ + (rw + 0.5) * CELLW - cz, hz = max(abs(pz) - hw, 0);
      let run = -1;
      for (let x = 0; x <= CELLS; x++) {
        const c = row + x;
        let v = false;
        if (x < CELLS) {
          const l = lo[c], h = hi[c];
          if (l <= h) {
            const px = OX + (x + 0.5) * CELLW - cx, py = (l + h) * 0.5 - cy, ey = (h - l) * 0.5 + mar;
            const hx = max(abs(px) - hw, 0), h2 = hx * hx + hz * hz;
            if (h2 < max2 && h2 >= min2) {
              const lim = px * fx + py * fy + pz * fz + ex * abs(fx) + ey * abs(fy) + ex * abs(fz);
              if (lim >= 0 && abs(px * rx + pz * rz) - ex * (abs(rx) + abs(rz)) <= lim * tx) {
                v = abs(px * ux + py * uy + pz * uz) - ex * (abs(ux) + abs(uz)) - ey * abs(uy) <= lim * TANH;
              }
            }
          }
        }
        if (v) {
          if (run < 0) run = c;
        } else if (run >= 0) {
          const a = start[run], n = start[c] - a;
          if (n > 0) {
            if (indexed === 1) r.drawIndexed(n * 6, 1, a * 6, 0, nSolid);
            else if (indexed) r.drawIndexed(indexed.ib.length, n, indexed.i0, indexed.v0, a);
            else r.draw(verts, n, 0, a);
          }
          run = -1;
        }
      }
    }
  }

  function render(fade) {
    const cx = F[CX], cy = F[CY], cz = F[CZ], pitch = F[PIT], yaw = F[YAW];
    const cp = cos(pitch), fy = sin(pitch), rx = cos(yaw), rz = sin(yaw), fx = cp * rz, fz = -cp * rx;
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    F[FX] = fx; F[FY] = fy; F[FZ] = fz; F[RX] = rx; F[RZ] = rz; F[UX] = ux; F[UY] = uy; F[UZ] = uz;
    const asp = W / H, sx = 1 / (TANH * asp), sy = 1 / TANH, m = UB;
    m[0] = rx * sx; m[4] = 0; m[8] = rz * sx; m[12] = -(rx * cx + rz * cz) * sx;
    m[1] = ux * sy; m[5] = uy * sy; m[9] = uz * sy; m[13] = -(ux * cx + uy * cy + uz * cz) * sy;
    m[2] = 0; m[6] = 0; m[10] = 0; m[14] = NEAR;
    m[3] = fx; m[7] = fy; m[11] = fz; m[15] = -(fx * cx + fy * cy + fz * cz);
    m[32] = cx; m[33] = cy; m[34] = cz; m[35] = F[TIME];
    m[36] = rx; m[37] = 0; m[38] = rz; m[39] = TANH * asp;
    m[40] = ux; m[41] = uy; m[42] = uz; m[43] = TANH;
    m[44] = fx; m[45] = fy; m[46] = fz; m[47] = NEAR;
    const zx = cx - PURPLE[0], zz = cz - PURPLE[1];
    let zt = (44 - sqrt(zx * zx + zz * zz)) / 18;
    zt = clamp(zt, 0, 1);
    m[51] = zt * zt * (3 - 2 * zt);
    let ek = (-cy - 8) / 26;
    ek = clamp(ek, 0, 1);
    m[56] = EXPO * (0.6 + 0.4 * ek) * fade;
    m[57] = RAYS;
    m[58] = det;
    Q.writeBuffer(ubo, 0, UB);
    WT[0] = F[TIME];
    Q.writeBuffer(uboW, 0, WT);

    {
      let cr = clamp(floor((cz - OZ) / CELLW) | 0, 0, CELLS - 1);
      let n = 0;
      rowOrd[n++] = cr;
      for (let d = 1; d < CELLS; d++) {
        if (cr - d >= 0) rowOrd[n++] = cr - d;
        if (cr + d < CELLS) rowOrd[n++] = cr + d;
      }
    }

    const e = device.createCommandEncoder();
    let slot = null;
    if (hasTS) {
      for (let i = 0; i < qRead.length; i++) if (!qRead[i].busy) { slot = qRead[i]; break; }
    }
    waterPass[0].timestampWrites = slot ? tsBegin : undefined;
    passPost.timestampWrites = slot ? tsEnd : undefined;

    let r = e.beginRenderPass(waterPass[0]); r.setPipeline(pWater); r.setBindGroup(0, bgWater); r.draw(3); r.end();
    for (let i = 1; i < 5; i++) {
      r = e.beginRenderPass(waterPass[i]); r.setPipeline(pMip16); r.setBindGroup(0, waterBG[i - 1]); r.draw(3); r.end();
    }

    r = e.beginRenderPass(passScene);
    r.setBindGroup(0, bg0);
    r.setPipeline(pTerrain); r.setVertexBuffer(0, vbTerrain); r.setVertexBuffer(1, ibSolids); r.setIndexBuffer(ibTerrain, 'uint32');
    drawCells(r, T.start, T.lo, T.hi, 1.5, 1, 0, 0, 240);
    r.setPipeline(pSolid); r.setVertexBuffer(0, vbMesh); r.setIndexBuffer(ibMesh, 'uint32');
    for (let i = 0; i < 12; i++) {
      const g = Wd.solids.ranges[i];
      if (g[1]) r.drawIndexed(meshes[i].ib.length, g[1], meshes[i].i0, meshes[i].v0, g[0]);
    }
    for (let i = 0; i < NCHUNK; i++) {
      const c = Wd.chunks[i], big = i > 2 && i < 6;
      r.setVertexBuffer(1, ibChunk[i]);
      drawCells(r, c.start, c.lo, c.hi, 3, meshes[14 + i], 0, 0, i > 5 ? 30 : big ? 40 : 96);
      if (big) drawCells(r, c.start, c.lo, c.hi, 3, meshes[20 + i], 0, 40, 150);
    }
    for (let i = 0; i < 6; i++) {
      const lod = i === 3 || i === 4;
      r.setVertexBuffer(1, ibProp[i]);
      drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[4 + i], 0, 0, lod ? 6 : 110);
      if (lod) drawCells(r, Wd.props[i].start, Wd.props[i].lo, Wd.props[i].hi, 3, meshes[18 + i], 0, 6, 110);
    }
    r.setPipeline(pManta); r.setVertexBuffer(1, ibManta); r.drawIndexed(MANTA.ib.length, nManta, MANTA.i0, MANTA.v0, 0);
    r.setPipeline(pFish); r.setVertexBuffer(1, ibFish); r.drawIndexed(FISH.ib.length, nFish, FISH.i0, FISH.v0, 0);
    r.setPipeline(pLeaf); r.setVertexBuffer(0, ibBig); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 18, 0, 24);
    r.setPipeline(pLeaf5); drawCells(r, Wd.big.start, Wd.big.lo, Wd.big.hi, 5, false, 10, 24, 58);
    r.setPipeline(pLeafF); r.setVertexBuffer(0, ibBigF); drawCells(r, Wd.bigF.start, Wd.bigF.lo, Wd.bigF.hi, 5, false, 6, 58, 150);
    r.setPipeline(pLeafS); r.setVertexBuffer(0, ibSmall); drawCells(r, Wd.small.start, Wd.small.lo, Wd.small.hi, 1.5, false, 6, 0, 70);
    r.setPipeline(pSurf); r.draw(4);
    r.setPipeline(pBack); r.draw(4);
    r.setPipeline(pBub); r.setVertexBuffer(0, ibBubbles); r.draw(4, nBub);
    r.setPipeline(pGl); r.setVertexBuffer(0, ibGl); r.draw(4, nGl);
    r.setPipeline(pSnow); r.setVertexBuffer(0, ibSnowB); r.draw(4, nSnow);
    r.end();

    r = e.beginRenderPass(passRays); r.setPipeline(pRays); r.setBindGroup(0, bgRays); r.draw(3); r.end();
    r = e.beginRenderPass(passBlur); r.setPipeline(pRB); r.setBindGroup(0, bgBlur); r.draw(3); r.end();
    for (let i = 0; i < bloomPass.length; i++) {
      r = e.beginRenderPass(bloomPass[i]); r.setPipeline(i === 0 ? pDown0 : i < NB ? pDown : pUp); r.setBindGroup(0, bloomBG[i]); r.draw(3); r.end();
    }
    passPost.colorAttachments[0].view = ctx.getCurrentTexture().createView();
    r = e.beginRenderPass(passPost); r.setPipeline(pPost); r.setBindGroup(0, bgPost); r.draw(3); r.end();

    if (slot) { e.resolveQuerySet(qs, 0, 2, qResolve, 0); e.copyBufferToBuffer(qResolve, 0, slot.b, 0, 16); }
    submitList[0] = e.finish();
    Q.submit(submitList);
    if (slot) { slot.busy = true; slot.b.mapAsync(GPUMapMode.READ).then(slot.done); }
  }

  const initialShot = PARAMS.has('shot') ? Number(PARAMS.get('shot')) | 0 : 0;
  const entrance = PARAMS.get('entrance') !== 'off';
  const director = new Director(POSES, {
    entrance,
    shot: initialShot,
    onShotChange: (index) => reportCamera(index),
  });

  function frame(now) {
    rafId = 0;
    if (dead || paused) return;
    rafId = requestAnimationFrame(frame);
    const dtr = F[LAST] ? now - F[LAST] : 16.67;
    F[LAST] = now;
    const dt = clamp(dtr / 1000, 0, 0.08);

    // Dynamic resolution scaling to hold smooth desktop framerates
    if (dtr > 0 && dtr < 1e3 && (dynT += dtr) > 0 && (dynN++, dynT > 1000)) {
      const a = dynT / dynN;
      const g = dynGN ? dynG / dynGN : 0;
      let k = 1;
      if (g) {
        if (g > 13.6 || g < 9.8) k = 11.7 / g;
      } else if (a > 18.5) {
        dynOk = 0;
        if (++dynBad > 1) { k = 15 / a; dynBad = 0; dynWait = min(dynWait * 2, 60); }
      } else {
        dynBad = 0;
        if (a < 12.5) k = 15 / a;
        else if (++dynOk > dynWait) { k = 1.17; dynOk = 0; }
      }
      k = clamp(k, 0.5, 1.7);
      const top = min(PIXMAX, DW * DH);
      const mid = max(top / 2, PIXMIN);
      if (k < 1 ? pix > mid || det <= DETMIN : pix < mid || det >= 1) {
        const end = k < 1 ? (det > DETMIN ? mid : PIXMIN) : det < 1 ? mid : top;
        pix *= k;
        if (k < 1 ? pix < end : pix > end) pix = end;
      } else {
        det = clamp(det * sqrt(k), DETMIN, 1);
      }
      dynN = dynT = dynG = dynGN = 0;
      resize();
    }

    F[TIME] += dt;
    const state = director.update(dt, F[TIME]);
    lookAt(...state.cam);
    render(state.fade);
  }

  function startLoop() {
    if (dead || paused || rafId) return;
    F[LAST] = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  onHostCommand((cmd) => {
    if (cmd.type === 'pause') {
      paused = true;
      stopLoop();
    } else if (cmd.type === 'resume') {
      paused = false;
      startLoop();
    } else if (cmd.type === 'camera') {
      director.cut(typeof cmd.index === 'number' ? cmd.index : undefined);
    }
  });

  // Render first frame before signalling ready so pipelines are compiled
  const firstState = director.update(0, 0);
  lookAt(...firstState.cam);
  reportProgress(0.98);
  render(firstState.fade);
  await Q.onSubmittedWorkDone();
  reportProgress(1);
  reportReady(SHOTS.map((s) => s.id));
  startLoop();
}

boot().catch((err) => {
  console.error(err);
  reportError('init_failed');
});
