// Event Horizon (blackhole) — KPanel desktop 3D scene pack entry.
// Adapted from https://github.com/s0xDk/ghostty-blackhole (MIT License).
import { onHostCommand, reportCamera, reportError, reportReady } from './bridge.js';
import { Director, SHOTS } from './director.js';
import { FRAG_SRC, VERT_SRC } from './shader.js';

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(sh) || 'shader compile failed';
    gl.deleteShader(sh);
    throw new Error(info);
  }
  return sh;
}

function boot() {
  const params = new URLSearchParams(location.search);
  const canvas = document.getElementById('c') || document.body.appendChild(document.createElement('canvas'));
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) {
    reportError('webgl_unavailable');
    return;
  }

  let dead = false;
  let paused = false;
  let rafId = 0;

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    dead = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    reportError('context_lost');
  });

  const vs = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || 'program link failed');
  }
  gl.useProgram(prog);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const U = Object.fromEntries(
    ['uRes', 'uTime', 'uRadius', 'uIncl', 'uRoll', 'uInner', 'uOuter', 'uTemp', 'uGain', 'uOpac', 'uDopp', 'uBeam', 'uSpeed', 'uWind', 'uContr', 'uExpo', 'uSkyYaw', 'uFade']
      .map((name) => [name, gl.getUniformLocation(prog, name)])
  );

  let width = 0;
  let height = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(2, Math.round((canvas.clientWidth || window.innerWidth) * dpr));
    const h = Math.max(2, Math.round((canvas.clientHeight || window.innerHeight) * dpr));
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
  }
  resize();
  window.addEventListener('resize', resize);

  const initialShot = params.has('shot') ? Number(params.get('shot')) | 0 : 0;
  const entrance = params.get('entrance') !== 'off';
  const director = new Director({
    entrance,
    shot: initialShot,
    onShotChange: (index) => reportCamera(index),
  });

  let elapsed = 12.0;
  let lastNow = 0;

  function draw(dt) {
    resize();
    elapsed += dt;
    const s = director.update(dt, elapsed);

    gl.uniform2f(U.uRes, width, height);
    gl.uniform1f(U.uTime, elapsed);
    gl.uniform1f(U.uRadius, s.radius);
    gl.uniform1f(U.uIncl, s.incl);
    gl.uniform1f(U.uRoll, s.roll);
    gl.uniform1f(U.uInner, s.inner);
    gl.uniform1f(U.uOuter, s.outer);
    gl.uniform1f(U.uTemp, s.temp);
    gl.uniform1f(U.uGain, s.gain);
    gl.uniform1f(U.uOpac, s.opac);
    gl.uniform1f(U.uDopp, s.dopp);
    gl.uniform1f(U.uBeam, s.beam);
    gl.uniform1f(U.uSpeed, s.speed);
    gl.uniform1f(U.uWind, s.wind);
    gl.uniform1f(U.uContr, s.contr);
    gl.uniform1f(U.uExpo, s.expo);
    gl.uniform1f(U.uSkyYaw, s.skyYaw);
    gl.uniform1f(U.uFade, s.fade);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    rafId = 0;
    if (dead || paused) return;
    rafId = requestAnimationFrame(frame);
    const dt = lastNow ? Math.max(0, Math.min(0.08, (now - lastNow) / 1000)) : 1 / 60;
    lastNow = now;
    draw(dt);
  }

  function startLoop() {
    if (dead || paused || rafId) return;
    lastNow = 0;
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

  // Render first frame synchronously so the shader is compiled before ready
  draw(0);
  gl.finish();
  reportReady(SHOTS.map((s) => s.id));
  startLoop();
}

try {
  boot();
} catch (err) {
  console.error(err);
  reportError('init_failed');
}
