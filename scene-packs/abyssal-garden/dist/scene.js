(function(){var e=`kpanel-scene-pack`,t=0;function n(e){window.parent!==window&&window.parent.postMessage(e,`*`)}function r(r){let i=Math.max(t,Math.min(1,Math.round(r*100)/100));i<=t&&t>0||(t=i,n({source:e,type:`progress`,value:i}))}function i(t){n({source:e,type:`ready`,cameras:t})}function a(t){n({source:e,type:`camera`,index:t})}function o(t){n({source:e,type:`error`,reason:t})}function s(e){window.addEventListener(`message`,t=>{if(t.source!==window.parent)return;let n=t.data;n&&n.source===`kpanel-desktop`&&(n.type===`pause`||n.type===`resume`||n.type===`camera`)&&e(n)})}var c=4.6,l=e=>e<0?0:e>1?1:e,u=e=>e*e*(3-2*e),d=e=>1-(1-e)**3,f=[{id:`whale-fluke`,poseIndex:0,swayX:.75,swayY:.35,lookSway:.55},{id:`shipwreck`,poseIndex:1,swayX:.85,swayY:.4,lookSway:.7},{id:`kelp-canopy`,poseIndex:2,swayX:.7,swayY:.35,lookSway:.6},{id:`light-rays`,poseIndex:4,swayX:.8,swayY:.38,lookSway:.65},{id:`purple-grotto`,poseIndex:5,swayX:.75,swayY:.35,lookSway:.6}],p=class{constructor(e,{entrance:t=!0,shot:n=0,onShotChange:r}={}){this.poses=e,this.current=(n%f.length+f.length)%f.length,this.entranceTime=t?0:c,this.holdTime=0,this.transition=null,this.onShotChange=r}get shotIndex(){return this.transition?this.transition.to:this.current}cut(e=(this.shotIndex+1)%f.length){this.entranceTime<c&&(this.entranceTime=c);let t=(e%f.length+f.length)%f.length;t!==this.shotIndex&&(this.transition={to:t,phase:`out`,time:0},this.holdTime=0,this.onShotChange&&this.onShotChange(t))}_poseFor(e,t,n=0){let r=f[e],i=this.poses[r.poseIndex],a=i[3]-i[0];i[4]-i[1];let o=i[5]-i[2],s=Math.hypot(a,o)||1,c=a/s,l=o/s,u=-l,d=c,p=Math.sin(t*.21)*r.swayX,m=Math.sin(t*.34+.8)*r.swayY,h=Math.sin(t*.17+1.4)*r.lookSway,g=Math.cos(t*.23)*(r.lookSway*.45);return[i[0]+u*p-c*n,Math.min(-1.6,i[1]+m+n*.16),i[2]+d*p-l*n,i[3]+u*h,i[4]+g,i[5]+d*h]}update(e,t){let n=1,r=0;if(this.entranceTime<c)this.entranceTime=Math.min(c,this.entranceTime+e),r=(1-d(l(this.entranceTime/c)))*1.9,n=u(l(this.entranceTime/2));else if(this.transition){if(this.transition.time+=e,this.transition.phase===`out`){let e=l(this.transition.time/.9);n=1-u(e),r=-e*.9,e>=1&&(this.current=this.transition.to,this.transition.phase=`in`,this.transition.time=0)}else{let e=l(this.transition.time/1.3);n=u(e),r=(1-d(e))*1.3,e>=1&&(this.transition=null)}}else this.holdTime+=e,this.holdTime>=32&&this.cut();return{cam:this._poseFor(this.current,t,r),fade:n}}},m=new URLSearchParams(location.search),h=typeof matchMedia==`function`&&matchMedia(`(pointer:coarse)`).matches,g=navigator.deviceMemory,_=h?g>7?1:2:g&&g<=4?2:0;if(m.has(`lv`)){let e=Number(m.get(`lv`))|0;_=Math.max(0,Math.min(2,e))}var v=_,y=1<<v,b=v?2048:4096,x=v>1?1:4,S=v>1?256:512,C=v>1?12:34,w=m,{sin:T,cos:E,sqrt:D,min:O,max:k,abs:A,floor:j,PI:M,pow:N,atan2:ee,hypot:P,exp:te,round:F}=Math,I=M*2,L=20261110,R=()=>{L=L+1831565813|0;let e=Math.imul(L^L>>>15,1|L);return e=e+Math.imul(e^e>>>7,61|e)^e,((e^e>>>14)>>>0)/4294967296},z=(e,t)=>e+(t-e)*R(),B=e=>{L=20261110+Math.imul(e,7919)|0},V=(e,t,n)=>e<t?t:e>n?n:e,H=(e,t,n)=>e+(t-e)*n,ne=(e,t,n)=>(n=V((n-e)/(t-e),0,1),n*n*(3-2*n)),U=(e,t,n)=>{let r=Math.imul(e,374761393)+Math.imul(t,668265263)+Math.imul(n,1274126177)|0;return r=Math.imul(r^r>>>13,1274126177),((r^r>>>16)>>>0)/4294967296},re=(e,t,n)=>{let r=j(e),i=j(t),a=j(n),o=e-r,s=t-i,c=n-a;return o=o*o*(3-2*o),s=s*s*(3-2*s),c=c*c*(3-2*c),H(H(H(U(r,i,a),U(r+1,i,a),o),H(U(r,i+1,a),U(r+1,i+1,a),o),s),H(H(U(r,i,a+1),U(r+1,i,a+1),o),H(U(r,i+1,a+1),U(r+1,i+1,a+1),o),s),c)},ie=(e,t,n,r=4)=>{let i=.5,a=0;for(let o=0;o<r;o++)a+=i*re(e,t,n),e=e*2.03+17.1,t=t*2.03+31.7,n=n*2.03+5.3,i*=.5;return a/(1-2*i)},W=(e,t,n,r)=>{let i=P(e,t,n)||1,a=T(r/2)/i;return[e*a,t*a,n*a,E(r/2)]},ae=(e,t)=>[e[3]*t[0]+e[0]*t[3]+e[1]*t[2]-e[2]*t[1],e[3]*t[1]-e[0]*t[2]+e[1]*t[3]+e[2]*t[0],e[3]*t[2]+e[0]*t[1]-e[1]*t[0]+e[2]*t[3],e[3]*t[3]-e[0]*t[0]-e[1]*t[1]-e[2]*t[2]],oe=()=>{let e=[z(-1,1),z(-1,1),z(-1,1),z(-1,1)],t=P(...e)||1;return e.map(e=>e/t)},se=(e,t,n)=>{if(t<-.9999)return[1,0,0,0];let r=[n,0,-e,1+t],i=P(...r);return r.map(e=>e/i)},G=.75,ce=-192,le=-192;function K(e,t,n,r){let i=new Float32Array(1<<20),a=0,o=new Uint32Array(1<<21),s=0,c=t*n,l=new Int32Array(c),u=new Int32Array(c);for(let d=0;d<r-1;d++){for(let r=0;r<n-1;r++){let f=t*(r+n*d);for(let n=0;n<t-1;n++,f++){let p=e[f],m=e[f+1],h=e[f+t],g=e[f+t+1],_=e[f+c],v=e[f+c+1],y=e[f+c+t],b=e[f+c+t+1],x=p>0|(m>0)<<1|(h>0)<<2|(g>0)<<3|(_>0)<<4|(v>0)<<5|(y>0)<<6|(b>0)<<7;if(x===0||x===255)continue;let S=0,C=0,w=0,T=0,E;if(p>0!=m>0&&(E=p/(p-m),S+=E,T++),h>0!=g>0&&(E=h/(h-g),S+=E,C+=1,T++),_>0!=v>0&&(E=_/(_-v),S+=E,w+=1,T++),y>0!=b>0&&(E=y/(y-b),S+=E,C+=1,w+=1,T++),p>0!=h>0&&(E=p/(p-h),C+=E,T++),m>0!=g>0&&(E=m/(m-g),C+=E,S+=1,T++),_>0!=y>0&&(E=_/(_-y),C+=E,w+=1,T++),v>0!=b>0&&(E=v/(v-b),C+=E,S+=1,w+=1,T++),p>0!=_>0&&(E=p/(p-_),w+=E,T++),m>0!=v>0&&(E=m/(m-v),w+=E,S+=1,T++),h>0!=y>0&&(E=h/(h-y),w+=E,C+=1,T++),g>0!=b>0&&(E=g/(g-b),w+=E,S+=1,C+=1,T++),a*3+3>i.length){let e=new Float32Array(i.length*2);e.set(i),i=e}let D=a++;i[D*3]=n+S/T,i[D*3+1]=r+C/T,i[D*3+2]=d+w/T;let O=n+t*r;if(l[O]=D,s+18>o.length){let e=new Uint32Array(o.length*2);e.set(o),o=e}let k=p>0,A,j,M,N;m>0!==k&&r>0&&d>0&&(A=D,j=l[O-t],M=u[O-t],N=u[O],k?(o[s++]=A,o[s++]=j,o[s++]=M,o[s++]=A,o[s++]=M,o[s++]=N):(o[s++]=A,o[s++]=M,o[s++]=j,o[s++]=A,o[s++]=N,o[s++]=M)),h>0!==k&&n>0&&d>0&&(A=D,j=u[O],M=u[O-1],N=l[O-1],k?(o[s++]=A,o[s++]=j,o[s++]=M,o[s++]=A,o[s++]=M,o[s++]=N):(o[s++]=A,o[s++]=M,o[s++]=j,o[s++]=A,o[s++]=N,o[s++]=M)),_>0!==k&&n>0&&r>0&&(A=D,j=l[O-1],M=l[O-1-t],N=l[O-t],k?(o[s++]=A,o[s++]=j,o[s++]=M,o[s++]=A,o[s++]=M,o[s++]=N):(o[s++]=A,o[s++]=M,o[s++]=j,o[s++]=A,o[s++]=N,o[s++]=M))}}let r=l;l=u,u=r}return{pos:i.subarray(0,a*3),idx:o.subarray(0,s),nv:a,ni:s}}var ue=(e,t,n,r)=>(i,a,o)=>{i=V(i,0,t-1.001),a=V(a,0,n-1.001),o=V(o,0,r-1.001);let s=i|0,c=a|0,l=o|0,u=i-s,d=a-c,f=o-l,p=s+t*(c+n*l),m=t*n;return H(H(H(e[p],e[p+1],u),H(e[p+t],e[p+t+1],u),d),H(H(e[p+m],e[p+m+1],u),H(e[p+m+t],e[p+m+t+1],u),d),f)},de=class{constructor(){this.p=[],this.i=[],this.aux=[]}v(e,t,n,r=1){return this.p.push(e,t,n),this.aux.push(r),this.p.length/3-1}tri(e,t,n){this.i.push(e,t,n)}quad(e,t,n,r){this.i.push(e,t,n,e,n,r)}sweep(e,t,n,r,i=!0){let a=[];for(let o=0;o<e.length;o++){let s=e[o],c=e[k(o-1,0)],l=e[O(o+1,e.length-1)],u=l[0]-c[0],d=l[1]-c[1],f=l[2]-c[2],p=P(u,d,f)||1;u/=p,d/=p,f/=p;let m=r?r(s,o):[0,1,0],h=m[1]*f-m[2]*d,g=m[2]*u-m[0]*f,_=m[0]*d-m[1]*u,v=P(h,g,_)||1;h/=v,g/=v,_/=v;let y=d*_-f*g,b=f*h-u*_,x=u*g-d*h,S=typeof t==`function`?t(o):t,C=typeof n==`function`?n(o):n,w=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([e,t])=>[s[0]+h*e*S/2+y*t*C/2,s[1]+g*e*S/2+b*t*C/2,s[2]+_*e*S/2+x*t*C/2]),T=[];for(let e=0;e<4;e++)T.push(this.v(...w[e]),this.v(...w[(e+1)%4]));if(a.push(T),i&&(o===0||o===e.length-1)){let e=w.map(e=>this.v(...e));o===0?this.quad(e[0],e[1],e[2],e[3]):this.quad(e[3],e[2],e[1],e[0])}}for(let e=0;e<a.length-1;e++)for(let t=0;t<4;t++){let n=a[e][t*2],r=a[e][t*2+1],i=a[e+1][t*2+1],o=a[e+1][t*2];this.quad(n,o,i,r)}}tube(e,t,n=6,r=!0,i=null){let a=[],o=.31,s=.9,c=.3;for(let r=0;r<e.length;r++){let l=e[r],u=e[k(r-1,0)],d=e[O(r+1,e.length-1)],f=d[0]-u[0],p=d[1]-u[1],m=d[2]-u[2],h=P(f,p,m)||1;f/=h,p/=h,m/=h;let g=s*m-c*p,_=c*f-o*m,v=o*p-s*f,y=P(g,_,v)||1;g/=y,_/=y,v/=y,o=p*v-m*_,s=m*g-f*v,c=f*_-p*g;let b=typeof t==`function`?t(r):t,x=[];for(let t=0;t<n;t++){let a=t/n*I;x.push(this.v(l[0]+(g*E(a)+o*T(a))*b,l[1]+(_*E(a)+s*T(a))*b,l[2]+(v*E(a)+c*T(a))*b,i?i(r):O(1,.35+.65*r/(e.length-1))))}a.push(x)}for(let e=0;e<a.length-1;e++)for(let t=0;t<n;t++){let r=(t+1)%n;this.quad(a[e][t],a[e][r],a[e+1][r],a[e+1][t])}if(r){let t=e[e.length-1],r=this.v(t[0],t[1],t[2],i?i(e.length-1):1),o=a[a.length-1];for(let e=0;e<n;e++)this.tri(o[e],o[(e+1)%n],r)}}build(e){let t=this.p.length/3,n=this.p,r=this.i,i=new Float32Array(t*3);for(let e=0;e<r.length;e+=3){let t=r[e]*3,a=r[e+1]*3,o=r[e+2]*3,s=n[a]-n[t],c=n[a+1]-n[t+1],l=n[a+2]-n[t+2],u=n[o]-n[t],d=n[o+1]-n[t+1],f=n[o+2]-n[t+2],p=c*f-l*d,m=l*u-s*f,h=s*d-c*u;for(let e of[t,a,o])i[e]+=p,i[e+1]+=m,i[e+2]+=h}let a=new ArrayBuffer(t*16),o=new Float32Array(a),s=new Int8Array(a);for(let r=0;r<t;r++){let t=i[r*3],a=i[r*3+1],c=i[r*3+2];if(e){let i=e(n[r*3],n[r*3+1],n[r*3+2],t,a,c);t=i[0],a=i[1],c=i[2]}let l=P(t,a,c)||1;o[r*4]=n[r*3],o[r*4+1]=n[r*3+1],o[r*4+2]=n[r*3+2],s[r*16+12]=F(t/l*127),s[r*16+13]=F(a/l*127),s[r*16+14]=F(c/l*127),s[r*16+15]=F(V(this.aux[r],-1,1)*127)}return{vb:a,ib:new Uint32Array(r),nv:t}}};function fe(e,t){let n=new de,r=(1+D(5))/2,i=[[-1,r,0],[1,r,0],[-1,-r,0],[1,-r,0],[0,-1,r],[0,1,r],[0,-1,-r],[0,1,-r],[r,0,-1],[r,0,1],[-r,0,-1],[-r,0,1]].map(e=>{let t=P(...e);return e.map(e=>e/t)}),a=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];for(let t=0;t<e;t++){let e=new Map,t=[],n=(t,n)=>{let r=t<n?t*65536+n:n*65536+t,a=e.get(r);if(a===void 0){let o=[0,1,2].map(e=>i[t][e]+i[n][e]),s=P(...o);i.push(o.map(e=>e/s)),a=i.length-1,e.set(r,a)}return a};for(let[e,r,i]of a){let a=n(e,r),o=n(r,i),s=n(i,e);t.push([e,a,s],[r,o,a],[i,s,o],[a,o,s])}a=t}for(let e of i){let r=t?t(e[0],e[1],e[2]):e;n.v(r[0],r[1],r[2])}for(let e of a)n.tri(e[0],e[1],e[2]);return n}var pe=`
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn h31(p: vec3f) -> f32 { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn h33(p: vec3f) -> vec3f { var q = fract(p * vec3f(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yxx) * q.zyx); }
fn vn(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3f(1., 0., 0.)), u.x), mix(h31(i + vec3f(0., 1., 0.)), h31(i + vec3f(1., 1., 0.)), u.x), u.y),
             mix(mix(h31(i + vec3f(0., 0., 1.)), h31(i + vec3f(1., 0., 1.)), u.x), mix(h31(i + vec3f(0., 1., 1.)), h31(i + vec3f(1., 1., 1.)), u.x), u.y), u.z);
}
fn fbm(p: vec3f, n: i32) -> f32 {
  var a = .5; var s = 0.; var q = p;
  for (var i = 0; i < n; i++) { s += a * vn(q); q = q * 2.03 + vec3f(17.1, 31.7, 5.3); a *= .5; }
  return s / (1. - 2. * a);
}
fn wor(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); var d = 9.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { for (var z = -1; z <= 1; z++) {
    let o = vec3f(f32(x), f32(y), f32(z)); let r = o + h33(i + o) - f; d = min(d, dot(r, r));
  } } }
  return sqrt(d);
}
`,me=pe+`
struct U { n: vec4u, o: vec4f, c: vec4u };
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read_write> D: array<f32>;
@group(0) @binding(2) var<storage, read> P: array<vec4f>;
fn smax(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
fn smin(a: f32, b: f32, k: f32) -> f32 { return -smax(-a, -b, k); }
fn seg2(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn seg3(p: vec3f, a: vec3f, b: vec3f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0., 1.); return length(pa - ba * h); }
fn dens(p: vec3f) -> f32 {
  let w = vec3f(fbm(p * .04 + 11., 3), fbm(p * .04 + 47., 3), fbm(p * .04 + 83., 3)) - .5;
  let q = p + w * vec3f(15., 6., 15.);
  let g0 = -45.5 + 7. * (fbm(vec3f(q.xz * .011, 3.), 4) - .5) + 1.6 * (fbm(vec3f(q.xz * .07, 9.), 3) - .5);
  let tn = 3. * (fbm(vec3f(q.xz * .09, 2.), 3) - .5);
  var dm = -1e3; var de = 1e3;
  var k = 0u;
  for (var i = 0u; i < u.c.x; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    let yr = clamp((p.y - g0) / (b.y - g0), 0., 1.3);
    var e = seg2(q.xz, a.xy, a.zw) - b.x;
    e -= b.z * ss(.3, .92, yr) + 3. * (1. - yr) * (1. - yr) - b.w * ss(.0, .5, yr) * (1. - ss(.5, 1., yr));
    dm = smax(dm, smin(-e, b.y + tn - p.y, 3.), 2.5);
    de = min(de, e);
  }
  var clr = 0.;
  let kc = (u.c.x + u.c.y + u.c.z) * 2u;
  for (var i = 0u; i < u.c.w; i++) {
    let a = P[kc + i * 2u]; let b = P[kc + i * 2u + 1u];
    clr = max(clr, 1. - ss(0., b.y, seg2(q.xz, a.xy, a.zw) - b.x));
  }
  let rad = length(p.xz) + w.x * 14.;
  let n = fbm(vec3f(q.xz * .0125, 1.7), 4);
  let ring = ss(156., 172., rad);
  let plat = max(ss(.5, .565, n) * (1. - clr), ring);
  let th = g0 + plat * mix(26. + 17. * fbm(vec3f(q.xz * .03, 5.), 2), 60., ring);
  var d = smax(g0 + 4.5 * ss(10., 0., de) - p.y, dm, 3.);
  d = smax(d, (th - p.y) * .7, 3.);
  k = u.c.x * 2u;
  for (var i = 0u; i < u.c.y; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    var r = p + w * 3. - a.xyz;
    let cs = cos(a.w); let sn = sin(a.w);
    r = vec3f(cs * r.x + sn * r.z, r.y / b.z, -sn * r.x + cs * r.z);
    d = smax(d, b.y - length(vec2f(length(r.xy) - b.x, r.z)), 1.5);
  }
  let hg = p.y - g0;
  let rk = mix(.25, 1., ss(.5, 5., hg));
  d += rk * ((.5 - wor(p * .17 + w * 2.)) * 3.4 + (.5 - wor(p * .41 + 7.)) * 1.3 + (fbm(p * .3, 3) - .5) * 2.2);
  d += rk * 2.2 * (abs(fract(p.y * .21 + w.y * 2.2) - .5) - .25);
  for (var i = 0u; i < u.c.z; i++) {
    let a = P[k]; let b = P[k + 1u]; k += 2u;
    d = smin(d, seg3(p + w * 2., a.xyz, b.xyz) - a.w, 2.);
  }
  return min(d, 3. - p.y);
}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id >= u.n.xyz)) { return; }
  var d = dens(u.o.xyz + vec3f(id) * u.o.w);
  if (id.x == 0u || id.z == 0u || id.x == u.n.x - 1u || id.z == u.n.z - 1u || id.y == u.n.y - 1u) { d = -1.; }
  D[id.x + u.n.x * (id.y + u.n.y * id.z)] = d;
}
`,he=`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }
`,ge=pe+he+`
fn hp(p: vec2f, per: f32) -> f32 { return h31(vec3f(p - per * floor(p / per), per)); }
fn tn(p: vec2f, per: f32) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3. - 2. * f);
  return mix(mix(hp(i, per), hp(i + vec2f(1., 0.), per), u.x), mix(hp(i + vec2f(0., 1.), per), hp(i + vec2f(1., 1.), per), u.x), u.y);
}
fn tf(uv: vec2f, per: f32, n: i32) -> f32 { var a = .5; var s = 0.; var pr = per; for (var i = 0; i < n; i++) { s += a * tn(uv * pr + f32(i) * 7.3, pr); pr *= 2.; a *= .5; } return s / (1. - 2. * a); }
fn tw(p: vec2f, per: f32) -> vec3f {
  let i = floor(p); let f = fract(p); var d = vec2f(9.); var id = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) {
    let o = vec2f(f32(x), f32(y)); let c = i + o; let cw = c - per * floor(c / per);
    let hh = h33(vec3f(cw, per)); let r = o + hh.xy - f; let l = dot(r, r);
    if (l < d.x) { d.y = d.x; d.x = l; id = hh.z; } else if (l < d.y) { d.y = l; }
  } }
  return vec3f(sqrt(d), id);
}
fn H(uv: vec2f) -> f32 {
  let wq = uv + .11 * (vec2f(tf(uv, 3., 4), tf(uv + .5, 3., 4)) - .5);
  let f = tf(wq, 3., 8);
  let r1 = 1. - abs(tf(wq + 1.7, 5., 6) * 2. - 1.);
  let cr = min(abs(tf(wq + 4.1, 4., 5) * 2. - 1.) * 7., 1.);
  let cr2 = min(abs(tf(wq.yx + 2.3, 9., 4) * 2. - 1.) * 9., 1.);
  let pt = tw(wq * 29., 29.);
  let pit = (1. - ss(.0, .34, pt.x)) * step(.62, pt.z);
  return f * .50 + r1 * r1 * .24 + cr * cr2 * .26 - pit * .07;
}
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / 1024.; let e = 1. / 1024.;
  let h = H(uv);
  let gx = H(uv + vec2f(e, 0.)) - H(uv - vec2f(e, 0.)); let gy = H(uv + vec2f(0., e)) - H(uv - vec2f(0., e));
  let s = clamp(vec2f(gx, gy) * 1024. * .5 * .075, vec2f(-1.), vec2f(1.));
  return vec4f(-s * .5 + .5, h, tf(uv + 3.7, 3., 5));
}
`,_e=he+`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
fn uvOf(fc: vec4f, k: f32) -> vec2f { return fc.xy * k / vec2f(textureDimensions(t)); }
@fragment fn fsMip(@builtin(position) fc: vec4f) -> @location(0) vec4f { return textureSampleLevel(t, s, uvOf(fc, 2.), 0.); }
fn kar(c: vec3f) -> vec4f { let w = 1. / (1. + max(c.r, max(c.g, c.b))); return vec4f(c * w, w); }
@fragment fn fsDown0(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = uvOf(fc, 2.); let e = 1. / vec2f(textureDimensions(t));
  let a = kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., -1.), 0.).rgb, vec3f(24.)));
  let b = kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., -1.), 0.).rgb, vec3f(24.)));
  let c = kar(min(textureSampleLevel(t, s, uv + e * vec2f(-1., 1.), 0.).rgb, vec3f(24.)));
  let d = kar(min(textureSampleLevel(t, s, uv + e * vec2f(1., 1.), 0.).rgb, vec3f(24.)));
  let m = a + b + c + d;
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
`,ve=he+`
@group(0) @binding(0) var<uniform> tm: vec4f;
fn caus(uv: vec2f, t: f32) -> f32 {
  let p = uv * 6.2831853;
  var i = p; var c = 0.;
  for (var n = 1; n <= 5; n++) {
    let tt = t * (1. - 3.5 / f32(n));
    i = p + vec2f(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    let s = sin(i.x + tt); let k = cos(i.y + tt);
    c += abs(s * k) / (1.25 * sqrt(s * s + k * k) + 1e-4);
  }
  c = 1.17 - pow(c / 5., 1.4);
  return pow(abs(c), 8.);
}
const WK = array<vec3f, 10>(vec3f(1., 2., 1.), vec3f(-2., 1., .9), vec3f(3., 1., .6), vec3f(1., -4., .5), vec3f(4., 3., .4),
  vec3f(-3., 5., .32), vec3f(6., -2., .28), vec3f(5., 7., .2), vec3f(-8., 3., .18), vec3f(2., 11., .14));
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / ${S}.; let t = tm.x;
  let c = caus(uv, t * .45 + 23.);
  let wu = uv + .02 * vec2f(sin(6.2831853 * (uv.y * 2. + .1 * t)), cos(6.2831853 * (uv.x * 3. - .07 * t)));
  var s = vec2f(0.);
  for (var i = 0; i < 10; i++) {
    let k = WK[i];
    s += k.xy * k.z * cos(dot(k.xy, wu) * 6.2831853 + t * (.5 + .35 * sqrt(length(k.xy))) * select(-1., 1., (i & 1) == 0) + f32(i) * 1.7);
  }
  return vec4f(c, c, s * .06);
}
`,ye=`
struct G { vp: mat4x4f, sm: mat4x4f, cam: vec4f, right: vec4f, up: vec4f, fwd: vec4f, sun: vec4f, res: vec4f, mis: vec4f };
const SIG = vec3f(.058, .0235, .0195);
const KD = vec3f(.056, .0245, .0170);
const WCOL = vec3f(.16, .58, .90);
const KDZ = vec3f(.034, .023, .018);
const PCOL = vec3f(.58, .66, .98);
const SUNC = vec3f(1.7, 1.6, 1.45);
const TAU = 6.2831853;
const LOW = ${v>1};
fn sat(x: f32) -> f32 { return clamp(x, 0., 1.); }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(.06711056, .00583715)))); }
fn hs(x: f32) -> f32 { return fract(sin(x * 127.1) * 43758.5453); }
fn kd(z: f32) -> vec3f { return mix(KD, KDZ, z); }
fn sg(z: f32) -> vec3f { return mix(SIG, vec3f(.034, .026, .022), z); }
fn fin(c: vec3f) -> vec4f { return vec4f(min(max(c, vec3f(0.)), vec3f(40.)), 1.); }
const KDF = vec3f(.043, .045, .042);
fn fogIn(ro: vec3f, rd: vec3f, d: f32, z: f32, sun: vec3f) -> vec3f {
  let k = mix(KD, KDF, z);
  let a = sg(z) - k * rd.y;
  let I = (1. - exp(-a * d)) / a;
  let mu = max(dot(rd, sun), 0.);
  let m2 = mu * mu;
  return mix(WCOL, PCOL, z) * sg(z) * exp(k * ro.y) * I * (1.22 + .3 * m2 * m2);
}
`,be=ye+`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sC: sampler;
@group(0) @binding(3) var sS: sampler_comparison;
@group(0) @binding(4) var tSh: texture_depth_2d;
@group(0) @binding(5) var tW: texture_2d<f32>;
@group(0) @binding(6) var tD: texture_2d<f32>;
@group(0) @binding(7) var tV: texture_3d<f32>;
@group(0) @binding(8) var tM: texture_2d<f32>;
fn shUV(p: vec3f) -> vec3f { let s = g.sm * vec4f(p, 1.); return vec3f(s.x * .5 + .5, .5 - s.y * .5, s.z - .0007); }
fn shadow1(p: vec3f) -> f32 { let s = shUV(p); return textureSampleCompareLevel(tSh, sS, s.xy, s.z); }
fn shadow4(p: vec3f) -> f32 {
  let s = shUV(p); let e = 1.8 / ${b}.;
  return (textureSampleCompareLevel(tSh, sS, s.xy + vec2f(-e, -e), s.z) + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(e, -e), s.z)
        + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(-e, e), s.z) + textureSampleCompareLevel(tSh, sS, s.xy + vec2f(e, e), s.z)) * .25;
}
fn shadow9(p: vec3f) -> f32 {
  if (LOW) { return shadow1(p); }
  let s = shUV(p); let e = 2.1 / ${b}.; var a = 0.;
  for (var x = -1; x <= 1; x++) { for (var y = -1; y <= 1; y++) { a += textureSampleCompareLevel(tSh, sS, s.xy + vec2f(f32(x), f32(y)) * e, s.z); } }
  return a / 9.;
}
fn cuv(p: vec3f) -> vec2f { return p.xz - g.sun.xz * (p.y / g.sun.y); }
fn caus(p: vec3f, d: f32) -> vec3f {
  let q = cuv(p);
  let o = vec2f(.004, .0025);
  let a = vec3f(textureSample(tW, sR, q / 3.3 + o).r, textureSample(tW, sR, q / 3.3).r, textureSample(tW, sR, q / 3.3 - o).r);
  let b = textureSample(tW, sR, q.yx / 6.9 + .37).r;
  let c = min(pow(a, vec3f(2.3)) * 5. * (.45 + b * 1.3), vec3f(4.));
  return mix(c, vec3f(.33), ss(35., 100., d));
}
fn caus2(p: vec3f, d: f32) -> f32 {
  let q = cuv(p);
  let c = min(pow(textureSample(tW, sR, q / 4.1).r, 1.4) * 2.6 * (.45 + textureSample(tW, sR, q.yx / 6.9 + .37).r * 1.3), 2.6);
  return mix(c, .33, ss(35., 100., d));
}
fn sunE(y: f32, z: f32) -> vec3f { return SUNC * exp(kd(z) * (min(y, 0.) / g.sun.y)) * (.5 + .5 * sat(-y / 30.)); }
fn vol(p: vec3f) -> vec4f { return textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.); }
fn amb(p: vec3f, n: vec3f, sky: f32, z: f32) -> vec3f {
  let up = n.y * .5 + .5;
  return mix(vec3f(.22, .60, .80), vec3f(.34, .56, .82), z) * exp(kd(z) * min(p.y, 0.) * 1.2) * (.3 + .7 * sky) * (.24 + .76 * up * up) * 1.3 * (.55 + .45 * sat(-p.y / 30.)) + vec3f(.003, .010, .016);
}
fn zone(p: vec3f) -> f32 { return mix(g.sun.w, textureSampleLevel(tM, sC, p.xz / 384. + .5, 0.).b, .2); }
fn side(p: vec3f, n: vec3f, open: f32, z: f32) -> vec3f { return mix(WCOL, PCOL, z) * exp(kd(z) * min(p.y, 0.)) * open * (1. - abs(n.y)) * .7; }
// skylight at most 150 m along the ray: past that, terrain and the background behind it (vsB) get the same haze
fn fog(c: vec3f, wp: vec3f, z: f32) -> vec3f {
  let v = wp - g.cam.xyz; let d = length(v); let rd = v / d;
  return c * exp(-sg(z) * d) * ss(230., 185., d) + fogIn(g.cam.xyz, rd, d, z, g.sun.xyz) * (.58 + .42 * vol(g.cam.xyz + rd * min(d, 150.)).g);
}
fn qrot(q: vec4f, v: vec3f) -> vec3f { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`,xe=be+`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f, @location(4) c: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) on: vec3f,
  @location(4) @interpolate(flat) m: vec4f, @location(5) @interpolate(flat) q: vec4f, @location(6) ao: f32 };
@vertex fn vs(i: VI) -> VO {
  var o: VO;
  var sc = i.a.w;
  if (i.c.x < 1.5 && i.c.z > 1.5 && g.res.x > 0.) { sc *= 1. - ss(i.c.z * .7, i.c.z, distance(i.a.xyz, g.cam.xyz) / g.mis.z); }
  var w = i.a.xyz + qrot(i.b, i.p * sc);
  w.y += sin(g.cam.w * .3 + i.c.y * 40.) * i.c.w;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = qrot(i.b, i.n.xyz); o.op = i.p * i.a.w + i.c.y * 37.; o.on = i.n.xyz;
  o.m = i.c; o.q = i.b; o.ao = i.n.w;
  return o;
}
struct TP { h: f32, c: f32, n: vec3f };
fn tri(p: vec3f, n: vec3f, s: f32) -> TP {
  var w = pow(abs(n), vec3f(4.)); w /= (w.x + w.y + w.z);
  let x = textureSample(tD, sR, p.zy * s); let y = textureSample(tD, sR, p.xz * s); let z = textureSample(tD, sR, p.xy * s);
  var o: TP;
  o.h = x.b * w.x + y.b * w.y + z.b * w.z;
  o.c = x.a * w.x + y.a * w.y + z.a * w.z;
  let a = x.rg * 2. - 1.; let b = y.rg * 2. - 1.; let c = z.rg * 2. - 1.;
  o.n = vec3f(0., a.y, a.x) * w.x + vec3f(b.x, 0., b.y) * w.y + vec3f(c.x, c.y, 0.) * w.z;
  return o;
}
@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let mat = i32(i.m.x + .5); let sd = i.m.y; let fl_ = select(-1., 1., ff);
  let on = normalize(i.on) * fl_; let n0 = normalize(i.n) * fl_;
  let dist = length(i.wp - g.cam.xyz);
  let ts = select(1., i.m.z, mat >= 2);
  let A = tri(i.op, on, .1 * ts); let B = tri(i.op, on, .43 * ts); let C = tri(i.op, on, 1.9 * ts); let F = tri(i.op, on, 6.7 * ts); let fk = ss(10., 1.5, dist) * f32(mat <= 1);
  let Wd = textureSample(tD, sR, vec2f(i.op.x * .06, (i.op.y + i.op.z) * .7));
  let big = textureSample(tD, sR, i.op.xz * .013 + i.op.y * .021).a;
  let big2 = textureSample(tD, sR, i.op.zx * .031 + i.op.y * .043 + .37).a;
  var sgro = 0.;
  let sk = textureSample(tD, sR, vec2f((i.op.x + i.op.z) * .33, i.op.y * .035));
  let sk2 = textureSample(tD, sR, vec2f((i.op.x - i.op.z) * 1.1, i.op.y * .11));
  let gm = textureSample(tM, sC, i.wp.xz / 384. + .5);
  let ca = caus(i.wp, dist);
  let hgt = A.h * .5 + B.h * .35 + C.h * .15;
  var bump = 1.7; var gloss = .1; var alb = vec3f(0.); var emi = vec3f(0.); var vao = 1.; var flu = 0.;
  let flt = ss(.72, .93, n0.y);
  if (mat <= 1) {
    // layered rock: grey / olive / brown beds, warm encrustation patches, algae on up-facing parts
    let st = i.op.y * .55 + A.h * 1.6 + big * 5. + big2 * 3.;
    let bed = hs(floor(st)); let sf = fract(st);
    alb = mix(vec3f(.11, .12, .13), vec3f(.33, .30, .25), sat(A.c * 1.5 - .25));
    alb = mix(alb, mix(vec3f(.26, .19, .10), vec3f(.20, .22, .14), bed), ss(.42, .66, big) * .7);
    alb *= mix(.72, 1.15, bed) * (1. - .45 * ss(.12, .0, sf) * (1. - abs(on.y)));
    let enc = ss(.46, .6, big2 * .6 + B.c * .5) * ss(.3, .6, hgt);
    alb = mix(alb, mix(vec3f(.34, .07, .10), vec3f(.40, .25, .07), ss(.45, .6, A.c)) * (.5 + .8 * B.h), enc * .75);
    alb = mix(alb, vec3f(.50, .50, .46) * (.5 + .7 * C.h), ss(.60, .70, B.c * .6 + C.c * .5) * .5);
    let alg = ss(-.1, .6, n0.y) * ss(.3, .52, B.c * .55 + big * .5);
    alb = mix(alb, vec3f(.035, .14, .07), alg * .8);
    alb *= (.22 + 1.3 * hgt) * mix(1., .62 + .76 * F.h, fk);
    sgro = -ss(.14, .0, sf) * (1. - abs(on.y)) * 1.2;
    if (mat == 0) {
      alb = mix(alb, vec3f(.13, .15, .14) * (.55 + .6 * B.h), flt * gm.a * .7);
      let mg = flt * sat(gm.r * 1.5 - .45 + (B.c - .5) * 1.6) * ss(.35, .6, A.h) * ss(-34., -40., i.wp.y);
      alb = mix(alb, vec3f(.20, .02, .12) * (.4 + .9 * B.h), mg * .8);
      flu = mg * .35;
      alb = mix(alb, alb * vec3f(.85, .8, 1.4) + vec3f(.015, .0, .05), gm.b * .8);
    }
  } else if (mat == 2) {
    // whale fluke: smooth pale stone with dark streaks running along its length
    alb = mix(vec3f(.42, .47, .48), vec3f(.10, .13, .15), ss(.40, .62, sk.a * .6 + sk2.b * .5)) * (.75 + .3 * B.h);
    alb = mix(alb, vec3f(.60, .64, .62), ss(.62, .75, sk2.a) * .5);
    gloss = .9; bump = .3;
  } else if (mat == 3) {
    alb = mix(vec3f(.13, .085, .05), vec3f(.36, .25, .14), Wd.b) * (.6 + .5 * B.h);
    let pk = fract(atan2(i.op.z, 2. - i.op.y) * 7.);
    alb *= .35 + .65 * ss(0., .12, min(pk, 1. - pk));
    alb = mix(alb, vec3f(.08, .22, .16), ss(.5, .7, A.c) * .6);
    gloss = .2; bump = .7;
  } else if (mat == 4) {
    let hue = fract(sd * 7.31);
    alb = mix(vec3f(.60, .17, .08), vec3f(.64, .35, .10), fract(hue * 3.));
    if (hue > .75) { alb = vec3f(.44, .18, .42); }
    alb *= (.45 + .75 * B.h) * (.7 + .3 * C.h);
    vao = i.ao * i.ao; gloss = .2; bump = 1.4; flu = .55;
  } else {
    let hue = fract(sd * 5.73);
    alb = mix(vec3f(.80, .08, .10), vec3f(.90, .22, .40), fract(hue * 4.));
    if (hue > .7) { alb = vec3f(.88, .42, .10); }
    if (hue > .9) { alb = vec3f(.55, .22, .75); }
    alb *= (.4 + .8 * B.h) * (.5 + .9 * i.ao * i.ao);
    alb = mix(alb, vec3f(1., .75, .6), ss(.8, 1., i.ao) * .35);
    emi = alb * .01; flu = .75; gloss = .25; bump = 1.5;
  }
  let rip = select(0., flt * gm.a * cos((i.wp.x * .8 + i.wp.z * .35) * 5. + A.c * 9.) * .65, mat == 0);
  let N = normalize(qrot(i.q, normalize(on + (A.n * .85 + B.n * .65 + C.n * .45 * ss(60., 12., dist) + F.n * .5 * fk) * bump + vec3f(.8, sgro, .35) * vec3f(rip, 1., rip))));
  let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let v1 = vol(i.wp + n0 * 1.5); let v2 = vol(i.wp + n0 * 4.5);
  let ao = (sat((v1.r - .5) * 8.) * .55 + sat((v2.r - .5) * 2.7) * .45) * vao * ss(.12, .6, hgt);
  let z = zone(i.wp);
  let E = sunE(i.wp.y, z) * shadow9(i.wp + n0 * .35);
  let ndl = sat(dot(N, L));
  let am = (amb(i.wp, N, v1.g, z) + side(i.wp, N, sat((v2.r - .5) * 2.7), z)) * ao;
  let dl = E * ndl * (.10 + mix(vec3f(.33), ca, ss(.1, .45, dot(n0, L))) * 2.5);
  var c = alb * (dl + am) + emi + alb * flu * dot(dl + am, vec3f(.1, .5, .5));
  let H = normalize(V + L);
  c += E * (.25 + ca) * pow(sat(dot(N, H)), mix(10., 70., gloss)) * gloss * ndl * 1.8;
  c += (amb(i.wp, reflect(-V, N), v1.g, z) + side(i.wp, reflect(-V, N), sat((v2.r - .5) * 2.7), z)) * ao * (.08 + gloss) * .6 * pow(1. - sat(dot(N, V)), 2.5);
  return fin(fog(c, i.wp, z));
}
`,Se=be+`
override ROWS: f32 = 7.;
override FAR: f32 = 150.;
struct LI { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
struct LO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f,
  @location(3) @interpolate(flat) col: vec3f, @location(4) @interpolate(flat) pr: vec4f,
  @location(5) @interpolate(flat) sd: vec2f, @location(6) @interpolate(flat) spc: vec3f };
fn sway(p: vec2f, h: f32, t: f32) -> vec2f {
  let ph = dot(p, vec2f(.031, .017));
  let a = .024 * pow(max(h, 0.), 1.25);
  return a * (vec2f(sin(t * .5 + ph + h * .09), cos(t * .37 + ph * 1.3 + h * .07)) + .35 * vec2f(sin(t * 1.3 + ph * 3. + h * .3), cos(t * 1.1 + ph * 2. + h * .23)));
}
fn shape2(v: f32) -> f32 { return sin(3.14159 * sat(v)); }
fn pal(h: f32) -> vec3f {
  if (h < .3) { return vec3f(1., .62, .08); }
  if (h < .6) { return vec3f(.12, 1., .22); }
  if (h < .8) { return vec3f(.2, .85, 1.); }
  return vec3f(1., .3, .8);
}
@vertex fn vs(@builtin(vertex_index) vi: u32, i: LI) -> LO {
  var o: LO;
  let u = f32(vi & 1u) * 2. - 1.; let v = sin(f32(vi >> 1u) / (ROWS - 1.) * 1.5708);
  let ty = i32(i.c.x * 255. + .5); let s1 = i.c.y; let s2 = i.c.z;
  let t = g.cam.w;
  let len = i.a.w; let hA = i.b.w;
  let cy = cos(i.b.x); let sy = sin(i.b.x); let ct = cos(i.b.y); let st = sin(i.b.y);
  let d = vec3f(st * cy, ct, st * sy); let pe = vec3f(ct * cy, -st, ct * sy); let sd = vec3f(-sy, 0., cy);
  // per type: x sparkle prob, y translucency, z iridescence, w emissive
  var col = vec3f(0.); var pr = vec4f(0.); var spc = vec3f(0.); var shp = vec2f(.75, .7); var wav = 1.; var fls = 1.;
  let hsel = hs(s1 * 13.7 + s2 * 71.3);
  switch ty {
    case 0 { col = mix(vec3f(.11, .125, .022), vec3f(.04, .10, .04), s1); col = mix(col, vec3f(.25, .17, .025), step(.72, s2)); pr = vec4f(.24, .9, 0., 0.); spc = pal(hsel * .72); shp = vec2f(.5, .32); wav = 1.9; }
    case 1 { col = vec3f(.10, .11, .035); pr = vec4f(0., .2, 0., 0.); shp = vec2f(.05, .1); wav = .3; fls = .3; }
    case 2 { col = mix(vec3f(.05, .20, .16), vec3f(.12, .26, .22), s1); col = mix(col, vec3f(.30, .14, .24), step(.85, s2)); pr = vec4f(.05, 1.0, .25, 0.); spc = vec3f(.6, 1., .9); shp = vec2f(.45, .35); wav = 2.2; }
    case 3 { col = mix(vec3f(.02, .05, .065), vec3f(.05, .03, .08), s1); col = mix(col, vec3f(.09, .03, .09), step(.8, s2)); pr = vec4f(.2, .85, .55, .02); spc = mix(vec3f(.5, .35, 1.), vec3f(.2, 1., .7), step(.6, hsel)); shp = vec2f(.7, .6); wav = 2.4; }
    case 4 { col = mix(vec3f(.30, .15, .02), vec3f(.42, .25, .04), s1); pr = vec4f(.2, 1., .1, 0.); spc = vec3f(1., .85, .5); shp = vec2f(.5, .4); wav = 1.8; }
    case 5 { col = mix(vec3f(.85, .05, .40), vec3f(.60, .10, .80), step(.7, s1)); col = mix(col, vec3f(.95, .25, .55), step(.75, s2)); pr = vec4f(.22, .8, 0., .30); spc = vec3f(1., .35, .8); shp = vec2f(.6, .6); fls = 2.; }
    case 6 { col = mix(vec3f(.80, .16, .16), vec3f(.92, .36, .42), s1); pr = vec4f(.06, 1., 0., .10); spc = vec3f(1., .5, .5); shp = vec2f(.4, .3); wav = 2.; }
    default { col = mix(vec3f(.05, .40, .36), vec3f(.10, .52, .58), s1); pr = vec4f(.1, .9, .2, .04); spc = vec3f(.3, 1., .9); shp = vec2f(.6, .5); }
  }
  pr.x = step(hs(s1 * 91.7 + s2 * 37.1 + i.b.x), pr.x);
  let k = (i.c.w - .3) * 2.0 + sin(t * (.8 + s1) * fls + s2 * 40. + hA * .25) * .10 * fls;
  let wph = v * (3. + 5. * s2) + s1 * 30. + t * 1.1;
  let wv = sin(wph) * .12 * wav;
  let kq = k * 1.7; let ka = select(kq, .06, abs(kq) < .06);
  let sK = sin(ka * v); let cK = cos(ka * v);
  let c = i.a.xyz + len * (d * (sK / ka) + pe * ((1. - cK) / ka + wv * v));
  let sl = sK + wv + cos(wph) * .10 * wav * v * (3. + 5. * s2);
  let N = normalize(pe * cK - d * sl); let T0 = normalize(d * cK + pe * sl);
  let tw = (s1 - .5) * 2.4 * v + sin(t * .9 + s2 * 20.) * .25 * v;
  let S = sd * cos(tw) + N * sin(tw); let N2 = N * cos(tw) - sd * sin(tw);
  let shape = pow(max(sin(3.14159 * pow(v, shp.x)), 0.), shp.y);
  let shp_ = g.res.x == 0.;
  let cd = distance(i.a.xyz, g.cam.xyz); let far = FAR * g.mis.z;
  let nearK = select(1. - ss(26., 40., cd), 0., shp_);
  let farK = select((1. - ss(far * .8, far, cd)) * ss(.6, 2.2, distance(c, g.cam.xyz)) * ss(len * 1.1 + .5, len * 2.2 + 1.2, distance(i.a.xyz + d * (len * .5), g.cam.xyz)), 1., shp_);
  let ruf = sin(v * 10. + s2 * 30. + t * .6) * i.b.z * .36 * u * shape2(v) * nearK;
  var p = c + S * (u * farK * select(i.b.z * .5 * shape, select(max(i.b.z * .5, .09) * shape, 0., ty == 1), shp_));
  p += N2 * ruf;
  let sw = sway(i.a.xz, hA + (p.y - i.a.y), t);
  p.x += sw.x; p.z += sw.y;
  o.cp = g.vp * vec4f(p, 1.); o.wp = p; o.n = normalize(N2 + S * u * .55 - T0 * cos(v * 10. + s2 * 30. + t * .6) * u * .7 * nearK); o.uv = vec2f(u, v);
  o.col = col; o.pr = pr; o.sd = vec2f(s1, s2); o.spc = spc;
  return o;
}
struct GO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) col: vec3f };
@vertex fn vsGl(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> GO {
  var o: GO; let q = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2. - 1.; let t = g.cam.w;
  var p = a.xyz; let sw = sway(a.xz, a.w, t); p.x += sw.x; p.z += sw.y;
  p += .1 * vec3f(sin(t * .7 + b.x * 50.), sin(t * .9 + b.x * 70.), cos(t * .8 + b.x * 90.));
  let d = length(p - g.cam.xyz);
  if (d > 120. || dot(p - g.cam.xyz, g.fwd.xyz) < -1.) { o.cp = vec4f(0., 0., 2., 1.); return o; }
  let tw = pow(.5 + .5 * sin(t * (.35 + .9 * hs(b.x)) + b.x * 100.), 4.);
  let sz = min(max(b.z, d * .0026), d * .0045);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q;
  let z = zone(p);
  let lit = .3 + 1.8 * shadow1(p) * sunE(p.y, z).g;
  let e = b.z / sz;
  o.col = pal(b.y) * (.12 + tw * 1.7) * lit * e * e * exp(-SIG.g * d) * ss(.4, 1.5, d) * 17.;
  return o;
}
@fragment fn fsGl(i: GO) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv);
  return vec4f(min(i.col * exp(-r * 7.) * (1. - ss(.7, 1., r)), vec3f(10.)), 0.);
}
@fragment fn fs(i: LO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus2(i.wp, dist);
  var n = normalize(i.n); if (!ff) { n = -n; }
  let V = normalize(g.cam.xyz - i.wp); let L = g.sun.xyz;
  let z = zone(i.wp);
  let lt = textureSample(tD, sR, vec2f(i.uv.x * .13 + i.sd.x * 3.7, i.uv.y * .8 + i.sd.y * 5.3));
  let vv = vol(i.wp + vec3f(0., .8, 0.));
  let E = sunE(i.wp.y, z) * shadow1(i.wp + L * .3);
  let ndl = dot(n, L);
  var alb = i.col * (.72 + .28 * ss(0., .25, abs(i.uv.x))) * mix(.5, 1.12, i.uv.y) * (1. - .45 * ss(30., 8., dist) * ss(.6, 1., sin(i.uv.y * 40. - abs(i.uv.x) * 7. + i.sd.x * 40.))) * (.58 + .42 * ss(0., .13, abs(i.uv.x))) * (.5 + 1.0 * lt.b) * (.65 + .7 * lt.a);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + i.sd.x * .22 + i.uv.y * .5 + .55));
  alb = mix(alb, alb * .5 + ir * vec3f(.15, .13, .30), i.pr.z * (1. - ndv) * .8);
  let tr = (max(-ndl, 0.) * .85 + .15) * i.pr.y;
  let trc = alb * mix(vec3f(1.), vec3f(1.5, 1.4, .75), sat(i.pr.y) * (1. - i.pr.z));
  let aov = sat((vv.r - .5) * 6.) * mix(.4, 1., i.uv.y);
  let am = (amb(i.wp, n, vv.g, z) + amb(i.wp, -n, vv.g, z) * i.pr.y * .55 * vec3f(1.1, 1.15, .7) + side(i.wp, n, sat((vv.r - .5) * 4.), z) * .6) * (.3 + .7 * aov);
  var c = E * (.06 + ca * 1.5) * (alb * max(ndl, 0.) + trc * tr) + alb * am;
  let H = normalize(V + L);
  c += E * (pow(sat(dot(n, H)), 40.) * (.45 + ir * i.pr.z * 2.) + pow(sat(dot(n, H)), 9.) * .07) + am * ir * i.pr.z * pow(1. - ndv, 3.) * 1.5;
  c += E * trc * i.pr.y * pow(sat(dot(-V, L)), 3.) * 1.2;
  c += alb * i.pr.w * (.5 + 3. * dot(am + E * .3, vec3f(.1, .5, .5)));
  // sparkle: whole-leaf glints that twinkle slowly
  let tw = pow(.5 + .5 * sin(g.cam.w * (.5 + i.sd.y * 1.4) + i.sd.x * 90.), 5.);
  let m = ss(.2, .0, abs(i.uv.y - (.35 + .45 * i.sd.y))) * (1. - i.uv.x * i.uv.x);
  let lit = .35 + E.g * 1.2;
  c += i.spc * i.pr.x * (.1 + tw) * m * lit * .6;
  return fin(fog(c, i.wp, z));
}
`,Ce=be+`
struct VI { @location(0) p: vec3f, @location(1) n: vec4f, @location(2) a: vec4f, @location(3) b: vec4f };
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) op: vec3f, @location(3) @interpolate(flat) sd: f32, @location(4) lt: f32 };
@vertex fn vsFish(i: VI) -> VO {
  var o: VO;
  let s = i.b.x; let h = vec3f(hs(s), hs(s + .37), hs(s + .71));
  let R = i.a.w; let t = g.cam.w;
  let ta = t * i.b.y + i.b.w * 6.3 + (h.x - .5) * (26. / R);
  let ph = i.b.w * 17.;
  let P = i.a.xyz + vec3f(R * cos(ta), 2.2 * sin(3. * ta + ph), R * .6 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 6.6 * cos(3. * ta + ph), R * .6 * cos(ta))) * sign(i.b.y);
  let S = normalize(cross(vec3f(0., 1., 0.), T)); let Up = cross(T, S);
  let off = S * ((h.y - .5) * 5. + sin(t * .6 + s * 40.) * .5) + Up * ((h.z - .5) * 3.2 + cos(t * .5 + s * 31.) * .4);
  var l = i.p * i.b.z * (.75 + .5 * h.z);
  l.z += sin(t * 9. + s * 50. + l.x * 5.) * .22 * (.25 * i.b.z - l.x);
  let w = P + off + T * l.x + Up * l.y + S * l.z;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = T * i.n.x + Up * i.n.y + S * i.n.z; o.op = i.p; o.sd = s;
  o.lt = shadow1(w);
  return o;
}
@fragment fn fsFish(i: VO) -> @location(0) vec4f {
  let n = normalize(i.n); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  var alb = mix(vec3f(.50, .68, .80), vec3f(.10, .22, .40), ss(-.05, .2, i.op.y));
  alb = mix(alb, vec3f(.95, .8, .3), step(.86, fract(i.sd * 7.7)) * .6);
  let E = sunE(i.wp.y, z) * i.lt;
  var c = alb * (E * (.25 + .75 * sat(dot(n, L))) + amb(i.wp, n, vv.g, z) * 1.3);
  c += E * pow(sat(dot(n, normalize(V + L))), 24.) * 1.6 + vec3f(.3, .6, .7) * pow(1. - sat(dot(n, V)), 3.) * .25 * vv.g;
  return fin(fog(c, i.wp, z));
}
@vertex fn vsManta(i: VI) -> VO {
  var o: VO;
  let t = g.cam.w; let R = i.a.w; let sz = i.b.z;
  let ta = t * i.b.y + i.b.x;
  let P = i.a.xyz + vec3f(R * cos(ta), 2.5 * sin(2. * ta + i.b.w), R * .75 * sin(ta));
  let T = normalize(vec3f(-R * sin(ta), 5. * cos(2. * ta + i.b.w) * 1., R * .75 * cos(ta))) * sign(i.b.y);
  var S = normalize(cross(vec3f(0., 1., 0.), T)); var Up = cross(T, S);
  let bank = -.28 * sign(i.b.y);
  let S2 = S * cos(bank) + Up * sin(bank); Up = Up * cos(bank) - S * sin(bank); S = S2;
  let u = i.n.w; let au = abs(u);
  let fp = t * 1.25 + i.b.w * 5. - au * 1.2;
  let amp = .36 * pow(au, 1.6);
  var l = i.p;
  l.y += amp * sin(fp) - .1 * sin(t * 1.25 + i.b.w * 5.);
  let tail = ss(-.5, -1.9, l.z) * step(au, .001);
  l.x += tail * sin(t * .8 + l.z * 2.) * .12;
  let sl = (.576 * pow(au, .6) * sin(fp) - .43 * pow(au, 1.6) * cos(fp)) * sign(u);
  let ln = normalize(vec3f(i.n.x - sl * i.n.y, i.n.y + sl * i.n.x, i.n.z));
  let w = P + (S * l.x + Up * l.y + T * l.z) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.wp = w; o.n = S * ln.x + Up * ln.y + T * ln.z; o.op = i.p; o.sd = i.b.w;
  o.lt = 1.;
  return o;
}
@fragment fn fsManta(i: VO) -> @location(0) vec4f {
  let dist = length(i.wp - g.cam.xyz);
  let ca = caus(i.wp, dist);
  let tx = textureSample(tD, sR, i.op.xz * .9 + i.sd);
  let n = normalize(i.n + (vec3f(tx.r, 0., tx.g) - vec3f(.5, 0., .5)) * .5); let L = g.sun.xyz; let V = normalize(g.cam.xyz - i.wp);
  let z = zone(i.wp); let vv = vol(i.wp);
  let top = ss(-.2, .25, normalize(i.n).y);
  let au = abs(i.op.x);
  let gill = ss(.25, .0, abs(au - .13) * 8.) * ss(.04, .12, i.op.z) * ss(.34, .26, i.op.z) * ss(.2, .8, sin(i.op.z * 110.));
  var belly = vec3f(.13, .17, .21) * (.6 + .6 * tx.b) * (1. - .7 * gill);
  belly = mix(belly, vec3f(.05, .08, .11), sat(ss(.45, .9, au + tx.a * .35) + ss(-.1, -.4, i.op.z + tx.b * .2) * .7));
  var back = vec3f(.04, .065, .10) + vec3f(.10, .16, .2) * ss(.5, .75, tx.a);
  back = mix(back, vec3f(.36, .46, .52), ss(.25, .0, abs(au - .26) * 3.5 + abs(i.op.z - .12) * 5.) * .8);
  var alb = mix(belly, back, top);
  let E = sunE(i.wp.y, z) * shadow4(i.wp + n * .3);
  let ndv = sat(dot(n, V));
  let ir = .5 + .5 * cos(TAU * (vec3f(0., .33, .67) + ndv * 1.1 + tx.a * 1.5 + .55));
  let fillN = vec3f(n.x, abs(n.y) * .55 + .25, n.z);
  var c = alb * (E * sat(dot(n, L)) * (.3 + ca) + amb(i.wp, fillN, vv.g, z) * 1.1 + side(i.wp, n, 1., z) * .8);
  c += ir * vec3f(.35, .16, .6) * (.07 + .22 * tx.b) * (.4 + E.g * .2 * ca.g) * (1. - top * .3);
  c += E * pow(sat(dot(n, normalize(V + L))), 30.) * .5 * (.3 + ca);
  let sky = amb(i.wp, vec3f(0., 1., 0.), vv.g, z);
  c += alb * sky * ca * .45 * (1. - top) + sky * pow(1. - ndv, 3.) * .35;
  return fin(fog(c, i.wp, z));
}
`,we=be+`
struct VO { @builtin(position) cp: vec4f, @location(0) wp: vec3f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = vec3f(g.cam.x + p.x * 900., 0., g.cam.z + p.y * 900.);
  o.cp = g.vp * vec4f(o.wp, 1.);
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let v = i.wp - g.cam.xyz; let d = length(v); let V = v / d;
  let fl = ss(260., 60., d);
  let s = (textureSample(tW, sR, i.wp.xz / 13.).ba + textureSample(tW, sR, i.wp.zx / 4.7 + .2).ba * .7 + textureSample(tW, sR, i.wp.xz / 37. + .6).ba * .8) * fl;
  let n = normalize(vec3f(-s.x * .8, -1., -s.y * .8));
  let ci = sat(dot(V, -n));
  let k = 1. - 1.769 * (1. - ci * ci);
  let win = ss(0., .22, k);
  let rr = refract(V, n, 1.33);
  let sd = max(dot(rr, g.sun.xyz), 0.);
  let fr = pow(1. - sqrt(max(k, 0.)), 5.);
  let sky = (vec3f(.30, .78, 1.) * 1.3 * clamp(1. + 3.8 * (s.x * .6 - s.y * .8), .25, 3.) + vec3f(1., .95, .85) * (pow(sd, 60.) * 1.3 + pow(sd, 500.) * 12.)) * (1. - fr);
  let z = zone(i.wp);
  let R = reflect(V, n);
  let refl = fogIn(i.wp, R, 300., z, g.sun.xyz) * 1.15;
  let c = mix(refl, sky, win);
  return fin(fog(c, i.wp, z));
}
// behind everything: where no terrain is drawn (it stops at ~240 m) the water looks as it does at that distance
@vertex fn vsB(@builtin(vertex_index) i: u32) -> VO {
  var o: VO;
  let p = vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.;
  o.wp = g.cam.xyz + g.fwd.xyz + g.right.xyz * (p.x * g.right.w) + g.up.xyz * (p.y * g.up.w);
  o.cp = vec4f(p, 1e-7, 1.);
  return o;
}
@fragment fn fsB(i: VO) -> @location(0) vec4f {
  let p = g.cam.xyz + normalize(i.wp - g.cam.xyz) * 240.;
  return fin(fog(vec3f(0.), p, zone(p)));
}
`,Te=be+`
struct VO { @builtin(position) cp: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) pr: vec4f, @location(2) wp: vec3f };
fn quad(i: u32) -> vec2f { return vec2f(f32(i & 1u), f32(i >> 1u)) * 2. - 1.; }
@vertex fn vsBub(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let life = fract(t * b.y / b.z + b.x);
  let h = life * b.z;
  var p = a.xyz + vec3f(0., h, 0.);
  let wob = b.w * (.3 + h * .035);
  p.x += sin(t * 1.7 + b.x * 50. + h * .6) * wob + sin(h * .13 + b.x * 9.) * b.w * 2.;
  p.z += cos(t * 1.3 + b.x * 33. + h * .5) * wob + cos(h * .11 + b.x * 7.) * b.w * 2.;
  let sz = a.w * (.55 + .7 * life) * ss(0., .03, life) * ss(0., -1.2, p.y);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * sz;
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  o.pr = vec4f(b.x, sz, shadow1(p), 0.);
  return o;
}
@fragment fn fsBub(i: VO) -> @location(0) vec4f {
  let t = g.cam.w;
  let an = atan2(i.uv.y, i.uv.x + 1e-4);
  let big = ss(.04, .22, i.pr.y);
  let r = length(i.uv) / (.9 + big * .05 * sin(an * 3. + t * 5. + i.pr.x * 40.) + big * .02 * sin(an * 5. - t * 7.));
  let aa = fwidth(r) * 1.5;
  let disc = 1. - ss(1. - aa, 1., r);
  let rim = ss(.55, .98, r);
  let hl = ss(.34, .0, length(i.uv - vec2f(-.36, .42))) + .5 * ss(.2, .0, length(i.uv - vec2f(.4, -.42)));
  let z = zone(i.wp);
  let E = sunE(i.wp.y, z) * (.25 + .75 * i.pr.z);
  let hi = fogIn(i.wp, vec3f(0., 1., 0.), 80., z, g.sun.xyz) * 1.5;
  let lo = fogIn(i.wp, vec3f(0., -1., 0.), 80., z, g.sun.xyz);
  var c = mix(lo, hi, ss(-.5, .8, i.uv.y + rim * .4)) * (.5 + 1.2 * rim) + E * hl * 1.6;
  var al = disc * sat(.03 + rim * rim * rim * .9 + hl);
  let v = i.wp - g.cam.xyz; let d = length(v);
  let T = exp(-SIG.g * d) * ss(1.2, 3., d);
  c = c * T + fogIn(g.cam.xyz, v / d, d, z, g.sun.xyz) * (1. - T);
  al *= mix(.35, 1., T);
  return vec4f(min(max(c * al, vec3f(0.)), vec3f(20.)), al);
}
@vertex fn vsSnow(@builtin(vertex_index) vi: u32, @location(0) a: vec4f) -> VO {
  var o: VO; let q = quad(vi); let t = g.cam.w;
  let B = 44.;
  var p = a.xyz * B + vec3f(t * .22, t * .05, t * .13) + .5 * vec3f(sin(t * .3 + a.x * 60.), sin(t * .23 + a.y * 50.), cos(t * .27 + a.z * 70.));
  p = g.cam.xyz + (fract((p - g.cam.xyz) / B + .5) - .5) * B;
  let d = length(p - g.cam.xyz);
  let sz = (.012 + .045 * a.w * a.w * a.w);
  let w = p + (g.right.xyz * q.x + g.up.xyz * q.y) * max(sz, d * .0011);
  o.cp = g.vp * vec4f(w, 1.); o.uv = q; o.wp = p;
  let fade = ss(B * .5, B * .32, d) * ss(.6, 2.5, d) * min(1., sz / (d * .0011)) * ss(-.3, -1.5, p.y);
  let tw = .6 + .4 * sin(t * (1. + a.w * 2.) + a.x * 100.);
  o.pr = vec4f(fade * tw, shadow1(p), a.w, d);
  return o;
}
@fragment fn fsSnow(i: VO) -> @location(0) vec4f {
  let r = length(i.uv);
  let m = ss(1., .2, r);
  let z = zone(i.wp);
  let c = (sunE(i.wp.y, z) * i.pr.y * .8 + amb(i.wp, vec3f(0., 1., 0.), 1., z) * .3) * mix(vec3f(1.), vec3f(.7, 1., .9), i.pr.z);
  return vec4f(min(max(c * m * m * i.pr.x * exp(-SIG.g * i.pr.w), vec3f(0.)), vec3f(8.)), 0.);
}
`,Ee=ye+he+`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sR: sampler;
@group(0) @binding(2) var sS: sampler_comparison;
@group(0) @binding(3) var tSh: texture_depth_2d;
@group(0) @binding(4) var tW: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${x>1?`_multisampled`:``}_2d;
@group(0) @binding(6) var tV: texture_3d<f32>;
@group(0) @binding(7) var sC: sampler;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let dp = textureLoad(tDp, vec2i(fc.xy) * 2, 0);
  let uv = fc.xy * 2. * g.res.zw;
  let nd = vec2f(uv.x * 2. - 1., 1. - uv.y * 2.);
  let rv = g.fwd.xyz + g.right.xyz * (nd.x * g.right.w) + g.up.xyz * (nd.y * g.up.w);
  let rl = length(rv); let rd = rv / rl;
  let zl = g.fwd.w / max(dp, 1e-6);
  var tm = min(zl * rl, 120.);
  if (rd.y > 1e-4) { tm = min(tm, -g.cam.y / rd.y); }
  let ro = g.cam.xyz; let sx = g.sun.xyz; let k = kd(g.sun.w); let sgz = sg(g.sun.w);
  let dt = tm / ${C}.;
  let j = ign(fc.xy);
  var acc = vec3f(0.);
  for (var n = 0; n < ${C}; n++) {
    let t = (f32(n) + j) * dt;
    let p = ro + rd * t;
    let s = g.sm * vec4f(p, 1.);
    let vis = textureSampleCompareLevel(tSh, sS, vec2f(s.x * .5 + .5, .5 - s.y * .5), s.z - .0006);
    let q = p.xz - sx.xz * (p.y / sx.y);
    let pat = ss(.3, .7, textureSampleLevel(tW, sR, q / 27., 2.5).r) * ss(.15, .6, textureSampleLevel(tW, sR, q.yx / 11. + .3, 2.).r);
    let o = textureSampleLevel(tV, sC, (p - vec3f(-192., -56., -192.)) / vec3f(384., 60., 384.), 0.).r;
    let mist = sat(1. - (o - .5) * 3.4);
    acc += exp(-sgz * t + k * (p.y / sx.y)) * (vis * (.012 + pat * 6.) * (1. + 1.2 * mist * mist));
  }
  let mu = max(dot(rd, sx), 0.);
  let ph = mix(.2 + 2.0 * mu * mu * mu, .8, g.sun.w);
  let wc = mix(WCOL + vec3f(.04, .07, .05), PCOL + vec3f(.28, .16, .12), g.sun.w);
  return vec4f(min(acc * dt * sgz * wc * SUNC * ph * g.mis.y * (1. - .55 * g.sun.w), vec3f(20.)), zl);
}
`,De=he+`
@group(0) @binding(0) var tR: texture_2d<f32>;
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let p = vec2i(fc.xy); let mx = vec2i(textureDimensions(tR)) - 1;
  let c = textureLoad(tR, p, 0);
  var acc = vec3f(0.); var ws = 0.;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let r = textureLoad(tR, clamp(p + vec2i(x, y) , vec2i(0), mx), 0);
    let w = 1. / (.03 + abs(r.a - c.a) / c.a);
    acc += r.rgb * w; ws += w;
  } }
  return vec4f(acc / ws, c.a);
}
`,Oe=ye+he+`
@group(0) @binding(0) var<uniform> g: G;
@group(0) @binding(1) var sC: sampler;
@group(0) @binding(2) var tS: texture_2d<f32>;
@group(0) @binding(3) var tR: texture_2d<f32>;
@group(0) @binding(4) var tB: texture_2d<f32>;
@group(0) @binding(5) var tDp: texture_depth${x>1?`_multisampled`:``}_2d;
fn tmap(x: vec3f) -> vec3f { return sat3((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)); }
fn sat3(x: vec3f) -> vec3f { return clamp(x, vec3f(0.), vec3f(1.)); }
@fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let px = vec2i(fc.xy);
  let uv = fc.xy * g.res.zw;
  let zf = g.fwd.w / max(textureLoad(tDp, px, 0), 1e-6);
  // depth-aware upsample of the half-res shafts
  let h = fc.xy * .5 - .5; let b = floor(h); let f = h - b; let bi = vec2i(b);
  let mx = vec2i(textureDimensions(tR)) - 1;
  var acc = vec3f(0.); var ws = 0.;
  for (var k = 0; k < 4; k++) {
    let o = vec2i(k & 1, k >> 1);
    let r = textureLoad(tR, clamp(bi + o, vec2i(0), mx), 0);
    let bw = mix(1. - f.x, f.x, f32(o.x)) * mix(1. - f.y, f.y, f32(o.y));
    let w = (bw + .02) / (.02 + abs(r.a - zf) / zf);
    acc += r.rgb * w; ws += w;
  }
  var c = textureLoad(tS, px, 0).rgb + acc / ws;
  let bl = textureSampleLevel(tB, sC, uv, 0.).rgb;
  c = mix(c, bl, .06) + bl * .03;
  c *= g.mis.x;
  let q = uv - .5;
  c *= 1. - dot(q, q) * .55;
  c = tmap(c);
  let l0 = dot(c, vec3f(.2126, .7152, .0722));
  let l = mix(l0, l0 * l0 * (3. - 2. * l0), .55);
  c *= l / max(l0, 1e-4);
  c = mix(c, vec3f(l), ss(.55, 1., l) * .1);
  c = mix(vec3f(l), c, .93) + vec3f(.008, .002, 0.);
  c = pow(max(c, vec3f(0.)), vec3f(1. / 2.2));
  let n = ign(fc.xy) + ign(fc.xy + 37.) - 1.;
  return vec4f(c + n / 255., 1.);
}
`,ke=[[-37,-42,-33,-22,9,-7,3.5,2],[-29,-15,-33,5,12,-14,3,2],[-36,11,-30,27,9,-5,4,2],[30,-45,35,-27,9,-9,4,2],[37,-20,31,-3,11,-16,3,2],[32,5,35,9,7,-8,4,2],[19,-15,19,-15,4.4,-6,2,1.5],[6,-88,6,-88,10,-34,0,0],[0,-106,0,-106,8,3,2,2],[44,6,47,-8,7,-17,3,1],[33,29,37,12,9,-19,-6.5,0],[74,14,74,14,8,-15,3,1],[-84,-34,-80,-12,10,-7,6,2],[-78,-6,-83,12,12,-13,5,2],[-82,18,-79,32,9,-8,6,2],[-17,62,-19,78,10,-6,9,3],[-21,84,-18,100,11,-9,8,3],[22,67,24,80,7,-11,6,2],[-16,122,34,122,9,-27,3,2]],Ae=[[-23,-9.5,-16,.3,4.2,1.4,1.2],[0,-45,-34,1.57,14,2.7,1.2],[-40,-45,44,1.57,10,2.2,1.3]],je=[[19,-21,-23,2.5,19,-21,-7],[9,-37,108,4.2,9,-34,136]],Me=[[0,-45,0,35,22,10],[0,-86,0,-86,46,12],[42,24,74,6,22,10],[72,-26,72,-26,26,10],[-60,-36,-60,36,13,8],[-60,42,-18,46,12,8],[4,58,8,100,24,10],[-34,-74,-56,-46,11,8]],Ne=[6,84],Pe=(e,t)=>ne(44,26,P(e-Ne[0],t-Ne[1])),Fe=[[14,6,13],[-4,20,9],[6,84,30],[-58,8,10],[50,30,12],[8,-70,10],[-12,-98,9],[-36,44,9],[-46,-60,9],[24,42,8],[-56,26,9],[-44,38,8],[-10,44,8],[12,24,8],[-50,-45,8]],Ie=(e,t)=>{let n=ne(.54,.66,ie(e*.03,7,t*.03,3))*.9;for(let r of Fe)n=k(n,ne(r[2],r[2]*.45,P(e-r[0],t-r[1])));return n*ne(.3,.55,ie(e*.17,1,t*.17,2)+n*.25)};function Le(){let e=[];for(let t of ke)e.push(t[0],t[1],t[2],t[3],t[4],t[5],t[6],t[7]);for(let t of Ae)e.push(t[0],t[1],t[2],t[3],t[4],t[5],t[6],0);for(let t of je)e.push(t[0],t[1],t[2],t[3],t[4],t[5],t[6],0);for(let t of Me)e.push(t[0],t[1],t[2],t[3],t[4],t[5],0,0);return new Float32Array(e)}function Re(e){let t=K(e,512,80,512),n=t.nv,r=t.pos,i=ue(e,512,80,512),a=new ArrayBuffer(n*16),o=new Float32Array(a),s=new Int8Array(a),c=new Float32Array(n*3),l=new Float32Array(n*3);for(let e=0;e<n;e++){let t=r[e*3],n=r[e*3+1],a=r[e*3+2],u=.8,d=i(t-u,n,a)-i(t+u,n,a),f=i(t,n-u,a)-i(t,n+u,a),p=i(t,n,a-u)-i(t,n,a+u),m=P(d,f,p)||1;d/=m,f/=m,p/=m;let h=ce+t*G,g=-56+n*G,_=le+a*G;c[e*3]=o[e*4]=h,c[e*3+1]=o[e*4+1]=g,c[e*3+2]=o[e*4+2]=_,l[e*3]=d,l[e*3+1]=f,l[e*3+2]=p,s[e*16+12]=F(d*127),s[e*16+13]=F(f*127),s[e*16+14]=F(p*127),s[e*16+15]=127}let u=t.ni/6,d=new Uint8Array(u),f=new Uint32Array(257),p=new Float32Array(256).fill(1e9),m=new Float32Array(256).fill(-1e9);for(let e=0;e<u;e++){let n=t.idx[e*6]*3,r=V(j((c[n]-ce)/24),0,15)+16*V(j((c[n+2]-le)/24),0,15);d[e]=r,f[r+1]++;for(let n=0;n<6;n++){let i=c[t.idx[e*6+n]*3+1];i<p[r]&&(p[r]=i),i>m[r]&&(m[r]=i)}}for(let e=0;e<256;e++)f[e+1]+=f[e];let h=new Uint32Array(t.ni),g=f.slice();for(let e=0;e<u;e++){let n=g[d[e]]++*6;for(let r=0;r<6;r++)h[n+r]=t.idx[e*6+r]}return{vb:a,ib:h,nv:n,wp:c,wn:l,smp:i,start:f,lo:p,hi:m}}function ze(e,t,n,r){let i=(e,t,n)=>e+512*(t+80*n),a=t.smp,o=(e,t,n)=>a((e-ce)/G,(t- -56)/G,(n-le)/G),s=(e,t)=>V(j((e-ce)/24),0,15)+16*V(j((t-le)/24),0,15),c=Array.from({length:256},()=>[]),l=Array.from({length:256},()=>[]),u=0,d=(e,t,n,r,i,a,o,c,l,d,f,p,m)=>{d!==1&&u++%y||e[s(t,r)].push(t,n,r,i,a,o,d===1?c:c*(1+v/2),l,d,f,p,m)},f=(...e)=>{u++%y||_.push(...e)},p=[],m=Array.from({length:6},()=>Array.from({length:256},()=>[])),h=(e,t,n,r,i,a,o,c,l=1,u=0)=>{(e>3&&e<10?m[e-4][s(t,r)]:p[e]||=[]).push(t,n,r,i,a[0],a[1],a[2],a[3],o,c,l,u)},g=Array.from({length:7},()=>Array.from({length:256},()=>[])),_=[],b=(e,t,n)=>{let i=r[e],a=i[3]-i[0],o=i[5]-i[2],s=P(a,o);return a/=s,o/=s,[i[0]+a*t-o*n,i[2]+o*t+a*n]},x=[],S=new Float32Array(2621440),C=[],w=(t,n)=>{let r=V(F((t-ce)/G),1,510),a=V(F((n-le)/G),1,510);C.length=0;let o=3;for(let t=78;t>=0;t--){let n=e[i(r,t,a)],s=e[i(r,t+1,a)];if(s<=0&&n>0){let e=-56+(t+n/(n-s))*G;C.push(e,O(o,0)-e)}else s>0&&n<=0&&(o=-56+(t+.5)*G)}return C},te=(e,t,n)=>{let r=.6,i=o(e-r,t,n)-o(e+r,t,n),a=o(e,t-r,n)-o(e,t+r,n),s=o(e,t,n-r)-o(e,t,n+r),c=P(i,a,s)||1;return[i/c,a/c,s/c]},L=(e,t,n,r)=>{let i=e+r[0]*2.5,a=t+r[1]*2.5,s=n+r[2]*2.5,c=o(i,a,s);if(c>0)return null;for(let e=0;e<24;e++){let e=i-r[0]*.25,t=a-r[1]*.25,n=s-r[2]*.25,l=o(e,t,n);if(l>0){let r=c/(c-l),o=[H(i,e,r),H(a,t,r),H(s,n,r)];return o.concat(te(o[0],o[1],o[2]))}i=e,a=t,s=n,c=l}return null},U=()=>(R()*t.nv|0)*3,re=e=>{let t=A(e[1])<.9?[e[2],0,-e[0]]:[1,0,0],n=P(...t);return t=t.map(e=>e/n),[t,[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]]]},K=(e,t,r,i)=>{for(let a of n)if(P(e-a[0],r-a[2])<i&&t<a[1]+3&&t>a[1]-13)return!0;return!1},ue=(e,t,n=3)=>{for(let i of r)if(P(e-i[0],t-i[2])<n)return!0;return!1},de=(e,t,n,r,i,a=1)=>{let o=2+(R()<.6)+(R()<.3),s=R()*I,l=z(.1,.28),u=z(.2,.55),p=z(.75,1.25),m=R()*I,h=z(0,.11),g=z(.55,1.3)*a,_=(t,i)=>{let a=s+t*I/o+i*l,c=u*(1-.6*i/r),d=h*i*i/r;return[e+E(a)*c+E(m)*d,n+T(a)*c+T(m)*d,a]};for(let e=0;e<o;e++)for(let n=0;n<r-1;n+=1.7){let r=_(e,n);d(c,r[0],t+n,r[1],2.1,r[2]+M/2,.1,.17,n,1,R(),R(),.3)}let v=j(r*30*g);for(let e=0;e<v;e++){let e=N(R(),.9),n=e*r,a=_(R()*o|0,n),s=((.55+.75*R()*R())*(1-.5*e*e)*p+.25)*(i===1?1.25:1.15),l=H(z(.4,1),z(.15,.45),e),u=i===1?R()<.8?3:4:i===2&&R()<.5?4:0;d(c,a[0],t+n,a[1],s,R()*I,l,s*(i===1?z(.09,.13):z(.15,.21))+.03,n,u,R(),R(),z(.38,.95))}for(let a=j(r*(i===1?16:13));a>0;a--){let a=R()*r,o=R()*I,s=z(.15,.8)*(1-.5*a/r),c=h*a*a/r;f(e+E(o)*s+E(m)*c,t+a,n+T(o)*s+T(m)*c,a,R(),i===1?R():R()*.6,z(.018,.05),0)}let y=F((e-ce)/G/2),b=F((n-le)/G/2);for(let e=j((t- -56)/G/2);e<=j((t+r- -56)/G/2);e++)e>=0&&e<40&&y>0&&y<255&&b>0&&b<255&&(S[y+256*(e+40*b)]+=.17)},fe=[[-32,-5,13,.85],[0,-86,46,1],[72,-26,27,.9],[-60,-4,11,.8],[0,-36,12,.55],[-17,-8,6,.8],[15,-8,6,.8],[-4,120,20,.4],[-45,-63,15,.9],[62,-26,12,.9],[-100,70,30,.8],[100,60,30,.8],[-95,-90,32,.8],[105,-85,30,.7]],pe=[[-5,-106.5,8],[4.6,-109.4,10],[14.2,-112.3,12],[-26,-100,6],[-20.5,-101.7,4.5],[-14.8,-104.5,6],[-7.5,-107.8,7],[4,112,11],[2,4,15],[42,22,12],[6,78,19],[-58,-16,8],[9,-66,9],[8,-76,8]],me=(e,t)=>{for(let n of pe)if(P(e-n[0],t-n[1])<n[2])return 0;let n=ne(.52,.64,ie(e*.022,4,t*.022,3))*.5;for(let r of fe)n=k(n,r[3]*ne(r[2],r[2]*.75,P(e-r[0],t-r[1])));return n},he=new Set;B(1);let ge=(e,t,r,i,a=1)=>{let o=j(e/2.3)*4096+j(t/2.3);if(he.has(o))return;let s=w(e,t),c=[];for(let e=0;e<s.length;e+=2)s[e+1]>9&&c.push(e);if(!c.length)return;let l=c[R()*c.length|0],u=s[l];te(e,u,t)[1]<.55||(i||!n.some(n=>P(e-n[0],t-n[2])<5))&&(he.add(o),de(e,u-.3,t,O(s[l+1]-z(.8,5),i?z(30,42):z(15,40)),r,a))};for(let e of[[...b(0,11,-8.5),0],[...b(0,16,-10.5),0],[...b(0,21,-9),0],[...b(0,9,7),0],[...b(0,14,9.5),0],[...b(0,19,8),0],[...b(0,26,6),0],[...b(5,6.5,5.2),1],[...b(5,12,7),1],[...b(5,15,-8),0],[...b(5,22,-5),1],[...b(3,12,-5.5),0],[...b(3,16,5.5),0],[...b(3,20,-4.5),0],[...b(3,25,6),0],[...b(3,13,8),0],[...b(3,30,-7),0],[24,62,1],[-6,96,1],[20,96,2],[-10,70,0],[16,52,1],[...b(4,15,-9),0,1.2],[...b(4,19,-13),0,1.2],[...b(4,23,-8.5),0,1.2],[...b(4,25,-15),0,1.2],[...b(4,25,.5),2,1.2],[...b(4,27,-3),2,1.2],[...b(4,28,3.5),2,1.2],[...b(4,31,0),0,1.3],[...b(4,33,-5),0,1.3],[...b(4,33,5),0,1.3],[...b(4,21,9),0,1.2],[...b(4,27,11),0,1.2],[...b(2,6.5,-5.5),0,1.5],[...b(2,9.5,-8),0,1.3],[...b(2,8,6),0,1.4],[...b(2,12,3.6),0,1.3],[...b(2,17,-2.5),0,1.2],[...b(2,21,4),0,1.2],[...b(2,12,-4.5),2,1.2],[...b(2,27,-9),0,1.2],[...b(2,30,8.5),0,1.2],[...b(2,37,-3),0,1.1],[...b(2,13.5,6.5),0,1.3],[...b(2,14.5,-7),0,1.3],[...b(2,6.5,6.5),0,1.3],[...b(2,9,-8),2,1.3]])ge(e[0],e[1],e[2],!0,e[3]);B(2);for(let e=0;e<15e3;e++){let e=R()*I,t=D(R())*170,n=E(e)*t,r=T(e)*t;R()<me(n,r)&&ge(n,r,Pe(n,r)>.5&&R()<.5?1:R()<.03?2:0)}let _e=(e,t,n,r,i,a,o,s,l,u,f)=>{for(let p=0;p<r;p++){let r=R()*I,p=R()*.5,m=z(a,o);d(c,e+E(r)*p,t-.15,n+T(r)*p,m,r,z(.05,u),z(s,l),f,i,R(),R(),z(.3,.8))}},ve=[[0,5,30],[42,30,24],[6,82,34],[-58,10,24],[4,-88,30],[-36,44,18],[-46,-60,20]],ye=(e,t)=>{let n=.4;for(let r of ve)n=k(n,ne(r[2],r[2]*.4,P(e-r[0],t-r[1])));return n};B(3);for(let e=0;e<4e4;e++){let e=U(),n=t.wp[e],r=t.wp[e+1],i=t.wp[e+2],a=t.wn[e+1];if(P(n,i)>172||r>-6)continue;let o=ye(n,i),s=Pe(n,i),l=R();if(!(K(n,r,i,4)||P(n+1,i-2)<9||ue(n,i,8))){if(a>.75&&l<.1*o)_e(n,r,i,8+R()*14|0,2,1,3,.13,.26,.6,2.5);else if(a>.6&&l<.1*o+.07*k(s,o*.4))_e(n,r,i,10+R()*18|0,R()<.8?3:4,.9,2.6,.14,.28,.9,1.5);else if(a<-.35&&l<.5*k(s,.2)){let e=12+R()*20|0;for(let t=0;t<e;t++)d(c,n+z(-.6,.6),r+.2,i+z(-.6,.6),z(.8,3.2),R()*I,M-z(0,.4),z(.08,.18),0,s>.3||R()<.5?6:0,R(),R(),z(.3,.6))}else if(a>-.2&&a<.8&&l<.07){let a=ee(t.wn[e+2],t.wn[e]),o=5+R()*7|0;for(let e=0;e<o;e++)d(c,n,r,i,z(.5,1.4),a+z(-.9,.9),z(.3,1.1),z(.06,.12),.5,s>.4&&R()<.6?3:0,R(),R(),z(.2,.6))}}}B(4);for(let e of Fe)for(let t=e[2]*e[2]*M*45;t>0;t--){let t=R()*I,n=D(R())*e[2],r=e[0]+E(t)*n,i=e[1]+T(t)*n;if(R()>Ie(r,i)+.12||ue(r,i))continue;let a=w(r,i);if(!a.length)continue;let o=a[a.length-2];if(te(r,o,i)[1]<.7)continue;let s=2+(R()*3|0),c=R()*I;for(let e=0;e<s;e++)d(l,r,o-.03,i,z(.08,.26),c+e*I/s+z(-.4,.4),z(.15,.85),z(.035,.07),0,5,R(),R(),z(.3,.7));if(R()<.3)for(let e=0;e<2;e++)d(l,r+z(-.2,.2),o-.04,i+z(-.2,.2),z(.2,.55),R()*I,z(.05,.6),z(.03,.06),0,7,R(),R(),z(.3,.8));R()<.3&&f(r,o+z(.08,.22),i,0,R(),.82+R()*.18,z(.01,.02),0)}B(5);for(let e=0;e<62e4;e++){let e=U();if(t.wn[e+1]<.72)continue;let n=t.wp[e]+z(-.45,.45),r=t.wp[e+2]+z(-.45,.45),i=t.wp[e+1];if(P(n,r)>170||ue(n,r))continue;let a=Ie(n,r),o=Pe(n,r),s=R();if(a>.3&&s<a*.9)for(let e=0;e<4;e++)d(l,n+z(-.1,.1),i-.05,r+z(-.1,.1),z(.12,.34),R()*I,z(.05,.75),z(.04,.08),0,5,R(),R(),z(.3,.7));else if(s<a*.9+.5*k(o,ye(n,r))*ne(.42,.6,ie(n*.09,9,r*.09,2)))for(let e=0;e<3;e++)d(l,n+z(-.1,.1),i-.05,r+z(-.1,.1),z(.25,.7),R()*I,z(.1,.8),z(.05,.1),0,7,R(),R(),z(.3,.8))}let be=[],xe=[[-58,8,30,1],[0,0,30,.7],[6,84,36,.9],[4,-88,22,.6],[44,20,24,.5]],Se=(e,t)=>{let n=.45;for(let r of xe)n=k(n,r[3]*ne(r[2],r[2]*.4,P(e-r[0],t-r[1])));return n};B(6);for(let e=0;e<13e3;e++){let e=U(),n=t.wp[e],r=t.wp[e+1],i=t.wp[e+2];if(P(n,i)>170||r>-8||t.wn[e+1]<-.15||R()>Se(n,i)||K(n,r,i,3))continue;let a=[t.wn[e],t.wn[e+1],t.wn[e+2]],[o,s]=re(a),c=t.wn[e+1]>.85||R()<.35,l=c?2+R()*5|0:3+R()*9|0,u=R();for(let e=0;e<l;e++){let e=z(-1,1)*(.5+l*.13),t=z(-1,1)*(.5+l*.13),d=L(n+o[0]*e+s[0]*t,r+o[1]*e+s[1]*t,i+o[2]*e+s[2]*t,a);if(!d)continue;let f=d[3],p=d[4]+(c?.9:1.1),m=d[5],g=P(f,p,m);f/=g,p/=g,m/=g;let _=ae(se(f,p,m),W(0,1,0,R()*I)),v=c?z(.5,1.5):z(.35,.9)*(R()<.1?1.6:1);h(c?7+(R()*3|0):4+(R()*3|0),d[0]-f*.12*v,d[1]-p*.12*v,d[2]-m*.12*v,v,_,c?5:4,Be(u+z(-.03,.03)),1,0)}!c&&R()<.3&&be.push([n+a[0],r+a[1]+.5,i+a[2]])}B(7);for(let e of[[-68,-6,9,260],[-66,6,7,160],[16,72,7,200],[-6,74,6,120],[-13,-2,6,80],[8,-88,8,160],[44,12,7,120],[-62,22,6,140],[-47,40,6,140],[-30,47,6,120],[-12,48,5,100],[14,28,6,140],[28,45,6,120],[-36,-76,6,130],[-49,-58,6,130],[-58,-38,6,120]]){let n=0;for(let r=0;r<4e5&&n<e[3];r++){let r=U(),i=t.wp[r],a=t.wp[r+1],o=t.wp[r+2];if(P(i-e[0],o-e[1])>e[2]||a>-14||t.wn[r+1]<-.1||K(i,a,o,2.2))continue;n++;let s=t.wn[r+1]>.85||R()<.3,c=t.wn[r],l=t.wn[r+1]+(s?.9:1.1),u=t.wn[r+2],d=P(c,l,u),f=s?z(.5,1.4):z(.35,.9)*(R()<.15?1.7:1);h(s?7+(R()*3|0):4+(R()*3|0),i-c/d*.1*f,a-l/d*.1*f,o-u/d*.1*f,f,ae(se(c/d,l/d,u/d),W(0,1,0,R()*I)),s?5:4,R(),1,0)}}let Ce=[[-11,-11,-105,14,5],[-56,-19,-18,18,6],[10,-13,-88,22,7],[24,-15,-24,22,7],[-18,-12,4,14,6],[30,-14,30,16,6],[36,-12,-70,22,8],[-30,-13,-84,16,7],[-58,-14,0,14,6],[19,-13,98,18,6],[62,-9,34,14,6]];B(8);for(let e=0;e<9;e++){let e=R()*I,t=z(60,150);Ce.push([E(e)*t,z(-20,-9),T(e)*t,10+R()*12|0,z(5,9)])}for(let e of Ce)for(let t=0;t<e[3];t++){let t=R()<.12?z(1.8,3.2):z(.35,1.5),n=e[0]+z(-1,1)*e[4],r=e[1]+z(-1,1)*e[4]*.6,i=e[2]+z(-1,1)*e[4];if(o(n,r,i)>-t)continue;let a=z(.12,.4),s=R();if(h(R()*4|0,n,O(r,-2-t),i,t,oe(),1,s,1,a),t>1.1)for(let e=0;e<7;e++)h(R()*4|0,n+z(-1.6,1.6)*t,O(r,-2-t)+z(-1.4,1)*t,i+z(-1.6,1.6)*t,z(.1,.35),oe(),1,s,1,a)}B(9);for(let e=0;e<2600;e++){let e=U();if(t.wn[e+1]<.7||P(t.wp[e],t.wp[e+2])>170||K(t.wp[e],t.wp[e+1],t.wp[e+2],6))continue;let n=z(.25,1.3)*(R()<.1?2:1);h(R()*4|0,t.wp[e],t.wp[e+1]+n*.2,t.wp[e+2],n,oe(),1,R(),1,0)}B(10);for(let e=0;e<6e4;e++){let e=U(),n=t.wp[e],r=t.wp[e+1],i=t.wp[e+2],a=t.wn[e+1];if(P(n,i)>172||r>-3||a>.8&&R()<.6||K(n,r,i,3.5))continue;let o=(.35+2.1*N(R(),2.6))*(a>.8?.5:1),c=oe();g[(o>1.15?3:0)+(R()*3|0)][s(n,i)].push(n-t.wn[e]*o*.3,r-a*o*.3,i-t.wn[e+2]*o*.3,o,c[0],c[1],c[2],c[3],1,R(),o>1.15?0:96,0)}B(11);for(let e=0;e<17e4;e++){let e=U(),n=t.wp[e]+z(-.4,.4),r=t.wp[e+2]+z(-.4,.4),i=t.wp[e+1];if(t.wn[e+1]<.8||P(n,r)>170||K(n,i,r,1.3))continue;let a=.05+.3*N(R(),2),o=oe();u++%y||g[6][s(n,r)].push(n,i-a*.25,r,a,o[0],o[1],o[2],o[3],1,R(),44,0)}let we=(e,t)=>{let n=w(e,t);return n.length?n[n.length-2]:-45};h(10,-5,we(-5,-4)-.6,-4,1,ae(W(0,1,0,1.2),ae(W(0,0,1,.16),W(1,0,0,-.3))),2,.3,1,0),h(11,59.5,-23,6,1,ae(W(0,1,0,-M/2),ae(W(0,0,1,-.1),W(1,0,0,.32))),3,.5,1,0),B(12);for(let e of[[7,3.2,1.3,4],[8.4,4.6,1,6],[9.6,2.6,1.5,4],[11,5,1.1,5],[8,-3.6,1.2,4],[12.5,2,1.2,6],[9,3.9,.8,4]]){let t=b(3,e[0],e[1]),n=r[3],i=(n[0]-t[0])*.07,a=(n[2]-t[1])*.07,o=P(i,1,a);h(e[3],t[0],we(t[0],t[1])-.1,t[1],e[2],se(i/o,1/o,a/o),4,R(),1,0)}for(let e=0;e<9;e++){let e=R()*I,t=-5+E(e)*z(1.2,2.6),n=-4+T(e)*z(1.5,4);h(6,t,we(t,n)+.05,n,z(.4,.9),W(0,1,0,R()*6),4,R(),1,0)}let Te=[[4,-44,-3],[4.5,-44,-3.5],[-1,-44,2],[2,-44,-1],[5.5,-44,-7],[3,-44,-9],[6,-44,-90],[8,-44,-84],[4,-44,-93],[-9,-44,3],[5,-35,-86],[9,-37,-92],[40,-44,20],[-56,-44,12],[10,-44,80],[-2,-44,30],[0,-44,-30],[12,-44,2],[6,-44,-2],[46,-44,30],[-20,-44,-103],[-52,-44,-12],[4,-44,70],[9,-44,-74],[4,-44,-78],[14,-44,26],[26,-44,40],[-45,-44,-64],[-55,-44,-40],[-58,-44,22],[-40,-44,40],[-14,-44,45],[-1,-44,-9],[-7,-44,-6]];B(13);for(let e of be)R()<.28&&Te.push(e);for(let e of Te){let t=90+R()*70|0,n=e[1]===-44?we(e[0],e[2]):e[1];for(let r=0;r<t;r++){let t=R()<.24?z(.1,.3):z(.025,.08);x.push(e[0]+z(-.3,.3),n,e[2]+z(-.3,.3),t,R(),z(1.1,2.4)*(.6+t*3),-n-.2,z(.05,.16))}}let Ee=(e,t=1,n=1)=>{let r=0,i=new Uint32Array(257);for(let n=0;n<256;n++)i[n]=r,r+=Math.ceil(e[n].length/12/t);i[256]=r;let a=new ArrayBuffer(r*36),o=new Float32Array(a),s=new Uint8Array(a),c=new Float32Array(256).fill(1e9),l=new Float32Array(256).fill(-1e9),u=0;for(let r=0;r<256;r++){let i=e[r];for(let e=0;e<i.length;e+=12*t,u++){for(let t=0;t<8;t++)o[u*9+t]=i[e+t];o[u*9+6]*=n,s[u*36+32]=i[e+8],s[u*36+33]=i[e+9]*255,s[u*36+34]=i[e+10]*255,s[u*36+35]=i[e+11]*255;let t=i[e+1],a=i[e+3];t-a<c[r]&&(c[r]=t-a),t+a>l[r]&&(l[r]=t+a)}}return{buf:a,n:r,start:i,lo:c,hi:l}},De=new Uint8Array(5242880),Oe=new Float32Array(65536).fill(1),ke=new Float32Array(65536),Ae=new Float32Array(65536);for(let t=39;t>=0;t--){for(let e=0;e<256;e++)for(let t=0;t<256;t++){let n=t+256*e;Ae[n]=(Oe[t>0?n-1:n]+2*Oe[n]+Oe[t<255?n+1:n])*.25}for(let n=0;n<256;n++)for(let r=0;r<256;r++){let a=r+256*n,o=(Ae[n>0?a-256:a]+2*Ae[a]+Ae[n<255?a+256:a])*.25,s=i(r*2,t*2,n*2),c=(e[s]+e[s+1]+e[s+512]+e[s+512+1]+e[s+40960]+e[s+40960+1]+e[s+40960+512]+e[s+40960+512+1])*.125,l=r+256*(t+40*n),u=o*V(.5-c/1.5,0,1)*(1-O(S[l],.5));ke[a]=u,De[l*2]=V(.5-c/12,0,1)*255,De[l*2+1]=O(1,o)*255}let n=Oe;Oe=ke,ke=n}let je=new Uint8Array(1048576);for(let e=0;e<512;e++)for(let t=0;t<512;t++){let n=(t+.5)/512*384-192,r=(e+.5)/512*384-192,i=(t+512*e)*4;je[i]=Ie(n,r)*255,je[i+2]=Pe(n,r)*255,je[i+3]=ne(.42,.6,ie(n*.04,3,r*.04,3))*255}let Me=[];B(14);for(let e of[[-2,-36,-10,15,520,.3,1,.945],[8,-30,-70,22,420,.32,-1],[48,-30,14,18,360,.3,1],[-58,-30,-8,11,420,.28,-1,.3],[8,-36,84,16,320,.28,1],[-90,-28,-70,25,300,.3,1],[95,-30,70,25,300,.3,-1],[0,-22,20,30,380,.34,-1],[-30,-30,-100,18,300,.3,1],[16,-36,30,12,300,.3,1],[-48,-34,-58,12,300,.3,-1],[-45,-35,38,14,320,.3,1]]){let t=e[7]===void 0?R():e[7];for(let n=0;n<e[4];n++)Me.push(e[0],e[1],e[2],e[3],R(),e[6]*1.9/e[3],e[5],t)}let Ne=[];for(let e of[[1,-28,3.5,14,3.012,.085,3.6,.1],[49,-31,24.5,5,.029,-.08,3.7,.4],[0,-14,-80,34,.3,.06,5.2,.7],[-50,-18,20,26,5,-.075,3.8,.55],[10,-16,86,26,2.2,.07,4.4,.85],[20,-11,-20,46,4.2,-.045,5.6,.25]])Ne.push(...e);let Le=new Float32Array(36e3);for(let e=0;e<Le.length;e++)Le[e]=R();let Re={data:[],ranges:[]},ze=0;for(let e=0;e<12;e++){let t=p[e]||[];Re.ranges.push([ze,t.length/12]),ze+=t.length/12;for(let e=0;e<t.length;e++)Re.data.push(t[e])}let q=e=>{let t=0,n=new Uint32Array(257);for(let r=0;r<256;r++)n[r]=t,t+=e[r].length/12;n[256]=t;let r=new Float32Array(t*12),i=new Float32Array(256).fill(1e9),a=new Float32Array(256).fill(-1e9),o=0;for(let t=0;t<256;t++){let n=e[t];for(let e=0;e<n.length;e+=12){for(let t=0;t<12;t++)r[o++]=n[e+t];i[t]=O(i[t],n[e+1]-3),a[t]=k(a[t],n[e+1]+3)}}return{data:r,n:t,start:n,lo:i,hi:a}};return{gy:we,glints:new Float32Array(_),chunks:g.map(q),props:m.map(q),big:Ee(c),bigF:Ee(c,2,1.5),small:Ee(l),solids:{data:new Float32Array(Re.data),ranges:Re.ranges},bubbles:new Float32Array(x),volD:De,gm:je,fish:new Float32Array(Me),mantas:new Float32Array(Ne),snow:Le}}var Be=e=>e-j(e);function q(e,t=2,n=t>2){v>1&&t>1&&t--,B(100+e);let r=[];for(let e=0;e<4;e++){let t=oe();r.push([t[0],t[1],t[2],z(.8,.98)]);let n=P(t[0],t[1],t[2])||1;r[e][0]/=n,r[e][1]/=n,r[e][2]/=n}return fe(t,(t,i,a)=>{let o=1+(ie(t*1.6+e,i*1.6,a*1.6,2)-.5)*.9+(n?(ie(t*4+e,i*4,a*4,2)-.5)*.25:0),s=t*o,c=i*o*.8,l=a*o;for(let e of r){let t=s*e[0]+c*e[1]+l*e[2]-e[3];t>0&&(s-=e[0]*t,c-=e[1]*t,l-=e[2]*t)}return[s,c,l]})}function Ve(e,t,n,r=0){let i=new de,a=[];for(let[o,s,c]of e){let e=[];for(let a=0;a<t;a++){let l=a/t*I,u=o*(1+n*(ie(E(l)*1.5+s*2,s*3,T(l)*1.5,2)-.5)+.07*E(r*l+s*1.5));e.push(i.v(E(l)*u,s,T(l)*u,c))}a.push(e)}for(let e=0;e<a.length-1;e++)for(let n=0;n<t;n++){let r=(n+1)%t;i.quad(a[e][n],a[e+1][n],a[e+1][r],a[e][r])}return i}function He(e,t=v>1){B(200+e);let n=new de,r=e=>{let t=P(...e)||1;return e.map(e=>e/t)},i=(a,o,s,c,l)=>{let u=[a],d=a;for(let t=0;t<3;t++)o=r([o[0]+z(-.3,.3),o[1]+z(-.1,.3),o[2]+(e?z(-.05,.05):z(-.3,.3))]),d=[d[0]+o[0]*c/3,d[1]+o[1]*c/3,d[2]+o[2]*c/3],u.push(d);if(l||u.push([d[0]+o[0]*s*1.6,d[1]+o[1]*s*1.6,d[2]+o[2]*s*1.6]),t?n.tube(l?[u[0],u[3]]:[u[0],u[3],u[4]],e=>(e>1?s*.36:s*(1-.22*e))*1.25,3,!0,e=>V(1-(l+1-e)/5,0,1)):n.tube(u,e=>e>3?s*.36:s*(1-.22*e/3),e?5:6,!0,e=>V(1-(l+1-e/3)/5,0,1)),l>0){let t=2+(R()<.5);for(let n=0;n<t;n++)i(d,r([o[0]+z(-.8,.8),o[1]+z(-.1,.5),o[2]+(e?z(-.08,.08):z(-.8,.8))]),s*.78,c*.8,l-1)}},a=e?1:2+(R()*2|0);for(let t=0;t<a;t++)i([z(-.08,.08),0,z(-.08,.08)],r([z(-.5,.5),1,e?0:z(-.5,.5)]),e?.06:.08,e?.5:.45,3);return n}function Ue(){B(210);let e=new de;for(let t=0;t<9;t++){let t=R()*I,n=z(0,.28),r=z(.45,1.1),i=z(.07,.12),a=z(.05,.3),o=[];for(let e=0;e<=4;e++)o.push([E(t)*(n+a*e/4*r),r*e/4,T(t)*(n+a*e/4*r)]);e.tube(o,e=>i*(.8+.25*e/4),12,!1,e=>.35+.65*e/4);let s=o[4],c=e.p.length/3,l=e.v(s[0],s[1]-i*1.2,s[2],.05);for(let t=0;t<12;t++)e.tri(c-12+t,c-12+(t+1)%12,l)}return e}function We(){let e=[],t=(t,n)=>{for(let r=0;r<t.length-1;r++)e.push([...t[r],...t[r+1],n])};t([[0,-1.6,3.7,1.2],[0,1.8,2.35,.98],[0,4.6,1,.76],[0,6.9,.1,.6]],.8),t([[0,6.6,.1,.72],[1.9,7.9,0,.98],[3.9,8.8,-.1,.9],[5.7,9.8,-.25,.64],[7,11.2,-.4,.38],[7.7,12.8,-.55,.2],[7.9,14.1,-.65,.1]],.18),t([[0,6.6,.1,.72],[-1.7,8.3,.05,.96],[-3.3,9.7,-.05,.88],[-4.7,11.2,-.2,.64],[-5.6,12.9,-.4,.38],[-6,14.6,-.5,.2],[-5.9,15.9,-.6,.1]],.18);let n=(t,n,r)=>{let i=1e9;for(let a of e){let e=a[8],o=r/e,s=a[2]/e,c=a[6]/e,l=a[4]-a[0],u=a[5]-a[1],d=c-s,f=t-a[0],p=n-a[1],m=o-s,h=V((f*l+p*u+m*d)/(l*l+u*u+d*d),0,1),g=(P(f-l*h,p-u*h,m-d*h)-H(a[3],a[7],h))*e,_=.45,v=k(_-A(i-g),0)/_;i=O(i,g)-v*v*_*.25}return i},r=.09,i=-7.6,a=-2.6,o=-2.2,s=new Float32Array(3053376);for(let e=0;e<76;e++)for(let t=0;t<216;t++)for(let c=0;c<186;c++)s[c+186*(t+216*e)]=-n(i+c*r,a+t*r,o+e*r);let c=K(s,186,216,76),l=ue(s,186,216,76),u=new ArrayBuffer(c.nv*16),d=new Float32Array(u),f=new Int8Array(u);for(let e=0;e<c.nv;e++){let t=c.pos[e*3],n=c.pos[e*3+1],s=c.pos[e*3+2],u=.7,p=l(t-u,n,s)-l(t+u,n,s),m=l(t,n-u,s)-l(t,n+u,s),h=l(t,n,s-u)-l(t,n,s+u),g=P(p,m,h)||1;d[e*4]=i+t*r,d[e*4+1]=a+n*r,d[e*4+2]=o+s*r,f[e*16+12]=F(p/g*127),f[e*16+13]=F(m/g*127),f[e*16+14]=F(h/g*127),f[e*16+15]=127}return{vb:u,ib:new Uint32Array(c.idx),nv:c.nv}}function Ge(){B(220);let e=new de,t=e=>5.6*N(k(1-N(A(e/17),e<0?3.6:2.6),0),.5),n=e=>7.6*(1-.36*N(A(e/17),2.5)),r=e=>.5+(e>0?3:3.8)*N(A(e/17),2.2),i=(e,i,a=0)=>{let o=t(e)+a,s=n(e)+a,c=r(e);return[e,c-(s+c)*N(k(E(i),0),.66),o*Math.sign(i)*N(A(T(i)),.8)]},a=e=>{let t=P(e[1]+.5,e[2]*1.3)||1;return[0,(e[1]+.5)/t,e[2]*1.3/t]},o=()=>[0,1,0],s=[];for(let e=0;e<=44;e++){let t=H(-18,19.4,e/44),r=k(A(t)/17-.78,0)*4.2;s.push([t,-n(V(t,-17,17))-.3+r*r*r*4.2,0])}e.sweep(s,.55,.95,o);for(let t=-16.3;t<16.7;t+=.8){let n=R()<.1?z(-.9,-.2):-M/2,r=R()<.1?z(.2,.9):M/2,o=[];for(let e=0;e<=16;e++)o.push(i(t,H(n,r,e/16)));e.sweep(o,.24,.3,a)}let c=z(-6,2),l=R()<.5?1:-1,u=[[c,l*.8,3.2,.42],[7,-l*.95,2.4,.34],[12,l*.5,1.7,.28],[-11,-l*.55,2.1,.3]],d=(e,t)=>{for(let n of u){let r=(e-n[0])/n[2],i=(t-n[1])/n[3];if(r*r+i*i<1+.45*T(e*3.1+t*9))return!0}return!1},f=[];for(let e=-16.65;e<=16.7;e+=.85)f.push(e);for(let t=0;t<14;t++){let n=H(-1.5,1.5,t/14),r=H(-1.5,1.5,(t+1)/14),a=n+r<0?-1:1,o=a<0?r:n,s=a<0?n:r,c=null;for(let t of f){let l=[e.v(...i(t,o,.27)),e.v(...i(t,s,.14)),e.v(...i(t,o,.1)),e.v(...i(t,s,.1))];c&&!d(t-.42,(n+r)/2)&&(a>0?(e.quad(c[0],c[1],l[1],l[0]),e.quad(c[2],l[2],l[3],c[3])):(e.quad(c[0],l[0],l[1],c[1]),e.quad(c[2],c[3],l[3],l[2]))),c=l}}for(let n of[-1,1]){let a=[];for(let e=-16.4;e<=16.4;e+=1)a.push(i(e,n*M/2,.2));e.sweep(a,.3,.28,o);for(let i=0;i<3;i++){a=[];for(let e=-16.6;e<=-8.5-i;e+=.9)a.push([e,r(e)+.55+i*.86,n*(k(t(e),2.6)+.15)]);e.sweep(a,.82,.09,()=>[0,0,n])}}for(let t=-3;t<r(-17)+3;t+=.86){let n=k(1.2,2.9*ne(-4.5,1.5,t));R()<.9&&e.sweep([[-16.65,t,-n],[-16.65,t,n]],.82,.1,()=>[1,0,0])}for(let n=-15;n<15;n+=z(1.8,3.2))e.sweep([[n,r(n)-.25,-t(n)],[n,r(n)-.2,0],[n,r(n)-.25,t(n)]],.26,.26,o);for(let n=-3.9;n<=3.9;n+=.62){let i=-17+z(1,5);for(;i<13;){let a=O(i+z(3,9),13.5);if(R()<.6){let s=[];for(let e=i;e<=a;e+=1)t(e)>A(n)+.3&&s.push([e,r(e)-.05,n]);s.length>1&&e.sweep(s,.56,.07,o)}i=a+z(.5,3)}}return e.sweep([[7,-7,0],[7.1,1,0],[7.4,8,.3],[7.8,15,.8]],e=>.62-e*.1,e=>.62-e*.1,()=>[1,0,0]),e.sweep([[7.5,9.5,-5.2],[7.5,9.6,.3],[7.5,9.2,5.6]],.26,.26,o),e.sweep([[7.7,13.2,-3.2],[7.7,13.3,3.6]],.2,.2,o),e.sweep([[-3,-7,0],[-3.2,1,.2],[-3.9,6,1],[-5.2,9.5,2.6]],e=>.74-e*.1,e=>.74-e*.1,()=>[1,0,0]),e.sweep([[18.4,2.6,0],[25,5.2,.2]],.34,.34,o),e}function Ke(){let e=new de,t=[];for(let n=0;n<=72;n++){let r=n/72*2-1,i=A(r),a=.52-.74*N(i,1.35)+.07*te(-N((i-.13)/.05,2))-.05*te(-N(i/.05,2))-.08*N(i,5),o=-.5+.3*N(i,.8)+.02-.08*N(i,5);a<o+.004&&(a=o+.004);let s=.08*N(1-i,1.15)+.004+.12*te(-N(r/.2,2)),c=[];for(let t=0;t<22;t++){let n=t/22*I;c.push(e.v(r,s*T(n)*(.62+.38*E(n)),H(o,a,.5+.5*E(n)),r))}t.push(c)}for(let n=0;n<72;n++)for(let r=0;r<22;r++){let i=(r+1)%22;e.quad(t[n][r],t[n+1][r],t[n+1][i],t[n][i])}let n=[];for(let e=0;e<=8;e++)n.push([0,0,-.42-e*.19]);let r=e.p.length/3;e.tube(n,e=>.016*(1-e/9),4,!0);for(let t=r;t<e.aux.length;t++)e.aux[t]=0;for(let t of[-1,1]){let n=e.p.length/3;e.tube([[t*.12,-.02,.48],[t*.135,-.05,.6],[t*.115,-.09,.69],[t*.085,-.125,.74]],e=>.045*(1-e/4.4),6,!0);for(let r=n;r<e.aux.length;r++)e.aux[r]=t*.1}return e}function qe(){let e=new de,t=[.5,.3,.05,-.22,-.34],n=[.01,.13,.17,.09,.035],r=[.01,.05,.065,.03,.012],i=[];for(let a=0;a<5;a++){let o=[];for(let i=0;i<6;i++){let s=i/6*I;o.push(e.v(t[a],T(s)*n[a],E(s)*r[a]))}i.push(o)}for(let t=0;t<4;t++)for(let n=0;n<6;n++){let r=(n+1)%6;e.quad(i[t][n],i[t+1][n],i[t+1][r],i[t][r])}let a=e.v(-.33,0,0),o=e.v(-.56,.2,0),s=e.v(-.47,0,0),c=e.v(-.56,-.2,0);return e.tri(a,o,s),e.tri(a,s,c),e}var Je=()=>new Promise(e=>setTimeout(e,0));async function Ye(){let e=document.getElementById(`c`)||document.body.appendChild(document.createElement(`canvas`));if(!navigator.gpu){o(`webgpu_unavailable`);return}let t=await navigator.gpu.requestAdapter({powerPreference:`high-performance`}).catch(()=>null)||await navigator.gpu.requestAdapter().catch(()=>null);if(!t){o(`webgpu_unavailable`);return}let n=t.features.has(`timestamp-query`),c=await t.requestDevice({requiredFeatures:n?[`timestamp-query`]:[]}),l=!1,u=!1,d=0;c.lost.then(e=>{e.reason!==`destroyed`&&(l=!0,d&&=(cancelAnimationFrame(d),0),o(`device_lost`))});let m=e.getContext(`webgpu`);if(!m){o(`webgpu_unavailable`);return}let g=navigator.gpu.getPreferredCanvasFormat(),_=c.queue,y=`rgba16float`,C=`depth32float`,M=GPUTextureUsage,N=GPUBufferUsage,te=GPUShaderStage,I=te.VERTEX|te.FRAGMENT,L=e=>c.createShaderModule({code:e}),R=(e,t)=>{let n=c.createBuffer({size:e.byteLength+3&-4,usage:t|N.COPY_DST});return _.writeBuffer(n,0,e.buffer||e,e.byteOffset||0,e.byteLength),n},z=(e,t,n,r,i={})=>c.createTexture({size:[e,t,i.d||1],format:n,usage:r,mipLevelCount:i.mips||1,sampleCount:i.samples||1,dimension:i.d?`3d`:`2d`}),B=c.createSampler({addressModeU:`repeat`,addressModeV:`repeat`,magFilter:`linear`,minFilter:`linear`,mipmapFilter:`linear`,maxAnisotropy:v>1?1:8}),H=c.createSampler({magFilter:`linear`,minFilter:`linear`}),ne=c.createSampler({compare:`less-equal`,magFilter:`linear`,minFilter:`linear`}),U=z(b,b,C,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING),re=z(1,1,C,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING),ie=z(S,S,y,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING,{mips:5}),W=z(1024,1024,`rgba8unorm`,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING,{mips:11}),ae=z(256,40,`rg8unorm`,M.TEXTURE_BINDING|M.COPY_DST,{d:256}),oe=z(512,512,`rgba8unorm`,M.TEXTURE_BINDING|M.COPY_DST),se=new Float32Array(60),K=new Float32Array(60),ue=c.createBuffer({size:240,usage:N.UNIFORM|N.COPY_DST}),de=c.createBuffer({size:240,usage:N.UNIFORM|N.COPY_DST}),fe=new Float32Array(4),pe=c.createBuffer({size:16,usage:N.UNIFORM|N.COPY_DST}),he=c.createBindGroupLayout({entries:[{binding:0,visibility:I,buffer:{}},{binding:1,visibility:I,sampler:{}},{binding:2,visibility:I,sampler:{}},{binding:3,visibility:I,sampler:{type:`comparison`}},{binding:4,visibility:I,texture:{sampleType:`depth`}},{binding:5,visibility:I,texture:{}},{binding:6,visibility:I,texture:{}},{binding:7,visibility:I,texture:{viewDimension:`3d`}},{binding:8,visibility:I,texture:{}}]}),ye=(e,t)=>c.createBindGroup({layout:he,entries:[{binding:0,resource:{buffer:e}},{binding:1,resource:B},{binding:2,resource:H},{binding:3,resource:ne},{binding:4,resource:t.createView()},{binding:5,resource:ie.createView()},{binding:6,resource:W.createView()},{binding:7,resource:ae.createView()},{binding:8,resource:oe.createView()}]}),be=ye(ue,U),Pe=ye(de,re),Fe=c.createPipelineLayout({bindGroupLayouts:[he]}),Ie=c.createBindGroupLayout({entries:[{binding:0,visibility:te.FRAGMENT,texture:{}},{binding:1,visibility:te.FRAGMENT,sampler:{}}]}),Be=c.createPipelineLayout({bindGroupLayouts:[Ie]}),Ye=L(_e),Xe=(e,t,n)=>c.createRenderPipeline({layout:Be,vertex:{module:Ye,entryPoint:`vs`},fragment:{module:Ye,entryPoint:e,targets:[{format:t,blend:n?{color:{srcFactor:`one`,dstFactor:`one`},alpha:{srcFactor:`one`,dstFactor:`one`}}:void 0}]}}),Ze=Xe(`fsMip`,`rgba8unorm`),Qe=Xe(`fsMip`,y),$e=Xe(`fsDown0`,y),et=Xe(`fsDown`,y),tt=Xe(`fsUp`,y,!0),nt=e=>c.createBindGroup({layout:Ie,entries:[{binding:0,resource:e},{binding:1,resource:H}]}),rt=(e,t)=>({view:e,loadOp:t?`clear`:`load`,storeOp:`store`,clearValue:[0,0,0,0]}),it=(e,t,n)=>({shaderLocation:e,offset:t,format:n}),at={arrayStride:16,attributes:[it(0,0,`float32x3`),it(1,12,`snorm8x4`)]},ot={arrayStride:48,stepMode:`instance`,attributes:[it(2,0,`float32x4`),it(3,16,`float32x4`),it(4,32,`float32x4`)]},st={arrayStride:36,stepMode:`instance`,attributes:[it(0,0,`float32x4`),it(1,16,`float32x4`),it(2,32,`unorm8x4`)]},ct={arrayStride:32,stepMode:`instance`,attributes:[it(2,0,`float32x4`),it(3,16,`float32x4`)]},lt={arrayStride:32,stepMode:`instance`,attributes:[it(0,0,`float32x4`),it(1,16,`float32x4`)]},ut={arrayStride:16,stepMode:`instance`,attributes:[it(0,0,`float32x4`)]},dt=(e,t,n,r,i={})=>c.createRenderPipeline({layout:Fe,vertex:{module:e,entryPoint:t,buffers:r,constants:i.constants},fragment:{module:e,entryPoint:n,targets:[{format:y,blend:i.blend}]},primitive:{topology:i.strip?`triangle-strip`:`triangle-list`,cullMode:i.cull||`none`},depthStencil:{format:C,depthWriteEnabled:!i.blend,depthCompare:`greater`},multisample:{count:x}}),ft=(e,t,n,r={})=>c.createRenderPipeline({layout:Fe,vertex:{module:e,entryPoint:t,buffers:n,constants:r.constants},primitive:{topology:r.strip?`triangle-strip`:`triangle-list`,cullMode:r.cull||`none`},depthStencil:{format:C,depthWriteEnabled:!0,depthCompare:`less`,depthBias:2,depthBiasSlopeScale:1.5}});r(.08),await Je();let pt=L(xe),mt=L(Se),ht=L(Ce),gt=L(we),_t=L(Te),vt=dt(pt,`vs`,`fs`,[at,ot],{cull:`back`}),yt=dt(pt,`vs`,`fs`,[at,ot]),bt=dt(mt,`vs`,`fs`,[st],{strip:!0,constants:{ROWS:9}}),xt=dt(mt,`vs`,`fs`,[st],{strip:!0,constants:{ROWS:5}}),St=dt(mt,`vs`,`fs`,[st],{strip:!0,constants:{ROWS:3,FAR:70}}),Ct=dt(mt,`vs`,`fs`,[st],{strip:!0,constants:{ROWS:3}}),wt=dt(ht,`vsFish`,`fsFish`,[at,ct]),Tt=dt(ht,`vsManta`,`fsManta`,[at,ct]),Et=dt(gt,`vs`,`fs`,[],{strip:!0}),Dt=dt(gt,`vsB`,`fsB`,[],{strip:!0}),Ot=dt(_t,`vsBub`,`fsBub`,[lt],{strip:!0,blend:{color:{srcFactor:`one`,dstFactor:`one-minus-src-alpha`},alpha:{srcFactor:`one`,dstFactor:`one-minus-src-alpha`}}}),kt={color:{srcFactor:`one`,dstFactor:`one`},alpha:{srcFactor:`one`,dstFactor:`one`}},At=dt(_t,`vsSnow`,`fsSnow`,[ut],{strip:!0,blend:kt}),jt=dt(mt,`vsGl`,`fsGl`,[lt],{strip:!0,blend:kt,constants:{ROWS:7}}),Mt=ft(pt,`vs`,[at,ot]),Nt=ft(pt,`vs`,[at,ot],{cull:`front`}),Pt=ft(mt,`vs`,[st],{strip:!0,constants:{ROWS:3}}),Ft=L(ve),It=c.createRenderPipeline({layout:`auto`,vertex:{module:Ft,entryPoint:`vs`},fragment:{module:Ft,entryPoint:`fs`,targets:[{format:y}]}}),Lt=c.createBindGroup({layout:It.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:pe}}]}),Rt=[0,1,2,3,4].map(e=>ie.createView({baseMipLevel:e,mipLevelCount:1})),zt=Rt.map(e=>nt(e)),Bt=Rt.map(e=>({colorAttachments:[rt(e,!0)]})),Vt=L(Ee),Ht=L(Oe),Ut=L(De),Wt=c.createRenderPipeline({layout:`auto`,vertex:{module:Ut,entryPoint:`vs`},fragment:{module:Ut,entryPoint:`fs`,targets:[{format:y}]}}),Gt=c.createRenderPipeline({layout:`auto`,vertex:{module:Vt,entryPoint:`vs`},fragment:{module:Vt,entryPoint:`fs`,targets:[{format:y}]}}),Kt=c.createRenderPipeline({layout:`auto`,vertex:{module:Ht,entryPoint:`vs`},fragment:{module:Ht,entryPoint:`fs`,targets:[{format:g}]}}),qt=(()=>{let e=[.27,1,-.24],t=P(...e);return e.map(e=>e/t)})();{let e=qt,t=[e[1],-e[0],0],n=P(...t);t[0]/=n,t[1]/=n;let r=[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]],i=K;i[0]=t[0]/225,i[4]=t[1]/225,i[8]=t[2]/225,i[12]=0,i[1]=r[0]/225,i[5]=r[1]/225,i[9]=r[2]/225,i[13]=0,i[2]=-e[0]/300,i[6]=-e[1]/300,i[10]=-e[2]/300,i[14]=125/300,i[3]=0,i[7]=0,i[11]=0,i[15]=1;for(let e=0;e<16;e++)K[16+e]=i[e],se[16+e]=i[e];for(let e=0;e<3;e++)se[48+e]=K[48+e]=qt[e];K[32]=0,K[33]=-20,K[34]=0,K[35]=0,K[58]=1,_.writeBuffer(de,0,K)}r(.24),await Je();let Jt;{let e=Le(),t=L(me),n=c.createComputePipeline({layout:`auto`,compute:{module:t,entryPoint:`main`}}),r=83886080,i=new ArrayBuffer(48),a=new Uint32Array(i),o=new Float32Array(i);a[0]=512,a[1]=80,a[2]=512,o[4]=ce,o[5]=-56,o[6]=le,o[7]=G,a[8]=ke.length,a[9]=Ae.length,a[10]=je.length,a[11]=Me.length;let s=R(new Uint8Array(i),N.UNIFORM),l=R(e,N.STORAGE),u=c.createBuffer({size:r,usage:N.STORAGE|N.COPY_SRC}),d=c.createBuffer({size:r,usage:N.MAP_READ|N.COPY_DST}),f=c.createBindGroup({layout:n.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:s}},{binding:1,resource:{buffer:u}},{binding:2,resource:{buffer:l}}]}),p=c.createCommandEncoder(),m=p.beginComputePass();m.setPipeline(n),m.setBindGroup(0,f),m.dispatchWorkgroups(128,20,128),m.end(),p.copyBufferToBuffer(u,0,d,0,r),_.submit([p.finish()]),await d.mapAsync(GPUMapMode.READ),Jt=new Float32Array(d.getMappedRange().slice(0)),d.unmap(),d.destroy(),u.destroy();let h=new Uint8Array(Jt.length),g=[1,-1,512,-512,40960,-40960],v=new Uint8Array(512),y=[];for(let e=0;e<Jt.length;){v.fill(1);for(let t=0;t<80;t++)for(let t=0;t<512;t++,e++)Jt[e]<=0?v[t]=0:v[t]?h[e]=1:y.push(e)}for(let e=1;e;y.reverse()){e=0;for(let t of y)!h[t]&&g.some(e=>h[t+e])&&(h[t]=e=1)}for(let e of y)h[e]||(Jt[e]=-Jt[e])}r(.42),await Je();let Yt=Re(Jt),Xt=[[10,1.3,7,-9,-31,-10],[50,1.3,34,58,-23,8],[-26,2.2,-100,0,-9,-108],[-55,1.5,-18,-60,-30,8],[10,1.2,-62,6,-22,-90],[3,1.6,62,1,-28,100]],Zt=new Float32Array([10,-42.2,7,-9,-31,-10,7.5,-41.8,5.5,-10,-31,-12,9,-40.5,18,17,-37,42,22,-39.2,40,48,-36,45,38,-39.2,46,57,-27,18,50,-40.4,35,58,-24,8,55,-39,20,60,-18,-10,58,-34,-12,40,-26,-60,50,-30,-44,10,-26,-80,30,-30,-70,4,-28,-90,12,-38.5,-62,6,-27,-90,-4,-36.5,-70,0,-14,-100,-16,-37,-84,0,-22,-108,-29,-38,-90,-44,-34,-60,-41,-38,-70,-56,-34,-40,-53,-38,-50,-60,-34,-20,-58,-38,-28,-60,-32,0,-57,-38,-10,-60,-30,16,-60,-38,10,-50,-36,40,-52,-37,36,-20,-35,44,-22,-38,43,4,-38,52,-6,-39.2,44.5,4,-37,70,3,-40.6,53,3,-35,84,3,-41.5,62,1,-30,100,4,-39,76,3,-22,100]),Qt=Zt.length/6,$t=1024,en=new Float32Array(1025),tn=[],J=new Float64Array(32),Y=new Float64Array(6);function nn(){let e=Y[3]-Y[0],t=Y[4]-Y[1],n=Y[5]-Y[2];J[0]=Y[0],J[1]=Y[1],J[2]=Y[2],J[3]=ee(e,-n),J[4]=ee(t,D(e*e+n*n))}let rn=(e,t,n,r,i,a)=>{Y[0]=e,Y[1]=t,Y[2]=n,Y[3]=r,Y[4]=i,Y[5]=a,nn()};function an(){let e=J[21],t=j(e)|0;t>Qt-2&&(t=Qt-2);let n=e-t,r=(t>0?t-1:0)*6,i=t*6,a=(t+1)*6,o=(t+2<Qt?t+2:Qt-1)*6;for(let e=0;e<6;e++){let t=Zt[r+e],s=Zt[i+e],c=Zt[a+e],l=Zt[o+e];Y[e]=.5*(2*s+(c-t)*n+(2*t-5*s+4*c-l)*n*n+(3*s-t-3*c+l)*n*n*n)}nn()}{let e=4096,t=new Float32Array(4097),n=0,r=0,i=0;for(let a=0;a<=e;a++)J[21]=a/e*(Qt-1),an(),a&&(t[a]=t[a-1]+P(J[0]-n,J[1]-r,J[2]-i)),n=J[0],r=J[1],i=J[2];for(let n=0,r=0;n<=$t;n++){let i=n/$t*t[e];for(;r<4095&&t[r+1]<i;)r++;en[n]=(r+(i-t[r])/k(t[r+1]-t[r],1e-6))/e*(Qt-1)}}function on(){let e=J[17]/60;e=V(e,0,1),e=e*e*(3-2*e)*.25+e*.75,e*=$t;let t=j(e)|0;t>1023&&(t=1023),J[21]=en[t]+(en[t+1]-en[t])*(e-t),an()}for(let e=0;e<=60;e+=.1)J[17]=e,on(),tn.push([J[0],J[1],J[2]]);for(let e of Xt)tn.push([e[0],-40,e[2]]);r(.68),await Je();let X=ze(Jt,Yt,tn,Xt);for(let e of Xt)e[1]+=X.gy(e[0],e[2]);Jt=X.gy=Yt.smp=null,r(.86),await Je();let Z=[q(1,3),q(7,3),q(13,3),q(22,3),Ve([[0,0,.5],[.34,0,.6],[.5,.2,.85],[.6,.6,1],[.55,.95,1],[.47,1.08,1],[.38,1.1,.9],[.3,1,.45],[.26,.6,.15],[0,.35,.05]],18,.3,9),Ve([[0,0,.5],[.2,0,.6],[.26,.5,.85],[.4,1.25,1],[.4,1.42,1],[.33,1.48,.9],[.26,1.38,.4],[.18,.8,.12],[0,.5,.05]],16,.35,8),Ve([[0,0,.5],[.5,0,.7],[.72,.18,1],[.74,.38,1],[.62,.5,.9],[.48,.42,.45],[.4,.2,.15],[0,.14,.06]],18,.25,10),He(0),He(1),Ue()].map(e=>e.build());Z.push(We(),Ge().build(),Ke().build(),qe().build(),q(3).build(),q(11).build(),q(29).build(),q(5,3).build(),q(17,3).build(),q(41,3).build(),q(9,1).build(),He(0,1).build(),He(1,1).build(),q(5,2,1).build(),q(17,2,1).build(),q(41,2,1).build());let sn=0,cn=0;for(let e of Z)e.v0=sn,e.i0=cn,sn+=e.nv,cn+=e.ib.length;let ln=new Uint8Array(sn*16),un=new Uint32Array(cn);for(let e of Z)ln.set(new Uint8Array(e.vb),e.v0*16),un.set(e.ib,e.i0);let dn=R(ln,N.VERTEX),fn=R(un,N.INDEX),pn=R(new Uint8Array(Yt.vb),N.VERTEX),mn=R(Yt.ib,N.INDEX),hn=X.solids.data.length/12,gn=new Float32Array((hn+1)*12);gn.set(X.solids.data),gn.set([0,0,0,1,0,0,0,1,0,0,1,0],hn*12);let _n=R(gn,N.VERTEX),vn=X.chunks.map(e=>R(e.data,N.VERTEX)),yn=X.props.map(e=>R(e.data,N.VERTEX)),bn=R(new Uint8Array(X.big.buf),N.VERTEX),xn=R(new Uint8Array(X.bigF.buf),N.VERTEX),Sn=R(new Uint8Array(X.small.buf),N.VERTEX),Cn=R(X.fish,N.VERTEX),wn=R(X.mantas,N.VERTEX),Tn=R(X.bubbles,N.VERTEX),En=R(X.snow,N.VERTEX),Dn=R(X.glints,N.VERTEX),On=X.glints.length/8,kn=X.fish.length/8,An=X.mantas.length/8,jn=X.bubbles.length/8,Mn=X.snow.length/4,Nn=Z[12],Pn=Z[13];_.writeTexture({texture:ae},X.volD,{bytesPerRow:512,rowsPerImage:40},[256,40,256]),_.writeTexture({texture:oe},X.gm,{bytesPerRow:2048},[512,512]);{let e=L(ge),t=c.createRenderPipeline({layout:`auto`,vertex:{module:e,entryPoint:`vs`},fragment:{module:e,entryPoint:`fs`,targets:[{format:`rgba8unorm`}]}}),n=c.createCommandEncoder(),r=n.beginRenderPass({colorAttachments:[rt(W.createView({baseMipLevel:0,mipLevelCount:1}),!0)]});r.setPipeline(t),r.draw(3),r.end();for(let e=1;e<11;e++)r=n.beginRenderPass({colorAttachments:[rt(W.createView({baseMipLevel:e,mipLevelCount:1}),!0)]}),r.setPipeline(Ze),r.setBindGroup(0,nt(W.createView({baseMipLevel:e-1,mipLevelCount:1}))),r.draw(3),r.end();r=n.beginRenderPass({colorAttachments:[],depthStencilAttachment:{view:U.createView(),depthClearValue:1,depthLoadOp:`clear`,depthStoreOp:`store`}}),r.setBindGroup(0,Pe),r.setPipeline(Nt),r.setVertexBuffer(0,pn),r.setVertexBuffer(1,_n),r.setIndexBuffer(mn,`uint32`),r.drawIndexed(Yt.ib.length,1,0,0,hn),r.setPipeline(Mt),r.setVertexBuffer(0,dn),r.setIndexBuffer(fn,`uint32`);for(let e=0;e<12;e++){let t=X.solids.ranges[e];t[1]&&r.drawIndexed(Z[e].ib.length,t[1],Z[e].i0,Z[e].v0,t[0])}if(!v)for(let e=0;e<7;e++)r.setVertexBuffer(1,vn[e]),r.drawIndexed(Z[14+e].ib.length,X.chunks[e].n,Z[14+e].i0,Z[14+e].v0,0);if(!v)for(let e=0;e<6;e++)X.props[e].n&&(r.setVertexBuffer(1,yn[e]),r.drawIndexed(Z[4+e].ib.length,X.props[e].n,Z[4+e].i0,Z[4+e].v0,0));r.setPipeline(Pt),r.setVertexBuffer(0,bn),r.draw(6,X.big.n),r.end(),_.submit([n.finish()])}for(let e of[X.big,X.bigF,X.small,...X.chunks,...X.props])e.buf=e.data=0;X.glints=X.volD=X.gm=Yt.vb=Yt.ib=Yt.wp=Yt.wn=0;let Fn=3686400,In=h?25e4:5e5,Ln=.4,Q=0,$=0,Rn=0,zn=0,Bn=v>1?41e4:h?921600:Fn,Vn=1,Hn=0,Un=0,Wn=0,Gn=0,Kn=0,qn=0,Jn=3,Yn,Xn,Zn,Qn,$n,er,tr,nr=[],rr=[],ir=[];function ar(){let t=O(window.devicePixelRatio||1,1.75);Rn=k(2,F((e.clientWidth||window.innerWidth)*t)),zn=k(2,F((e.clientHeight||window.innerHeight)*t));let n=O(1,D(Bn/(Rn*zn))),r=k(2,F(Rn*n)&-2),i=k(2,F(zn*n)&-2);if(r===Q&&i===$)return;Hn=Wn=Gn=0,Un=-300,Q=r,$=i,e.width=Q,e.height=$,m.configure({device:c,format:g,alphaMode:`opaque`});for(let e of ir)e.destroy();let a=z(x>1?Q:1,$,y,M.RENDER_ATTACHMENT,{samples:x}),o=z(Q,$,C,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING,{samples:x}),s=z(Q,$,y,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING),l=z(Q/2,$/2,y,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING),u=z(Q/2,$/2,y,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING);ir=[a,o,s,l,u];let d=[];for(let e=0;e<6;e++){let t=z(k(1,Q>>e+1),k(1,$>>e+1),y,M.RENDER_ATTACHMENT|M.TEXTURE_BINDING);d.push(t),ir.push(t)}let f=o.createView(),p=s.createView(),h=l.createView(),_=u.createView(),v=d.map(e=>e.createView());Yn={colorAttachments:[{view:x>1?a.createView():p,resolveTarget:x>1?p:void 0,loadOp:`clear`,storeOp:x>1?`discard`:`store`,clearValue:[0,0,0,1]}],depthStencilAttachment:{view:f,depthClearValue:0,depthLoadOp:`clear`,depthStoreOp:`store`}},Xn={colorAttachments:[rt(h,!0)]},Zn={colorAttachments:[rt(_,!0)]},Qn=c.createBindGroup({layout:Wt.getBindGroupLayout(0),entries:[{binding:0,resource:h}]}),$n={colorAttachments:[{view:null,loadOp:`clear`,storeOp:`store`,clearValue:[0,0,0,1]}]},er=c.createBindGroup({layout:Gt.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:ue}},{binding:1,resource:B},{binding:2,resource:ne},{binding:3,resource:U.createView()},{binding:4,resource:ie.createView()},{binding:5,resource:f},{binding:6,resource:ae.createView()},{binding:7,resource:H}]}),tr=c.createBindGroup({layout:Kt.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:ue}},{binding:1,resource:H},{binding:2,resource:p},{binding:3,resource:_},{binding:4,resource:v[0]},{binding:5,resource:f}]}),nr=[],rr=[];for(let e=0;e<6;e++)nr.push({colorAttachments:[rt(v[e],!0)]}),rr.push(nt(e?v[e-1]:p));for(let e=5;e>0;e--)nr.push({colorAttachments:[rt(v[e-1],!1)]}),rr.push(nt(v[e]));se[52]=Q,se[53]=$,se[54]=1/Q,se[55]=1/$}ar(),window.addEventListener(`resize`,ar);let or,sr,cr=[],lr,ur;if(n){or=c.createQuerySet({type:`timestamp`,count:2}),sr=c.createBuffer({size:16,usage:N.QUERY_RESOLVE|N.COPY_SRC});for(let e=0;e<6;e++){let e=c.createBuffer({size:16,usage:N.MAP_READ|N.COPY_DST}),t={b:e,busy:!1,done:null};t.done=()=>{let n=new BigInt64Array(e.getMappedRange()),r=Number(n[1]-n[0])/1e6;J[19]=r,e.unmap(),t.busy=!1,Un>0&&r>0&&r<1e3&&(Wn+=r,Gn++)},cr.push(t)}lr={querySet:or,beginningOfPassWriteIndex:0},ur={querySet:or,endOfPassWriteIndex:1}}let dr=.6,fr=.1,pr=[null],mr=new Uint8Array(16);function hr(e,t,n,r,i,a,o,s,c){let l=J[0],u=J[1],d=J[2],f=J[5],p=J[6],m=J[7],h=J[8],g=J[9],_=J[10],v=J[11],y=J[12],b=a===1?1:Vn*Vn,x=dr*Q/$,S=12+i,C=s*s*b,w=c*c*b;for(let s=0;s<16;s++){let c=mr[s],b=c*16,T=le+(c+.5)*24-d,E=k(A(T)-12,0),D=-1;for(let s=0;s<=16;s++){let c=b+s,d=!1;if(s<16){let e=n[c],t=r[c];if(e<=t){let n=ce+(s+.5)*24-l,r=(e+t)*.5-u,a=(t-e)*.5+i,o=k(A(n)-12,0),c=o*o+E*E;if(c<w&&c>=C){let e=n*f+r*p+T*m+S*A(f)+a*A(p)+S*A(m);e>=0&&A(n*h+T*g)-S*(A(h)+A(g))<=e*x&&(d=A(n*_+r*v+T*y)-S*(A(_)+A(y))-a*A(v)<=e*dr)}}}if(d)D<0&&(D=c);else if(D>=0){let n=t[D],r=t[c]-n;r>0&&(a===1?e.drawIndexed(r*6,1,n*6,0,hn):a?e.drawIndexed(a.ib.length,r,a.i0,a.v0,n):e.draw(o,r,0,n)),D=-1}}}}function gr(e){let t=J[0],r=J[1],i=J[2],a=J[4],o=J[3],s=E(a),l=T(a),u=E(o),d=T(o),f=s*d,p=-s*u,h=-d*l,g=d*f-u*p,v=u*l;J[5]=f,J[6]=l,J[7]=p,J[8]=u,J[9]=d,J[10]=h,J[11]=g,J[12]=v;let y=Q/$,b=1/(dr*y),x=1/dr,S=se;S[0]=u*b,S[4]=0,S[8]=d*b,S[12]=-(u*t+d*i)*b,S[1]=h*x,S[5]=g*x,S[9]=v*x,S[13]=-(h*t+g*r+v*i)*x,S[2]=0,S[6]=0,S[10]=0,S[14]=fr,S[3]=f,S[7]=l,S[11]=p,S[15]=-(f*t+l*r+p*i),S[32]=t,S[33]=r,S[34]=i,S[35]=J[16],S[36]=u,S[37]=0,S[38]=d,S[39]=dr*y,S[40]=h,S[41]=g,S[42]=v,S[43]=dr,S[44]=f,S[45]=l,S[46]=p,S[47]=fr;let C=t-Ne[0],w=i-Ne[1],O=(44-D(C*C+w*w))/18;O=V(O,0,1),S[51]=O*O*(3-2*O);let k=(-r-8)/26;k=V(k,0,1),S[56]=.62*(.6+.4*k)*e,S[57]=.54,S[58]=Vn,_.writeBuffer(ue,0,se),fe[0]=J[16],_.writeBuffer(pe,0,fe);{let e=V(j((i-le)/24)|0,0,15),t=0;mr[t++]=e;for(let n=1;n<16;n++)e-n>=0&&(mr[t++]=e-n),e+n<16&&(mr[t++]=e+n)}let A=c.createCommandEncoder(),M=null;if(n){for(let e=0;e<cr.length;e++)if(!cr[e].busy){M=cr[e];break}}Bt[0].timestampWrites=M?lr:void 0,$n.timestampWrites=M?ur:void 0;let N=A.beginRenderPass(Bt[0]);N.setPipeline(It),N.setBindGroup(0,Lt),N.draw(3),N.end();for(let e=1;e<5;e++)N=A.beginRenderPass(Bt[e]),N.setPipeline(Qe),N.setBindGroup(0,zt[e-1]),N.draw(3),N.end();N=A.beginRenderPass(Yn),N.setBindGroup(0,be),N.setPipeline(vt),N.setVertexBuffer(0,pn),N.setVertexBuffer(1,_n),N.setIndexBuffer(mn,`uint32`),hr(N,Yt.start,Yt.lo,Yt.hi,1.5,1,0,0,240),N.setPipeline(yt),N.setVertexBuffer(0,dn),N.setIndexBuffer(fn,`uint32`);for(let e=0;e<12;e++){let t=X.solids.ranges[e];t[1]&&N.drawIndexed(Z[e].ib.length,t[1],Z[e].i0,Z[e].v0,t[0])}for(let e=0;e<7;e++){let t=X.chunks[e],n=e>2&&e<6;N.setVertexBuffer(1,vn[e]),hr(N,t.start,t.lo,t.hi,3,Z[14+e],0,0,e>5?30:n?40:96),n&&hr(N,t.start,t.lo,t.hi,3,Z[20+e],0,40,150)}for(let e=0;e<6;e++){let t=e===3||e===4;N.setVertexBuffer(1,yn[e]),hr(N,X.props[e].start,X.props[e].lo,X.props[e].hi,3,Z[4+e],0,0,t?6:110),t&&hr(N,X.props[e].start,X.props[e].lo,X.props[e].hi,3,Z[18+e],0,6,110)}N.setPipeline(Tt),N.setVertexBuffer(1,wn),N.drawIndexed(Nn.ib.length,An,Nn.i0,Nn.v0,0),N.setPipeline(wt),N.setVertexBuffer(1,Cn),N.drawIndexed(Pn.ib.length,kn,Pn.i0,Pn.v0,0),N.setPipeline(bt),N.setVertexBuffer(0,bn),hr(N,X.big.start,X.big.lo,X.big.hi,5,!1,18,0,24),N.setPipeline(xt),hr(N,X.big.start,X.big.lo,X.big.hi,5,!1,10,24,58),N.setPipeline(Ct),N.setVertexBuffer(0,xn),hr(N,X.bigF.start,X.bigF.lo,X.bigF.hi,5,!1,6,58,150),N.setPipeline(St),N.setVertexBuffer(0,Sn),hr(N,X.small.start,X.small.lo,X.small.hi,1.5,!1,6,0,70),N.setPipeline(Et),N.draw(4),N.setPipeline(Dt),N.draw(4),N.setPipeline(Ot),N.setVertexBuffer(0,Tn),N.draw(4,jn),N.setPipeline(jt),N.setVertexBuffer(0,Dn),N.draw(4,On),N.setPipeline(At),N.setVertexBuffer(0,En),N.draw(4,Mn),N.end(),N=A.beginRenderPass(Xn),N.setPipeline(Gt),N.setBindGroup(0,er),N.draw(3),N.end(),N=A.beginRenderPass(Zn),N.setPipeline(Wt),N.setBindGroup(0,Qn),N.draw(3),N.end();for(let e=0;e<nr.length;e++)N=A.beginRenderPass(nr[e]),N.setPipeline(e===0?$e:e<6?et:tt),N.setBindGroup(0,rr[e]),N.draw(3),N.end();$n.colorAttachments[0].view=m.getCurrentTexture().createView(),N=A.beginRenderPass($n),N.setPipeline(Kt),N.setBindGroup(0,tr),N.draw(3),N.end(),M&&(A.resolveQuerySet(or,0,2,sr,0),A.copyBufferToBuffer(sr,0,M.b,0,16)),pr[0]=A.finish(),_.submit(pr),M&&(M.busy=!0,M.b.mapAsync(GPUMapMode.READ).then(M.done))}let _r=w.has(`shot`)?Number(w.get(`shot`))|0:0,vr=new p(Xt,{entrance:w.get(`entrance`)!==`off`,shot:_r,onShotChange:e=>a(e)});function yr(e){if(d=0,l||u)return;d=requestAnimationFrame(yr);let t=J[18]?e-J[18]:16.67;J[18]=e;let n=V(t/1e3,0,.08);if(t>0&&t<1e3&&(Un+=t)>0&&(Hn++,Un>1e3)){let e=Un/Hn,t=Gn?Wn/Gn:0,n=1;t?(t>13.6||t<9.8)&&(n=11.7/t):e>18.5?(qn=0,++Kn>1&&(n=15/e,Kn=0,Jn=O(Jn*2,60))):(Kn=0,e<12.5?n=15/e:++qn>Jn&&(n=1.17,qn=0)),n=V(n,.5,1.7);let r=O(Fn,Rn*zn),i=k(r/2,In);if(n<1?Bn>i||Vn<=Ln:Bn<i||Vn>=1){let e=n<1?Vn>Ln?i:In:Vn<1?i:r;Bn*=n,(n<1?Bn<e:Bn>e)&&(Bn=e)}else Vn=V(Vn*D(n),Ln,1);Hn=Un=Wn=Gn=0,ar()}J[16]+=n;let r=vr.update(n,J[16]);rn(...r.cam),gr(r.fade)}function br(){l||u||d||(J[18]=0,d=requestAnimationFrame(yr))}function xr(){d&&=(cancelAnimationFrame(d),0)}s(e=>{e.type===`pause`?(u=!0,xr()):e.type===`resume`?(u=!1,br()):e.type===`camera`&&vr.cut(typeof e.index==`number`?e.index:void 0)});let Sr=vr.update(0,0);rn(...Sr.cam),r(.98),gr(Sr.fade),await _.onSubmittedWorkDone(),r(1),i(f.map(e=>e.id)),br()}Ye().catch(e=>{console.error(e),o(`init_failed`)})})();