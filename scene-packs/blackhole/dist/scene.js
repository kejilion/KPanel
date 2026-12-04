(function(){var e=`kpanel-scene-pack`;function t(e){window.parent!==window&&window.parent.postMessage(e,`*`)}function n(n){t({source:e,type:`ready`,cameras:n})}function r(n){t({source:e,type:`camera`,index:n})}function i(n){t({source:e,type:`error`,reason:n})}function a(e){window.addEventListener(`message`,t=>{if(t.source!==window.parent)return;let n=t.data;n&&n.source===`kpanel-desktop`&&(n.type===`pause`||n.type===`resume`||n.type===`camera`)&&e(n)})}var o=4.2,s=e=>e<0?0:e>1?1:e,c=e=>e*e*(3-2*e),l=e=>1-(1-e)**3,u=(e,t,n)=>e+(t-e)*n,d=[{id:`gargantua`,radius:.138,incl:1.44,roll:.2,inner:2,outer:9.8,temp:4400,gain:1.35,opac:.9,dopp:.65,beam:2.4,speed:1.15,wind:7.5,contr:2.5,expo:.95,skyYaw:0},{id:`quasar`,radius:.125,incl:1.06,roll:-.28,inner:2.15,outer:10.8,temp:16e3,gain:1.18,opac:.84,dopp:.9,beam:2.9,speed:1.35,wind:8.8,contr:2.7,expo:.92,skyYaw:1.5},{id:`m87-ring`,radius:.118,incl:.56,roll:.14,inner:2.3,outer:8.4,temp:3600,gain:1.48,opac:.92,dopp:.55,beam:2.2,speed:.95,wind:6.8,contr:2.4,expo:.96,skyYaw:2.9},{id:`event-horizon`,radius:.182,incl:1.49,roll:-.15,inner:1.85,outer:10.2,temp:5e3,gain:1.32,opac:.92,dopp:.76,beam:2.6,speed:1.05,wind:8,contr:2.6,expo:.95,skyYaw:4.3}],f=[`radius`,`incl`,`roll`,`inner`,`outer`,`temp`,`gain`,`opac`,`dopp`,`beam`,`speed`,`wind`,`contr`,`expo`,`skyYaw`],p=class{constructor({entrance:e=!0,shot:t=0,onShotChange:n}={}){this.current=(t%d.length+d.length)%d.length,this.entranceTime=e?0:o,this.holdTime=0,this.transition=null,this.onShotChange=n,this.state={...d[this.current]}}get shotIndex(){return this.transition?this.transition.to:this.current}cut(e=(this.shotIndex+1)%d.length){this.entranceTime<o&&(this.entranceTime=o);let t=(e%d.length+d.length)%d.length;t!==this.shotIndex&&(this.transition={from:{...this.state},to:t,time:0},this.holdTime=0,this.onShotChange&&this.onShotChange(t))}update(e,t){let n=1,r=1;if(this.entranceTime<o)this.entranceTime=Math.min(o,this.entranceTime+e),r=u(.84,1,l(s(this.entranceTime/o))),n=c(s(this.entranceTime/2)),this.state={...d[this.current]};else if(this.transition){this.transition.time+=e;let t=s(this.transition.time/6.5),n=c(t),r=this.transition.from,i=d[this.transition.to],a={id:i.id};for(let e of f)a[e]=u(r[e],i[e],n);this.state=a,t>=1&&(this.current=this.transition.to,this.transition=null)}else this.state={...d[this.current]},this.holdTime+=e,this.holdTime>=30&&this.cut();let i=Math.sin(t*.14)*.045,a=Math.sin(t*.09+1.2)*.035,p=t*.014;return{...this.state,radius:this.state.radius*r,incl:this.state.incl+i,roll:this.state.roll+a,skyYaw:this.state.skyYaw+p,fade:n}}},m=`#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(POS[gl_VertexID], 0.0, 1.0);
}
`,h=`#version 300 es
precision highp float;

uniform vec2  uRes;
uniform float uTime;
uniform float uRadius;
uniform float uIncl;
uniform float uRoll;
uniform float uInner;
uniform float uOuter;
uniform float uTemp;
uniform float uGain;
uniform float uOpac;
uniform float uDopp;
uniform float uBeam;
uniform float uSpeed;
uniform float uWind;
uniform float uContr;
uniform float uExpo;
uniform float uSkyYaw;
uniform float uFade;

out vec4 fragColor;

#define B_CRIT 2.5980762
#define N_STEPS 76

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x),
        mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x),
        mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z
  );
}

float fbm3(vec3 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise3(p);
    p = p * 2.04 + vec3(13.7, 29.1, 7.3);
    a *= 0.5;
  }
  return s;
}

float vnoiseWrapY(vec2 p, float perY) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float y0 = mod(i.y, perY), y1 = mod(i.y + 1.0, perY);
  return mix(
    mix(hash21(vec2(i.x, y0)), hash21(vec2(i.x + 1.0, y0)), f.x),
    mix(hash21(vec2(i.x, y1)), hash21(vec2(i.x + 1.0, y1)), f.x),
    f.y
  );
}

vec2 rot(vec2 v, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
}

vec3 blackbody(float T) {
  float t = clamp(T, 1200.0, 40000.0) / 100.0;
  float r = t <= 66.0 ? 1.0 : clamp(1.292936 * pow(t - 60.0, -0.1332047), 0.0, 1.0);
  float g = t <= 66.0 ? clamp(0.3900816 * log(t) - 0.6318414, 0.0, 1.0)
                      : clamp(1.1298909 * pow(t - 60.0, -0.0755148), 0.0, 1.0);
  float b = t >= 66.0 ? 1.0 : (t <= 19.0 ? 0.0 : clamp(0.5432068 * log(t - 10.0) - 1.1962540, 0.0, 1.0));
  return vec3(r, g, b);
}

vec3 starLayer(vec2 sph, float scale, float thresh, float size) {
  vec2 g = sph * scale;
  vec2 id = floor(g);
  float h = hash21(id);
  if (h < thresh) return vec3(0.0);
  vec2 f = fract(g) - 0.5;
  vec2 off = (vec2(hash21(id + 17.3), hash21(id + 31.7)) - 0.5) * 0.7;
  float dist = length(f - off);
  float spark = smoothstep(size, 0.0, dist);
  float core = smoothstep(size * 0.35, 0.0, dist);
  float tw = 0.80 + 0.20 * sin(uTime * (0.6 + 1.8 * hash21(id + 5.1)) + 50.0 * h);
  vec3 tint = mix(vec3(1.0, 0.78, 0.52), vec3(0.70, 0.84, 1.0), hash21(id + 2.9));
  float mag = (h - thresh) / (1.0 - thresh);
  return tint * (spark * 0.25 + core * 1.15) * tw * (0.25 + 1.1 * mag * mag);
}

// Deep-space cosmos sampled along the gravitationally bent ray (zero seam across screen)
vec3 deepSpace(vec3 dir) {
  vec3 d = normalize(dir);
  d.xz = rot(d.xz, uSkyYaw);
  d.xy = rot(d.xy, 0.24);

  vec2 sph = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));

  // Subtle galactic Milky Way plane & dark cosmic dust lanes
  float band = exp(-pow(d.y * 3.4 + 0.22 * sin(sph.x * 2.0), 2.0));
  float n1 = fbm3(d * 3.6 + vec3(1.4, -0.8, 2.1));
  float n2 = fbm3(d * 8.2 - vec3(4.2, 1.9, -2.5));
  float dust = smoothstep(0.45, 0.72, n2);

  vec3 spaceBase = vec3(0.0018, 0.0024, 0.0052);
  vec3 warmCloud = vec3(0.048, 0.026, 0.015) * band * smoothstep(0.38, 0.82, n1) * (1.0 - 0.65 * dust);
  vec3 coolCloud = vec3(0.012, 0.022, 0.048) * (0.25 + 0.75 * band) * smoothstep(0.44, 0.86, n2);
  vec3 col = spaceBase + warmCloud + coolCloud;

  col += starLayer(sph, 46.0, 0.935, 0.085) * 0.95;
  col += starLayer(sph + vec2(1.7, 0.9), 96.0, 0.952, 0.10) * 0.62;
  col += starLayer(sph + vec2(3.1, -1.3), 165.0, 0.965, 0.12) * (0.25 + 0.50 * band);
  return col;
}

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;

  vec2 center = vec2(0.50, 0.515);
  vec2 p = (uv - center) * vec2(aspect, 1.0);

  float rin = max(uInner, 1.6);
  float rout = max(uOuter, rin + 0.5);
  float W = B_CRIT / max(uRadius, 1e-4);
  vec2 pr = rot(p, uRoll) * W;
  float b = length(pr);

  // Unified geodesic tracing across the entire screen so there is never a boundary seam
  float Z0 = max(22.0, rout + 9.0);
  vec3 x = vec3(pr, Z0);
  vec3 v = vec3(0.0, 0.0, -1.0);
  float h2 = dot(pr, pr);

  float ci = cos(uIncl), si = sin(uIncl);
  vec3 n = vec3(0.0, si, ci);
  vec3 e2 = vec3(0.0, ci, -si);
  float sdir = uSpeed < 0.0 ? -1.0 : 1.0;
  float spd = abs(uSpeed);

  vec3 emitc = vec3(0.0);
  float trans = 1.0;
  bool captured = false;
  float sPrev = dot(x, n);
  vec3 xPrev = x;

  for (int i = 0; i < N_STEPS; i++) {
    float r2 = dot(x, x);
    if (r2 < 1.0) { captured = true; break; }
    if (x.z < -Z0 && v.z < 0.0) break;
    if (r2 > 4.5 * Z0 * Z0) break;

    float r = sqrt(r2);
    float dt = clamp(0.13 * r, 0.025, 2.2);

    // Leapfrog (kick-drift-kick) exact Schwarzschild Binet-form geodesic
    vec3 a = -1.5 * h2 * x / (r2 * r2 * r);
    v += a * (0.5 * dt);
    x += v * dt;
    r2 = dot(x, x);
    r = sqrt(r2);
    a = -1.5 * h2 * x / (r2 * r2 * r);
    v += a * (0.5 * dt);

    // Thin relativistic Keplerian accretion disk crossing
    float s = dot(x, n);
    if (s * sPrev < 0.0 && trans > 0.015) {
      float tc = sPrev / (sPrev - s);
      vec3 xc = mix(xPrev, x, tc);
      float rc = length(xc);
      if (rc > rin && rc < rout) {
        float radialFade = smoothstep(rin, rin * 1.28, rc)
                         * (1.0 - smoothstep(rout * 0.56, rout, rc));

        float phi = atan(dot(xc, e2), xc.x);
        float turns = phi / 6.2831853;
        float kep = pow(rin / rc, 1.5);
        float gloc = sqrt(max(1.0 - 1.5 / rc, 0.02));
        float swirl = rc * uWind * 0.13 - uTime * kep * spd * gloc * sdir;

        // Multi-octave filamentary spiral plasma rings
        float f1 = vnoiseWrapY(vec2(rc * 3.1, turns * 19.0 + swirl * 3.0), 19.0);
        float f2 = vnoiseWrapY(vec2(rc * 1.2, turns * 9.0  + swirl * 1.5 + 7.0), 9.0);
        float f3 = vnoiseWrapY(vec2(rc * 6.4, turns * 31.0 + swirl * 4.5 + 2.3), 31.0);
        float rings = 0.65 + 0.35 * sin(rc * 5.2 + f2 * 3.2);
        float fil = f1 * 0.52 + f2 * 0.30 + f3 * 0.18;
        float streaks = (0.14 + uContr * pow(fil, 2.3)) * rings;

        // Relativistic Doppler shift & beaming
        vec3 gasdir = normalize(cross(n, xc)) * sdir;
        float beta = clamp(inversesqrt(max(2.0 * (rc - 1.0), 0.2)), 0.0, 0.99);
        float g = gloc / max(1.0 + beta * dot(gasdir, normalize(v)), 0.08);
        g = mix(1.0, g, uDopp);

        // Shakura-Sunyaev temperature profile -> blackbody color
        float xpr = max(1.0 - sqrt(rin / rc), 0.0);
        float tprof = pow(rin / rc, 0.78) * pow(xpr, 0.25) / 0.488;
        vec3 cbb = pow(max(blackbody(uTemp * tprof * g), vec3(0.0)), vec3(1.28));
        float boost = pow(g, uBeam);

        float density = radialFade * streaks;
        float heat = pow(max(tprof, 0.0), 2.15);
        emitc += trans * cbb * (uGain * 1.45 * density * heat * boost);
        trans *= 1.0 - clamp(uOpac * density * 0.85, 0.0, 1.0);
      }
    }
    sPrev = s;
    xPrev = x;
  }
  if (!captured && dot(x, x) < 4.0) captured = true;
  vec3 exitDir = normalize(v);

  // Subtle razor-sharp photon-ring & outer corona ONLY outside the pitch-black shadow
  vec3 haloTint = pow(max(blackbody(uTemp * 0.88), vec3(0.0)), vec3(1.3));
  float outerCorona = exp(-pow(max(b - B_CRIT, 0.0) / (rout * 0.45), 2.0)) * 0.065;
  float photonRim = exp(-abs(b - B_CRIT) / (B_CRIT * 0.018)) * 0.32;
  vec3 glow = captured ? vec3(0.0) : haloTint * (photonRim + outerCorona);

  // Background deep-space cosmos (pure black inside the event horizon!)
  vec3 skyDir = vec3(rot(exitDir.xy, -uRoll), exitDir.z);
  vec3 bg = captured ? vec3(0.0) : deepSpace(skyDir);

  vec3 hdr = (bg * trans + emitc + glow) * uExpo * uFade;
  vec3 col = aces(hdr);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  // Gentle vignette & 8-bit dither
  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q, q) * 0.20;
  float dith = hash21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5;
  fragColor = vec4(col + dith / 255.0, 1.0);
}
`;function g(e,t,n){let r=e.createShader(t);if(e.shaderSource(r,n),e.compileShader(r),!e.getShaderParameter(r,e.COMPILE_STATUS)){let t=e.getShaderInfoLog(r)||`shader compile failed`;throw e.deleteShader(r),Error(t)}return r}function _(){let e=new URLSearchParams(location.search),t=document.getElementById(`c`)||document.body.appendChild(document.createElement(`canvas`)),o=t.getContext(`webgl2`,{antialias:!1,alpha:!1,depth:!1,stencil:!1,powerPreference:`high-performance`});if(!o){i(`webgl_unavailable`);return}let s=!1,c=!1,l=0;t.addEventListener(`webglcontextlost`,e=>{e.preventDefault(),s=!0,l&&=(cancelAnimationFrame(l),0),i(`context_lost`)});let u=g(o,o.VERTEX_SHADER,m),f=g(o,o.FRAGMENT_SHADER,h),_=o.createProgram();if(o.attachShader(_,u),o.attachShader(_,f),o.linkProgram(_),!o.getProgramParameter(_,o.LINK_STATUS))throw Error(o.getProgramInfoLog(_)||`program link failed`);o.useProgram(_);let v=o.createVertexArray();o.bindVertexArray(v);let y=Object.fromEntries([`uRes`,`uTime`,`uRadius`,`uIncl`,`uRoll`,`uInner`,`uOuter`,`uTemp`,`uGain`,`uOpac`,`uDopp`,`uBeam`,`uSpeed`,`uWind`,`uContr`,`uExpo`,`uSkyYaw`,`uFade`].map(e=>[e,o.getUniformLocation(_,e)])),b=0,x=0;function S(){let e=Math.min(window.devicePixelRatio||1,1.5),n=Math.max(2,Math.round((t.clientWidth||window.innerWidth)*e)),r=Math.max(2,Math.round((t.clientHeight||window.innerHeight)*e));(n!==b||r!==x)&&(b=n,x=r,t.width=n,t.height=r,o.viewport(0,0,n,r))}S(),window.addEventListener(`resize`,S);let C=e.has(`shot`)?Number(e.get(`shot`))|0:0,w=new p({entrance:e.get(`entrance`)!==`off`,shot:C,onShotChange:e=>r(e)}),T=12,E=0;function D(e){S(),T+=e;let t=w.update(e,T);o.uniform2f(y.uRes,b,x),o.uniform1f(y.uTime,T),o.uniform1f(y.uRadius,t.radius),o.uniform1f(y.uIncl,t.incl),o.uniform1f(y.uRoll,t.roll),o.uniform1f(y.uInner,t.inner),o.uniform1f(y.uOuter,t.outer),o.uniform1f(y.uTemp,t.temp),o.uniform1f(y.uGain,t.gain),o.uniform1f(y.uOpac,t.opac),o.uniform1f(y.uDopp,t.dopp),o.uniform1f(y.uBeam,t.beam),o.uniform1f(y.uSpeed,t.speed),o.uniform1f(y.uWind,t.wind),o.uniform1f(y.uContr,t.contr),o.uniform1f(y.uExpo,t.expo),o.uniform1f(y.uSkyYaw,t.skyYaw),o.uniform1f(y.uFade,t.fade),o.drawArrays(o.TRIANGLES,0,3)}function O(e){if(l=0,s||c)return;l=requestAnimationFrame(O);let t=E?Math.max(0,Math.min(.08,(e-E)/1e3)):1/60;E=e,D(t)}function k(){s||c||l||(E=0,l=requestAnimationFrame(O))}function A(){l&&=(cancelAnimationFrame(l),0)}a(e=>{e.type===`pause`?(c=!0,A()):e.type===`resume`?(c=!1,k()):e.type===`camera`&&w.cut(typeof e.index==`number`?e.index:void 0)}),D(0),o.finish(),n(d.map(e=>e.id)),k()}try{_()}catch(e){console.error(e),i(`init_failed`)}})();