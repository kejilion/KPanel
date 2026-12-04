(function(){var e=`kpanel-scene-pack`,t=0;function n(e){window.parent!==window&&window.parent.postMessage(e,`*`)}function r(r){let i=Math.max(t,Math.min(1,Math.round(r*100)/100));i<=t&&t>0||(t=i,n({source:e,type:`progress`,value:i}))}function i(t){n({source:e,type:`ready`,cameras:t})}function a(t){n({source:e,type:`camera`,index:t})}function o(t){n({source:e,type:`error`,reason:t})}function s(e){window.addEventListener(`message`,t=>{if(t.source!==window.parent)return;let n=t.data;n&&n.source===`kpanel-desktop`&&(n.type===`pause`||n.type===`resume`||n.type===`camera`)&&e(n)})}var c=4.6,l=e=>e<0?0:e>1?1:e,u=e=>e*e*(3-2*e),d=e=>1-(1-e)**3,f=[{id:`crystal-podium`,cam:[118,128,282,0,52,0],orbitRad:.065,bob:2.2,glideDist:28},{id:`garden-sanctuary`,cam:[215,34,285,0,22,0],orbitRad:.035,bob:1,glideDist:16},{id:`hero-aerial`,cam:[90,262,770,0,20,0],orbitRad:.055,bob:4,glideDist:55},{id:`axis-approach`,cam:[0,15,258,0,48,0],orbitRad:.018,bob:.65,glideDist:18},{id:`canal-mirror`,cam:[241,8.5,42,164,14,76],orbitRad:.012,bob:.32,glideDist:7}],p=class{constructor({entrance:e=!0,shot:t=0,onShotChange:n}={}){this.current=(t%f.length+f.length)%f.length,this.entranceTime=e?0:c,this.holdTime=0,this.transition=null,this.onShotChange=n}get shotIndex(){return this.transition?this.transition.to:this.current}cut(e=(this.shotIndex+1)%f.length){this.entranceTime<c&&(this.entranceTime=c);let t=(e%f.length+f.length)%f.length;t!==this.shotIndex&&(this.transition={to:t,phase:`out`,time:0},this.holdTime=0,this.onShotChange&&this.onShotChange(t))}_poseFor(e,t,n=0){let r=f[e],[i,a,o,s,c,l]=r.cam,u=i-s,d=o-l,p=Math.sin(t*.065)*r.orbitRad,m=Math.cos(p),h=Math.sin(p),g=u*m-d*h,_=u*h+d*m,v=Math.hypot(g,_)||1,y=n*r.glideDist;return[s+g+g/v*y,a+Math.sin(t*.16+.5)*r.bob+y*.12,l+_+_/v*y,s,c,l]}update(e,t){let n=1,r=0,i=!1;if(this.entranceTime<c)this.entranceTime=Math.min(c,this.entranceTime+e),r=1-d(l(this.entranceTime/c)),n=u(l(this.entranceTime/2));else if(this.transition){if(this.transition.time+=e,this.transition.phase===`out`){let e=l(this.transition.time/.85);n=1-u(e),r=-e*.35,e>=1&&(this.current=this.transition.to,this.transition.phase=`in`,this.transition.time=0,i=!0)}else{let e=l(this.transition.time/1.25);n=u(e),r=(1-d(e))*.5,e>=1&&(this.transition=null)}}else this.holdTime+=e,this.holdTime>=32&&this.cut();return{cam:this._poseFor(this.current,t,r),fade:n,resetHistory:i}}};async function m({canvas:e,params:t,director:n,cameraIds:r,onProgress:i,onReady:a,onError:o,onHostCommand:s}){let c=()=>new Promise(e=>setTimeout(e,0)),{sin:l,cos:u,tan:d,atan2:f,sqrt:p,abs:m,min:h,max:g,floor:_,ceil:v,round:y,PI:b,hypot:x,exp:S,pow:C,asin:w}=Math,T=b*2,E=b/180,D=(e,t,n)=>e<t?t:e>n?n:e,O=(e,t,n)=>e+(t-e)*n,k=(e,t,n)=>{let r=D((n-e)/(t-e),0,1);return r*r*(3-2*r)},A=e=>()=>{e=e+1831565813|0;let t=Math.imul(e^e>>>15,1|e);return t=t+Math.imul(t^t>>>7,61|t)^t,((t^t>>>14)>>>0)/4294967296},j=(e,t)=>{let n=Math.imul(e|0,374761393)+Math.imul(t|0,668265263)|0;return n=Math.imul(n^n>>>13,1274126177),((n^n>>>16)>>>0)/4294967296},ee=(e,t)=>{let n=_(e),r=_(t),i=e-n,a=t-r,o=i*i*(3-2*i),s=a*a*(3-2*a);return O(O(j(n,r),j(n+1,r),o),O(j(n,r+1),j(n+1,r+1),o),s)},M=(e,t,n)=>{let r=0,i=.5;for(let a=0;a<n;a++){r+=i*ee(e,t);let n=e*1.6+t*1.2+17.1;t=t*1.6-e*1.2+9.7,e=n,i*=.5}return r/(1-i*2)},te=(e,t,n)=>{let r=0,i=.5,a=1;for(let o=0;o<n;o++){let n=1-m(2*ee(e,t)-1);n*=n*a,a=D(n*2,0,1),r+=i*n;let o=e*1.6+t*1.2+31.7;t=t*1.6-e*1.2+5.3,e=o,i*=.5}return r},ne=(e,t,n,r)=>{let i=l(r/2)/x(e,t,n);return[e*i,t*i,n*i,u(r/2)]},N=e=>[0,l(e/2),0,u(e/2)],re=(e,t)=>[e[3]*t[0]+e[0]*t[3]+e[1]*t[2]-e[2]*t[1],e[3]*t[1]-e[0]*t[2]+e[1]*t[3]+e[2]*t[0],e[3]*t[2]+e[0]*t[1]-e[1]*t[0]+e[2]*t[3],e[3]*t[3]-e[0]*t[0]-e[1]*t[1]-e[2]*t[2]],ie=(e,t,n)=>{let r=e[0]+t[1]+n[2];if(r>0){let i=p(r+1)*2;return[(t[2]-n[1])/i,(n[0]-e[2])/i,(e[1]-t[0])/i,i/4]}if(e[0]>t[1]&&e[0]>n[2]){let r=p(1+e[0]-t[1]-n[2])*2;return[r/4,(t[0]+e[1])/r,(n[0]+e[2])/r,(t[2]-n[1])/r]}if(t[1]>n[2]){let r=p(1+t[1]-e[0]-n[2])*2;return[(t[0]+e[1])/r,r/4,(n[1]+t[2])/r,(n[0]-e[2])/r]}let i=p(1+n[2]-e[0]-t[1])*2;return[(n[0]+e[2])/i,(n[1]+t[2])/i,i/4,(e[1]-t[0])/i]},P=e=>{let t=x(e[0],e[1],e[2])||1;return[e[0]/t,e[1]/t,e[2]/t]},ae=(e,t)=>[e[1]*t[2]-e[2]*t[1],e[2]*t[0]-e[0]*t[2],e[0]*t[1]-e[1]*t[0]];class F{constructor(e=4096){this.vb=new ArrayBuffer(e*20),this.f=new Float32Array(this.vb),this.b=new Uint8Array(this.vb),this.sb=new Int8Array(this.vb),this.ib=new Uint32Array(e*3),this.nv=0,this.ni=0,this.mat=0,this.ao=1,this.ea=0,this.eb=0,this.ec=0,this.fr=null}v(e,t,n,r,i,a,o=this.ao){if(this.nv*20>=this.vb.byteLength){let e=new ArrayBuffer(this.vb.byteLength*2);new Uint8Array(e).set(this.b),this.vb=e,this.f=new Float32Array(e),this.b=new Uint8Array(e),this.sb=new Int8Array(e)}let s=this.fr;if(s){let i=s[3],o=s[4],c=s[5],l=e*c,u=n*c;e=s[0]+l*i+u*o,t=s[1]+t*c,n=s[2]-l*o+u*i;let d=r;r=d*i+a*o,a=-d*o+a*i}let c=this.nv++,l=c*5,u=c*20,d=127/(x(r,i,a)||1);return this.f[l]=e,this.f[l+1]=t,this.f[l+2]=n,this.sb[u+12]=y(r*d),this.sb[u+13]=y(i*d),this.sb[u+14]=y(a*d),this.sb[u+15]=y(D(o,0,1)*127),this.b[u+16]=this.mat,this.b[u+17]=this.ea,this.b[u+18]=this.eb,this.b[u+19]=this.ec,c}tri(e,t,n){if(this.ni+3>this.ib.length){let e=new Uint32Array(this.ib.length*2);e.set(this.ib),this.ib=e}this.ib[this.ni++]=e,this.ib[this.ni++]=t,this.ib[this.ni++]=n}quad(e,t,n,r){this.tri(e,t,n),this.tri(e,n,r)}poly(e,t,n){let r=this.nv;for(let r of e)this.v(r[0],r[1],r[2],t[0],t[1],t[2],n);for(let t=1;t<e.length-1;t++)this.tri(r,r+t,r+t+1)}lathe(e,t={}){let n=t.seg||24,r=t.cx||0,i=t.cy||0,a=t.cz||0,o=u((t.crease||50)*E),s=e.length,c=typeof t.a0==`function`?t.a0:()=>t.a0||0,d=typeof t.a1==`function`?t.a1:()=>t.a1===void 0?T:t.a1,f=[];for(let t=0;t<s-1;t++){let n=e[t+1][0]-e[t][0],r=e[t+1][1]-e[t][1],i=x(n,r)||1;f.push([r/i,-n/i])}let p=this.mat;for(let p=0;p<s-1;p++){if(e[p][0]===e[p+1][0]&&e[p][1]===e[p+1][1])continue;e[p][2]!==void 0&&(this.mat=e[p][2]);let m=(e,t)=>{let n=f[p],r=f[t];if(t<0||t>=s-1||n[0]*r[0]+n[1]*r[1]<o)return n;let i=n[0]+r[0],a=n[1]+r[1],c=x(i,a)||1;return[i/c,a/c]},h=t.up===this.mat,g=h?[0,1]:m(p,p-1),_=h?[0,1]:m(p+1,p+1),v=e[p],y=e[p+1],S=this.eb;h&&(this.eb=255);let C=(e,o,s,f)=>{let p=c(e[0]),m=p+(d(e[0])-p)*s/n,h=u(m),g=l(m),_=f===void 0?m:f,v=u(_),y=l(_);return this.v(r+e[0]*h,i+e[1],a+e[0]*g,o[0]*v,o[1],o[0]*y,t.ao?t.ao(e[0],e[1]):this.ao)};if(t.flat)for(let e=0;e<n;e++){let t=c(v[0])+(d(v[0])-c(v[0]))*(e+.5)/n,r=u(b/n),i=[f[p][0],f[p][1]*r],a=x(i[0],i[1]),o=[i[0]/a,i[1]/a];this.quad(C(v,o,e,t),C(v,o,e+1,t),C(y,o,e+1,t),C(y,o,e,t))}else{let e=C(v,g,0),t=C(y,_,0);for(let r=1;r<=n;r++){let n=C(v,g,r),i=C(y,_,r);this.quad(e,n,i,t),e=n,t=i}}this.eb=S}this.mat=p}box(e,t,n,r,i,a,o=0,s=!0){let c=[(e+r)/2,(t+i)/2,(n+a)/2],l=[(r-e)/2,(i-t)/2,(a-n)/2],u=[];o=h(o,l[0]*.49,l[1]*.49,l[2]*.49);for(let e=0;e<3;e++)for(let t=-1;t<=1;t+=2)for(let n=-1;n<=1;n+=2)for(let r=-1;r<=1;r+=2){let i=[0,0,0],a=[0,0,0],s=(e+1)%3,d=(e+2)%3;i[e]=c[e]+t*l[e],i[s]=c[s]+n*(l[s]-o),i[d]=c[d]+r*(l[d]-o),a[e]=t,u.push(this.v(i[0],i[1],i[2],a[0],a[1],a[2]))}let d=(e,t,n,r)=>u[e*8+(t>0?4:0)+(n>0?2:0)+ +(r>0)];for(let e=0;e<3;e++)for(let t=-1;t<=1;t+=2)e===1&&t<0&&!s||this.quad(d(e,t,-1,-1),d(e,t,1,-1),d(e,t,1,1),d(e,t,-1,1));if(o>0){for(let e=0;e<3;e++){let t=(e+1)%3;for(let n=-1;n<=1;n+=2)for(let r=-1;r<=1;r+=2)this.quad(d(e,n,r,-1),d(e,n,r,1),d(t,r,1,n),d(t,r,-1,n))}for(let e=-1;e<=1;e+=2)for(let t=-1;t<=1;t+=2)for(let n=-1;n<=1;n+=2)this.tri(d(0,e,t,n),d(1,t,n,e),d(2,n,e,t))}}tube(e,t,n=!0){let r=[.13,.97,.2],i=null;for(let n=0;n<e.length;n++){let a=e[n],o=e[g(n-1,0)],s=e[h(n+1,e.length-1)],c=P([s[0]-o[0],s[1]-o[1],s[2]-o[2]]),d=P(ae(r,c)),f=ae(c,d),p=this.nv;r=f;for(let e=0;e<=t;e++){let n=e/t*T,r=u(n),i=l(n),o=d[0]*r+f[0]*i,s=d[1]*r+f[1]*i,c=d[2]*r+f[2]*i;this.ec=y(e/t*255),this.v(a[0]+o*a[3],a[1]+s*a[3],a[2]+c*a[3],o,s,c)}if(i!==null)for(let e=0;e<t;e++)this.quad(i+e,i+e+1,p+e+1,p+e);i=p}if(n){let n=e[e.length-1],r=e[e.length-2],a=P([n[0]-r[0],n[1]-r[1],n[2]-r[2]]),o=this.v(n[0]+a[0]*n[3],n[1]+a[1]*n[3],n[2]+a[2]*n[3],a[0],a[1],a[2]);for(let e=0;e<t;e++)this.tri(i+e,i+e+1,o)}this.ec=0}card(e,t,n,r,i){let a=this.eb,o=this.ec,s=(a,o,s,c)=>(this.ea=s,this.eb=c,this.v(e[0]+t[0]*a+n[0]*o,e[1]+t[1]*a+n[1]*o,e[2]+t[2]*a+n[2]*o,r[0],r[1],r[2],i));this.ec=o;let c=s(-1,-1,0,255),l=s(1,-1,255,255),u=s(1,1,255,0),d=s(-1,1,0,0);this.ea=0,this.eb=a,this.quad(c,l,u,d)}add(e,t=0,n=0,r=0,i=0,a=1){let o=u(i),s=l(i),c=this.nv,d=new Float32Array(e.vb),f=new Int8Array(e.vb),p=new Uint8Array(e.vb),m=this.mat,h=this.ea,g=this.eb,_=this.ec,v=this.fr;this.fr=null;for(let i=0;i<e.nv;i++){let e=i*5,c=i*20,l=d[e]*a,u=d[e+2]*a,m=f[c+12],h=f[c+14];this.mat=p[c+16],this.ea=p[c+17],this.eb=p[c+18],this.ec=p[c+19],this.v(t+l*o+u*s,n+d[e+1]*a,r-l*s+u*o,m*o+h*s,f[c+13],-m*s+h*o,f[c+15]/127)}for(let t=0;t<e.ib.length;t+=3)this.tri(c+e.ib[t],c+e.ib[t+1],c+e.ib[t+2]);this.mat=m,this.ea=h,this.eb=g,this.ec=_,this.fr=v}build(){let e=this.f,t=this.sb,n=this.ib.slice(0,this.ni),r=0;for(let r=0;r<this.ni;r+=3){let i=n[r]*5,a=n[r+1]*5,o=n[r+2]*5,s=e[a]-e[i],c=e[a+1]-e[i+1],l=e[a+2]-e[i+2],u=e[o]-e[i],d=e[o+1]-e[i+1],f=e[o+2]-e[i+2],p=c*f-l*d,m=l*u-s*f,h=s*d-c*u,g=i*4+12,_=a*4+12,v=o*4+12;if(p*(t[g]+t[_]+t[v])+m*(t[g+1]+t[_+1]+t[v+1])+h*(t[g+2]+t[_+2]+t[v+2])<0){let e=n[r+1];n[r+1]=n[r+2],n[r+2]=e}}for(let t=0;t<this.nv*5;t+=5)r=g(r,e[t]*e[t]+e[t+1]*e[t+1]+e[t+2]*e[t+2]);return{vb:this.vb.slice(0,this.nv*20),ib:n,nv:this.nv,rad:p(r)}}}let oe=t,se=typeof matchMedia==`function`&&matchMedia(`(pointer:coarse)`).matches,ce=navigator.deviceMemory;if(!navigator.gpu){o(`webgpu_unavailable`);return}let le=null;for(let e of oe.get(`gpu`)===`low`?[`low-power`]:[`high-performance`,``,`low-power`])le||=await navigator.gpu.requestAdapter(e?{powerPreference:e}:{}).catch(()=>null);if(!le||!le.features.has(`indirect-first-instance`)){o(`webgpu_unavailable`);return}let I=le.info?.vendor===`intel`&&!/hp/.test(le.info?.architecture||``),L=se?ce>7?1:2:ce&&ce<=4||I?2:0;oe.has(`lv`)&&(L=D(oe.get(`lv`)|0,0,2));let R=(e,t,n)=>L>1?n:L?t:e,z=R([2048,8192,4096,2048],[1024,4096,2048,1024],[0,4096,2048,1024]),ue=L<2,B=z[0],de=R(1,1.3,2),fe=R(1,1,.74),pe=R(0,0,.1),me=L>1?`@invariant `:``,he=R(1,1,2),ge=R(512,512,256),_e=R(1024,1024,512),V=R(2048,2048,1024),ve=R(2048,1024,1024),ye=R(512,512,128),be=Math.log2(2048/ve),xe=L<2,Se=L<2,Ce=L<2,we=L<2,Te=R(6,6,4),Ee=R(22,14,14),De=6.5,Oe=P([-.91,.171,-.33]),ke=[0,1,2,3,4,5].map(e=>b/2+e*b/3),Ae=[0,1,2,3,4,5].map(e=>e*b/3),je=(e,t)=>{let n=(e-t)%T;return n>b&&(n-=T),n<-b&&(n+=T),n},Me=e=>m(e)<1?u(e*b/2)**2:0,Ne=(e,t)=>{let n=f(e,-t)/E;return k(-52,-30,n)*(1-k(62,88,n))},Pe=e=>.036*l(2*e+.7)+.024*l(3*e+2.1)+.013*l(5*e+4)+.006*l(11*e+1.3),Fe=e=>{let t=0;for(let n=0;n<6;n++)t=g(t,(n?46+5*l(n*2.4):66)*Me(je(e,Ae[n])/((n?10.5:17)*E))**(n?.8:.6));return t},Ie=e=>9+3*l(7*e+1)+2*l(13*e+2)+25*Me(je(e,b/2)/(10*E)),H={moat:e=>125*(1+.5*Pe(e)),civ:e=>215*(1+Pe(e))-Fe(e),mid:e=>250*(1+Pe(e))+40*Me(je(e,12*E)/(21*E)),chi:e=>311*(1+1.2*Pe(e))-Ie(e)/2,cho:e=>311*(1+1.2*Pe(e))+Ie(e)/2,gar:e=>380*(1+Pe(e))-5*l(4*e+1),out:e=>415*(1+Pe(e))+7*l(3*e+2.5)+5},Le=(e,t)=>{let n=x(e,t),r=f(t,e);return n<85?0:n<H.moat(r)?1:n<H.civ(r)?2:n<H.mid(r)?3:n<H.chi(r)?4:n<H.cho(r)?5:n<H.gar(r)?6:n<H.out(r)?7:8},Re=(e,t)=>{let n=x(e,t),r=f(t,e),i=1e9;for(let e of ke){let t=je(r,e);m(t)<b/2&&(i=h(i,m(n*l(t))))}return i},ze=(e,t)=>{let n=x(e,t),r=f(t,e);return h(H.civ(r)-n,n-H.moat(r))>0?h(H.civ(r)-n,n-H.moat(r)):h(H.chi(r)-n,n-H.mid(r))>0?h(H.chi(r)-n,n-H.mid(r)):h(H.gar(r)-n,n-H.cho(r))>0?h(H.gar(r)-n,n-H.cho(r)):n>H.out(r)?n-H.out(r):-1},Be=[-852,146],Ve=e=>{let t=900+90*l(3*e+1.9)+60*l(5*e+.4)+40*l(9*e+2.2)+22*l(17*e+5.1),n=k(64*E,42*E,m(je(e,b/2)));return O(t,452,n)+2600*Ne(u(e),l(e))},He=4096,Ue=new Float32Array(4097);for(let e=0;e<=He;e++)Ue[e]=Ve(e/He*T);let We=e=>{let t=e/T;t=(t-_(t))*He;let n=h(t|0,4095);return Ue[n]+(Ue[n+1]-Ue[n])*(t-n)},Ge=[.25,.5,1,1.75,2.75,4,6,9,13,18,24].flatMap(e=>[e*E,-e*E]),Ke=Ge.map(e=>u(e)),qe=(e,t,n)=>{let r=(n-e)**2;for(let n=0;n<Ge.length;n++){let i=We(t+Ge[n]),a=e*e+i*i-2*e*i*Ke[n];a<r&&(r=a)}return(n>e?1:-1)*p(r)},Je=e=>112+k(-430,-620,e)*(150*l(e/140)+60*l(e/53+1))+(e+400)*-.12,Ye=(e,t,n,r,i,a,o)=>{let s=(M(e/260+3,t/260+7,4)-.5)*2,c=10+k(0,1,(n-r)/240)*(s*7+3.5-5.5*k(0,1,(n-r)/(i-r))*(1-a))+a*k(520,1e3,n)*34*k(20,420,o),l=k(40,120,n-r)*(1-k(700,1e3,n)*a),u=c/1.5,d=u-_(u);c=O(c,(_(u)+k(.72,.96,d))*1.5,l*.85);let f=k(40,1300,o),p=a*k(1250,2700,n)*(.75+.5*M(e/900+9,t/900+2,2))*f*(.3+.7*f);if(p>0){let n=te(e/720+5.2,t/720+1.7,7)*620+(te(e/150+2,t/150+9,4)-.3)*60+M(e/60,t/60,3)*18,r=M(e/340+3.3,t/340+8.1,2),i=150*(M(e/520+1.9,t/520+6.4,2)-.5)+30*(M(e/95+4.4,t/95+.7,2)-.5),a=(n+i)/92,o=(_(a)+k(.22,.6,a-_(a)))*92-i;n=O(n,o,.85*k(.4,.62,r)*k(70,170,n))*.86,c+=p*n}return c},Xe=(e,t)=>{let n=x(e,t),r=f(t,e),i=Ve(r);return Ye(e,t,n,H.out(r),i,Ne(e,t),qe(n,r,i))},Ze=-350,Qe=null,$e=()=>{if(Qe)return Qe;let e=new Float32Array(651),t=new Float32Array(651);for(let e=0;e<=650;e++){let n=Ze-e*3,r=Je(n);t[e]=h(Xe(r-9,n),Xe(r,n),Xe(r+9,n))}let n=12,r=-1e9;for(let e=12;e<=650&&(t[e]>r&&(r=t[e],n=e),!(t[e]<r-40||t[e]>150));e++);e[n]=t[n]-.8;for(let r=n-1;r>=0;r--)e[r]=g(De,h(e[r+1],t[r]-.8,De+g(0,r*3-100)*.06));for(let t=0;t<2;t++){let t=e[0];for(let r=1;r<n;r++){let n=e[r];e[r]=(t+2*n+e[r+1])/4,t=n}}for(let t=n+1;t<=650;t++)e[t]=e[n];return Qe={y:e,head:n,zh:Ze-n*3}},et=e=>{let t=$e(),n=D((Ze-e)/3,0,649.999),r=n|0;return t.y[r]+(t.y[r+1]-t.y[r])*(n-r)},tt=43*E+3e-4,nt=e=>e<454?10:e<461.2?O(10,5.68,(e-454)/7.2):e<472?5.68:e<479.2?O(5.68,1.36,(e-472)/7.2):1.36,rt=(e,t)=>{if(t>Ze||t<$e().zh)return 1e9;let n=Je(t);return m(e-n)/x(Je(t-1)-n,1)},it=(()=>{let e=-440,t=Ze;for(let n=0;n<40;n++){let n=(e+t)/2,r=Je(n);x(r,n)>H.out(f(n,r))?e=n:t=n}let n=Je(e);return{x:n,z:e,t:f(e,n),r:x(n,e)}})(),at=(e,t)=>{let n=x(e,t),r=f(t,e),i=H.out(r),a=Ve(r),o=Ne(e,t),s=qe(n,r,a),c=Ye(e,t,n,i,a,o,s),l=rt(e,t);if(l<420){let n=et(t),r=l+(M(e/23+7.7,t/23+3.1,2)-.5)*3.2*k(it.z-4,it.z-40,t),i=O(1.6,De-zt.out,k(it.z-30,it.z-2,t)),a=r<4.5?n-i:r<8?n-i+(r-4.5)*(i/3.5):r<12?n+(r-8)*.14:D(c,n+.56-(r-12)*.5,n+.56+(r-12)*.5);c=O(c,a,k(Qe.zh,Qe.zh+30,t))}c=O(c,10-.06*k(439,443,n),k(47*E,43*E,m(je(r,b/2)))*(1-k(452,470,n)));let u=24+70*k(.35,.7,M(r*6+4,1.5,2)),d=m(je(r,b/2))<41*E,p=-1.2-h(60,g(0,-s)*.035)-4*k(0,60,-s)+(M(e/23,t/23,3)-.5)*2.2*k(0,30,-s);if(c=O(p,c,k(-u*(d?.05:.5),u*(d?.2:.5),s)),n>440&&n<487){let e=m(je(r,b/2)),t=k(52*E,45*E,e)*k(43.03*E,43.35*E,e)*(1-k(480,487,n));t>0&&(c=O(c,g(c,nt(n)-.45),t))}{let n=x(e-Be[0]-14,t-Be[1]-14);n<95&&(c=g(c,O(14,-8,k(30,66,n))+(M(e/9,t/9,3)-.5)*3*k(24,44,n)))}for(let[n,r,i,a]of pt){let o=x(e-n,t-r)/i;o<1&&(c=g(c,-6+(a+6)*(1-o*o)**2*(.6+.8*M(e/300,t/300,3))))}return c},ot=(e,t)=>M(e/95+7,t/95+3,3),st=(e,t)=>[(M(e/190+1.3,t/190+5.1,2)-.5)*.9,(M(e/140+9.7,t/140+2.2,2)-.5)*.7],ct=e=>{let t=440+(e+.5)*62;return g(6,y(T*t/(70+50*j(e,7))))},lt=(e,t)=>{let n=x(e,t),r=f(t,e),i=st(e,t),a=(n-H.out(r)-24)/62+i[0],o=_(a),s=ct(o),c=(r/T+1)*s+j(o,3)+i[1],l=_(c);return{b:o,s:(l%s+s)%s,u:a,v:c,edge:h(h(a-o,1-a+o)*62,h(c-l,1-c+l)*T*(440+(o+.5)*62)/s)}},ut=(e,t,n)=>{let r=ct(n),i=((t-j(n,3))/r-1)*T,a=440+e*62,o=a*u(i),s=a*l(i);for(let c=0;c<4;c++){let c=st(o,s);i=((t-j(n,3)-c[1])/r-1)*T,a=H.out(i)+24+(e-c[0])*62,o=a*u(i),s=a*l(i)}return[o,s]},dt=[1,1,2,3,3,5,6,4,4,0],U=new Map,ft=(e,t)=>{let n=e*4096+t,r=U.get(n);if(!r){let[i,a]=ut(e+.5,t+.5,e),o=x(i,a),s=f(a,i),c=j(e*31+5,t),l=We(s)-o,u=e>=0&&l>60&&m(je(s,b/2))>50*E&&rt(i,a)>45&&ot(i,a)<.6&&M(i/170+4,a/170+8,3)+.25*(1-k(500,900,o))>.4;U.set(n,r={kind:u?dt[_(j(t*17+3,e*7+1)*10)]:0,id:c,x:i,z:a,farm:u})}return r},pt=[[-3900,1150,620,95],[-4700,-900,480,70],[-3e3,2700,380,50],[3600,2500,700,110],[900,4700,560,80],[4800,-200,520,85]],mt=[-430,760];new Float32Array([0,6,1300,0,40,0,0,12,1150,0,44,0,0,26,1e3,0,50,0,0,44,850,0,58,0,0,60,700,0,64,0,0,50,545,0,68,0,0,34,405,0,72,0,0,22,285,0,76,0,0,20,185,0,80,0,8,30,110,0,88,0,29,66,34,0,92,0,44,84,-8,0,96,0,15,100,-42,0,98,0,-29,112,-34,0,96,0,-30,84,-110,60,50,-80,10,50,-190,120,14,-290,116,32,-288,200,9,-330,205,26,-335,230,14,-400,215,26,-400,190,60,-700,215,45,-540,150,150,-1100,195,100,-690,112,230,-1330,160,165,-830,-60,230,-1250,105,230,-950,-200,150,-900,45,285,-1040,-40,60,-500,0,330,-1090,0,30,0]);let ht={RG:636e4,RT:644e4,BR:[5802e-9,13558e-9,331e-7],BM:85e-7,BME:95e-7,BO:[65e-8,1881e-9,85e-9],HR:8e3,HM:1200},gt=()=>{let{RG:e,RT:t,BR:n,BM:r,BME:i,BO:a,HR:o,HM:s}=ht,c=[0,e+30,0],d=t=>{let n=x(t[0],t[1],t[2])-e;return[S(-n/o),S(-n/s),g(0,1-m(n-25e3)/15e3)]},f=(e,t,n)=>{let r=e[0]*t[0]+e[1]*t[1]+e[2]*t[2],i=e[0]*e[0]+e[1]*e[1]+e[2]*e[2]-n*n,a=r*r-i;return a<0?-1:-r+p(a)},_=(e,t,n)=>{let r=e[0]*t[0]+e[1]*t[1]+e[2]*t[2],i=e[0]*e[0]+e[1]*e[1]+e[2]*e[2]-n*n,a=r*r-i;return a<0||r>0?-1:-r-p(a)},v=(e,r,o)=>{let s=f(e,r,t)/o,c=[0,0,0];for(let t=0;t<o;t++){let n=(t+.5)*s,i=d([e[0]+r[0]*n,e[1]+r[1]*n,e[2]+r[2]*n]);c[0]+=i[0]*s,c[1]+=i[1]*s,c[2]+=i[2]*s}return[0,1,2].map(e=>S(-(n[e]*c[0]+i*c[1]+a[e]*c[2])))},y=[x(Oe[0],Oe[2]),Oe[1],0],C=v(c,y,64),w=[0,0,0],E=[0,0,0];for(let o=0;o<8;o++)for(let s=0;s<16;s++){let m=1-2*(o+.5)/8,h=p(1-m*m),g=(s+.5)/16*T,x=[h*u(g),m,h*l(g)],C=_(c,x,e);C<0&&(C=f(c,x,t));let D=[0,0,0],O=C/24;for(let e=0;e<24;e++){let t=(e+.5)*O,o=[c[0]+x[0]*t,c[1]+x[1]*t,c[2]+x[2]*t],s=d(o),l=v(o,y,10);D[0]+=s[0]*O,D[1]+=s[1]*O,D[2]+=s[2]*O;for(let e=0;e<3;e++){let t=S(-(n[e]*D[0]+i*D[1]+a[e]*D[2])),o=n[e]*s[0]+r*s[1];w[e]+=t*o*l[e]*O/(512*b)*4*b/(4*b),E[e]+=t*o*O/128}}}return{Ts:C,PSI:[0,1,2].map(e=>w[e]/(1-h(E[e],.9)))}},_t=`
const PI = 3.14159265;
const LV = ${L}; // quality.js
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
`,vt=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
  let uv = fc.xy / ${_e}.;
  return vec4f(tf(uv, 4., 7), tw(uv, 16.).x, vein(uv), tf(uv, 96., 3));
}
// N: slopes of two height fields: rg fine grain and pores, ba fractured rock
@fragment fn fsN(@builtin(position) fc: vec4f) -> @location(0) vec4f {
  let uv = fc.xy / ${_e}.; let e = 1. / 1024.;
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
  let g = fc.xy / ${ge}.; let tile = i32(g.x) + 4 * i32(g.y); var p = fract(g); p.y = 1. - p.y;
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
`,yt=e=>_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

const RG = ${ht.RG}.; const RT = ${ht.RT}.; const BR = vec3f(${ht.BR}); const BM = ${ht.BM}; const BME = ${ht.BME}; const BO = vec3f(${ht.BO});
const PSI = vec3f(${e.PSI}); const SE = ${w(Oe[1])};
fn dens(p: vec3f) -> vec3f { let h = length(p) - RG; return vec3f(exp(-h / ${ht.HR}.), exp(-h / ${ht.HM}.), max(0., 1. - abs(h - 25000.) / 15000.)); }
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
`,bt=_t+`
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var sRep: sampler;
@group(0) @binding(2) var sLin: sampler;
@group(0) @binding(3) var tSky: texture_2d<f32>;
@group(0) @binding(4) var tNoiseA: texture_2d<f32>;
@group(0) @binding(5) var tSrc: texture_cube<f32>;

const E0 = 16.;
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
`,xt=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
  let p = fc.xy / ${ye}.; let t = u.x; let e = 1. / 512.;
  let h = hgt(p, t); let sl = vec2f(hgt(p + vec2f(e, 0.), t) - h, hgt(p + vec2f(0., e), t) - h) / e * .012;
  let c = pow(sat(caus(p, t * 1.4) * .32), 1.7) * 2.6;
  // filaments: thin bright threads drifting along +x
  let q = vec2f(p.x - t * .03, p.y); var f = 0.;
  for (var i = 1; i <= 3; i++) { let fi = f32(i); let y = q.y * 6.283 * fi * 2. + 1.7 * sin(q.x * 6.283 * fi + fi * 2.1 + .5 * sin(t * .21 + fi)) + .6 * sin(q.x * 6.283 * 3. * fi + t * .13); f += pow(sat(1. - abs(sin(y)) * 3.5), 3.) * (.5 + .5 * sin(q.x * 6.283 * (fi + 1.) + fi)) / fi; }
  return vec4f(sl, c, f);
}
`,W={MARBLE:0,PAVE:1,PLASTER:2,GOLD:3,QUAY:4,FLOOR:5,WINDOW:6,BARK:7,ALLOY:8,TRIM:9,TERRAIN:10,CORE:11,TERRACE:12,GROUND:13,STEP:14,ROCK:15,FALL:16,SEA:17,LEAF:32},St={OLIVE:0,BROAD:1,PINE:2,CYPRESS:3,BLOSSOM:4,HYDRANGEA:5,TRAIL:6,LAVENDER:7,VLEAF:8,VBLOSSOM:9},Ct=_t+`
struct Inst { p: vec4f, q: vec4f, tint: u32, ty: u32, rad: f32, sy: f32 }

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
`,wt=_t+`
struct Inst { p: vec4f, q: vec4f, tint: u32, ty: u32, rad: f32, sy: f32 }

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
  ${me}@builtin(position) clip: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) uv: vec3f, @location(3) ao: f32,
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
    wp.y = seaWave(wp.xz, clamp(vec4f(2.) - length(lp.xz) * ${(.03400000000000003*he).toFixed(4)} * vec4f(.1765, .2857, .4615, .75), vec4f(0.), vec4f(1.))).x;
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
`,Tt=wt+`
// foliage casts by coverage: the atlas is read near the mip matching the shadow texel, so the cutout becomes the
// sprig's soft shape and doesn't crawl in the wind
@fragment fn fsLeaf(i: VO) {
  let tile = max(i.mi.x, 32u) - 32u;
  // mip chosen by hand for one trilinear tap (the shared sampler is anisotropic, wasted here)
  let lv = max(log2(max(length(dpdx(i.uv.xy)), length(dpdy(i.uv.xy))) * ${502*ge/512}.) - .7, 0.);
  let a = textureSampleLevel(tLeaf, sLin, atlasUV(tile, i.uv.xy), lv).a * cardRim(i.uv.xy, tile);
  if (i.mi.x >= 32u && a < select(.27, .36, onWall(tile))) { discard; }
  // LOD cross-fade with the G-buffer's dither, fixed to map texels so the filter blends it
  let fb = i.mi.y;
  if ((fb & 127u) != 127u) { let f = f32(fb & 127u) / 127.; let d = fract(dot(floor(i.clip.xy), vec2f(.7548777, .5698403))); if ((fb & 128u) != 0u) { if (d < 1. - f) { discard; } } else if (d >= f) { discard; } }
}
// crystal and glass cast a checkerboard the soft filter turns into a pale shadow
@fragment fn fsCrystal(i: VO) { let p = vec2u(i.clip.xy); if (((p.x + p.y) & 1u) == 0u) { discard; } }
@fragment fn fsGlass(i: VO) { let p = vec2u(i.clip.xy); if ((p.x & 1u) + (p.y & 1u) != 0u) { discard; } }
`,Et=wt+`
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
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - ${pe}) { discard; }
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
      let d = p.y - select(${De}, 0., i.uv.x > .5); let B = tri(tNoiseA, p, dx, dy, w, .8);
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
      if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - ${pe}) { discard; }
    }
  }
}
`,Dt=Et.replace(/discard;/g,``)+`
@fragment fn fsPre(i: VO) {
  let tile = max(i.mi.x, 32u) - 32u; let uvx = dpdx(i.uv.xy) * .245; let uvy = dpdy(i.uv.xy) * .245; let lq = vec2f(1., 2.);
  let c = textureSample(tLeaf, sLin, atlasUV(tile, i.uv.xy));
  if (i.mi.x >= 32u) {
    let wall = onWall(tile); let ex = dot(uvx * lq, uvx * lq); let ey = dot(uvy * lq, uvy * lq);
    let lod = max(0., .5 * log2(select(max(ex, ey), min(ex, ey), wall) * 4194304.));
    if (c.a * cardRim(i.uv.xy, tile) < .5 - .05 * min(lod, 4.) - select(${pe}, 0., wall)) { discard; }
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
`,Ot=`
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
  if (inMap(view.sm[1], p) < .985) { return shTap(tSh1, view.sm[1], p + n * ((.1 + .3 * so) * ${8192/z[1]}.), 1.5 / ${z[1]}.); }
  if (inMap(view.sm[2], p) < .985) { return shTap(tSh2, view.sm[2], p + n * ((.5 + 1.5 * so) * ${4096/z[2]}.), 1.3 / ${z[2]}.); }
  if (inMap(view.sm[3], p) < .985) { return shTap(tSh3, view.sm[3], p + n * ((4. + 8. * so) * ${2048/z[3]}.), 1.2 / ${z[3]}.); }
  return 1.;
}
fn shadow(p: vec3f, n: vec3f) -> f32 {
  let so = 1. - sat(dot(n, view.sun.xyz));
  if (LV > 1) { return farShadow(p, n, so); } // Low: no cascade, baked maps only
  let e = inMap(view.sm[0], p);
  if (e >= .96) { return farShadow(p, n, so); }
  let s = shTap(tSh0, view.sm[0], p + n * (.03 + .08 * so), 1.6 / ${B||2048}.);
  if (e > .84) { return mix(s, farShadow(p, n, so), (e - .84) / .12); }
  return s;
}
`,kt=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
`,At=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
`,jt=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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

const E0 = 16.;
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
`+Ot+`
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
  let o1 = sat((textureSampleLevel(tTop, sLin, uv, ${2-be}.).r - q.y - .4) / 5.);
  let o2 = sat((textureSampleLevel(tTop, sLin, uv, ${4-be}.).r - q.y - .8) / 10.);
  let o3 = sat((textureSampleLevel(tTop, sLin, uv, ${5.5-be}).r - q.y - 1.5) / 22.);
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
  let r = length(wp.xz); let wl = select(0., ${De}, r < 432.); let dep = wl - wp.y;
  var cz = 0.; let pu = pulseAt(r);
  if (dep > -2.6 && (r < 432. || wp.y < 2.2)) {
    // two caustic layers at unrelated scales and angles, warped so they never repeat; mip by pixel size against sizzle
    let q0 = wp.xz + L.xz * dep * 1.1; let wv = textureSampleLevel(tNoiseA, sRep, q0 / 83., 0.).rg - .5; let q = q0 + wv * 7.;
    let cl = max(log2(max(dist * view.up.w * view.res.w * 150., 1.)) - ${Math.log2(512/ye)}., 0.); // minus a smaller wave tile's missing levels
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
`,Mt=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
`,Nt=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
`,Pt=wt+`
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

const E0 = 16.;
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
`+Ot+`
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

fn viewZ(uv: vec2f) -> f32 { return view.fwd.w / max(textureLoad(tDepth, vec2i(clamp(uv, vec2f(0.), vec2f(.9999)) * view.res.xy), 0), 1e-7); }
fn worldAt(uv: vec2f, z: f32) -> vec3f { let ndc = uv * vec2f(2., -2.) + vec2f(-1., 1.) - view.jit.xy; return view.cam.xyz + (view.fwd.xyz + view.right.xyz * ndc.x * view.right.w + view.up.xyz * ndc.y * view.up.w) * z; }
fn toUV(p: vec3f) -> vec3f { let c = view.vp * vec4f(p, 1.); return vec3f(c.x / c.w * .5 + .5, .5 - c.y / c.w * .5, c.w); }
// SSR for water off the mirror plane (ring pool, sea): march in growing steps, refine, fade at screen edges
fn ssr(p: vec3f, r: vec3f, nz: f32) -> vec4f {
  var t = .4; var st = .5 + nz * .5; var hit = false; var q = vec3f(0.);
  for (var k = 0; k < ${Ee}; k++) {
    t += st; q = toUV(p + r * t);
    if (q.z <= 0. || q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) { return vec4f(0.); }
    let d = viewZ(q.xy);
    if (q.z > d + .02) { if (q.z - d < max(st * 2.5, 1.5)) { hit = true; } break; }
    st *= ${R(1.28,1.48,1.48)};
  }
  if (!hit) { return vec4f(0.); }
  var lo = t - st; var hi = t;
  for (var k = 0; k < 5; k++) { let m = (lo + hi) * .5; q = toUV(p + r * m); if (q.z > viewZ(q.xy)) { hi = m; } else { lo = m; } }
  q = toUV(p + r * hi);
  let e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y));
  return vec4f(textureSampleLevel(tScene, sLin, q.xy, 0.).rgb, ss(0., .08, e));
}
struct FO { @location(0) c: vec4f }
`,Ft=_t+`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
  for (var k = 0; k < ${Ee}; k++) {
    t += st; q = toUV(p + R * t);
    if (q.z <= 0. || q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) { return vec4f(0.); }
    let d = viewZ(q.xy);
    if (q.z > d + .03) { if (q.z - d < max(st * 2.5, 1.)) { hit = true; } break; }
    st *= ${R(1.3,1.5,1.5)};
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
`,It=`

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
  if (kind < 2u && abs(p.y - ${De}) < .05 && view.misc.y < .5 && view.pulse.w > 0.) {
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
    let tp = view.pulse.x; let amt = select(pow(ss(7.5, 12., tp), 1.6), 2.3 * exp(-tp / .2), tp < 6.);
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
`,Lt=(e,t=50)=>{let n=u(t*E),r=e.length,i=[],a=[];for(let t=0;t<r-1;t++){let n=e[t+1][0]-e[t][0],r=e[t+1][1]-e[t][1],a=x(n,r)||1;i.push([-r/a,n/a,a])}for(let e=0;e<r-1;e++){let t=t=>{let r=i[e],a=i[t];if(!a||!a[2]||r[0]*a[0]+r[1]*a[1]<n)return r;let o=r[0]+a[0],s=r[1]+a[1],c=x(o,s)||1;return[o/c,s/c]};a.push([t(e-1),t(e+1)])}return a},Rt=1440,zt={moat:3.2,mid:3,ch:4.6,out:2.8};function Bt(){let e=new F(1<<17),t=L>1,n=(e,n,r)=>{let i=t?[[0,r,W.QUAY],[0,10,W.TRIM],[-.07,10.3,W.TRIM],[.66,10.3,W.TRIM],[.66,10,W.GROUND]]:[[0,r,W.QUAY],[0,9.98,W.TRIM],[-.07,10.03,W.TRIM],[-.07,10.26,W.TRIM],[-.03,10.3,W.TRIM],[.62,10.3,W.TRIM],[.66,10.26,W.TRIM],[.66,10,W.GROUND]];return(n>0?i:i.reverse().map((e,t,n)=>[e[0],e[1],t<n.length-1?n[t+1][2]:W.GROUND])).map(t=>[e+t[0]*n,t[1],t[2]])},r=[`moat`,`civ`,`mid`,`chi`,`cho`,`gar`,`out`],i=null;for(let a=0;a<=Rt;a++){let o=a/Rt*T,s=u(o),c=l(o);if(t&&a%3&&m(je(o,it.t))*it.r>20.4)continue;let d=r.map(e=>H[e](o)),f=r.map(e=>(H[e](o+.001)-H[e](o-.001))/.002),p=d.map((e,t)=>{let n=f[t]*s-e*c,r=f[t]*c+e*s,i=x(n,r);return[r/i,-n/i]}),h=[],g=[],_=(e,t)=>{for(let n of e)h.push(n),g.push(t)};_([[85,zt.moat,W.FLOOR]],-1),_(n(d[0],1,zt.moat),0),_(n(d[1],-1,zt.mid),1),h[h.length-1][2]=W.FLOOR,_(n(d[2],1,zt.mid),2),_(n(d[3],-1,zt.ch),3),h[h.length-1][2]=W.FLOOR,_(n(d[4],1,zt.ch),4),_(n(d[5],-1,zt.out),5),h[h.length-1][2]=W.FLOOR;let v=m(je(o,it.t))*it.r<8.4,y=n(d[6],1,zt.out);_(v?y.map((e,t)=>[d[6]+.66*t/(y.length-1),zt.out,W.FLOOR]):y,6);let b=Lt(h),S=[];for(let t=0;t<h.length-1;t++){let n=h[t],r=h[t+1];e.mat=n[2],e.ea=0;let i=(t,r,i)=>{let a=i<0?[s,c]:p[i],o=n[2]===W.QUAY?.62+.38*k(3,7.5,t[1]):n[2]===W.FLOOR?.8:1;return e.v(t[0]*s,t[1],t[0]*c,r[0]*a[0],r[1],r[0]*a[1],o)};S.push(i(n,b[t][0],g[t]),i(r,b[t][1],g[t+1]<0?g[t]:g[t+1]))}if(i)for(let t=0;t<S.length;t+=2)x(h[t/2][0]-h[t/2+1][0],h[t/2][1]-h[t/2+1][1])>1e-4&&e.quad(i[t],S[t],S[t+1],i[t+1]);i=S}return e.build()}let Vt=[21,43.5],G={r0:92,y0:14,r1:58,y1:40,hw:6},Ht=e=>O(G.y0,G.y1,D((G.r0-e)/(G.r0-G.r1),0,1));function Ut(){let e=new F(65536),t=(e,t,n)=>[[e,t,W.MARBLE],[e,n-.3,W.TRIM],[e-.05,n-.2,W.TRIM],[e-.2,n-.15,W.TRIM],[e-.25,n-.5,W.TRIM],[e-1,n-.5,W.TRIM],[e-1,n+.42,W.TRIM],[e-1.04,n+.46,W.TRIM],[e-1.36,n+.46,W.TRIM],[e-1.4,n+.42,W.TRIM],[e-1.4,n,W.PAVE]],n=(e,t)=>[[e+2.4,t,W.TRIM],[e+2.4,t-.45,W.TRIM],[e,t-.45,W.MARBLE]],r=[[56.6,40,W.PAVE],[44.2,40,W.TRIM],[44.2,40.32,W.TRIM],[44.16,40.36,W.TRIM],[43.54,40.36,W.TRIM],[43.5,40.32,W.TRIM],[43.5,39.2,W.FLOOR],[21,39.2,W.MARBLE],[21,41.9,W.TRIM],[20.95,42,W.TRIM],[20.8,42.05,W.TRIM],[20.75,41.7,W.TRIM],[20.1,41.7,W.TRIM],[20.1,42.2,W.PAVE],[15.5,42.2,W.MARBLE],[15.5,44.3,W.TRIM],[15.45,44.4,W.TRIM],[15.3,44.45,W.TRIM],[15.25,44.1,W.TRIM],[14.6,44.1,W.TRIM],[14.6,44.6,W.PAVE],[9.6,44.6,W.GOLD],[9.6,45.3,W.GOLD],[9.5,45.4,W.GOLD],[8.3,45.4,W.GOLD],[8.3,44.4,W.GOLD]];e.lathe(r,{seg:144,ao:(e,t)=>t<39.9?.75:1});let i=new F(16384),a=G.hw,o=e=>w(h(a/e,1)),s=[[85,3.2,W.QUAY],...t(85,3.2,20).slice(1),[72.9,20,W.TRIM],...n(70.5,20),...t(70.5,19.55,30).slice(1),[60.4,30,W.TRIM],...n(58,30),...t(58,29.55,40).slice(1),[56.6,40,W.PAVE]];i.lathe(s,{seg:40,a0:e=>o(e),a1:e=>b/3-o(e),ao:(e,t)=>e>84.9?.62+.38*k(3,7.5,t):1});for(let e of[0,1]){let t=e?b/3:0,n=u(t),r=l(t),o=e?l(t):-l(t),c=e?-u(t):u(t);i.mat=W.MARBLE;for(let e=0;e<s.length-1;e++){let t=s[e],l=s[e+1];if(m(t[0]-l[0])<1e-4)continue;let u=(e,t)=>{let s=p(e*e-a*a);return i.v(n*s+o*a,t,r*s+c*a,-o,0,-c,.8)};i.quad(u(t[0],t[1]),u(l[0],l[1]),u(l[0],2),u(t[0],2))}}let c=i.build();for(let t=0;t<6;t++)e.add(c,0,0,0,-ke[t]);return e.build()}let Wt=[75,27];function Gt(e){let t=new F(8192),n=G.hw,r=y((G.y1-G.y0)/.18),i=(G.r0-G.r1)/r;if(t.fr=[-Wt[0],-Wt[1],0,1,0,1],t.mat=W.STEP,e)t.eb=255,t.quad(t.v(G.r0,G.y0,-n,0,1,0,.85),t.v(G.r0,G.y0,n,0,1,0,.85),t.v(G.r1,G.y1,n,0,1,0,.85),t.v(G.r1,G.y1,-n,0,1,0,.85)),t.eb=0;else for(let e=0;e<r;e++){let r=G.r0-e*i,a=G.y0+e*.18;t.quad(t.v(r,a,-n,1,0,0,.7),t.v(r,a,n,1,0,0,.7),t.v(r,a+.18,n,1,0,0,1),t.v(r,a+.18,-n,1,0,0,1)),t.quad(t.v(r,a+.18,-n,0,1,0,1),t.v(r,a+.18,n,0,1,0,1),t.v(r-i,a+.18,n,0,1,0,.75),t.v(r-i,a+.18,-n,0,1,0,.75))}t.mat=W.PAVE,t.quad(t.v(G.r1,40,-n,0,1,0),t.v(G.r1,40,n,0,1,0),t.v(56.5,40,n,0,1,0),t.v(56.5,40,-n,0,1,0)),t.mat=W.QUAY,t.quad(t.v(G.r0,G.y0,-n-.6,1,0,0),t.v(G.r0,G.y0,n+.6,1,0,0),t.v(G.r0,3,n+.6,1,0,0,.6),t.v(G.r0,3,-n-.6,1,0,0,.6));for(let r of[-1,1]){let i=r*(n-.03),a=r*(n+.6),o=e=>Ht(e)+.95,s=e?6:24;for(let e=0;e<s;e++){let n=O(G.r0,G.r1-1,e/s),c=O(G.r0,G.r1-1,(e+1)/s),l=o(n),u=o(c);t.mat=W.MARBLE,t.quad(t.v(n,l,a,0,0,r),t.v(c,u,a,0,0,r),t.v(c,2,a,0,0,r,.6),t.v(n,2,a,0,0,r,.6)),t.quad(t.v(n,l,i,0,0,-r),t.v(c,u,i,0,0,-r),t.v(c,u-1.2,i,0,0,-r,.6),t.v(n,l-1.2,i,0,0,-r,.6)),t.mat=W.TRIM,t.quad(t.v(n,l+.06,i+r*.05,-.315,.8,-r*.4),t.v(c,u+.06,i+r*.05,-.315,.8,-r*.4),t.v(c,u+.06,a-r*.05,-.315,.8,r*.4),t.v(n,l+.06,a-r*.05,-.315,.8,r*.4)),t.quad(t.v(n,l+.06,i+r*.05,-.315,.8,-r*.4),t.v(c,u+.06,i+r*.05,-.315,.8,-r*.4),t.v(c,u,i,0,.2,-r),t.v(n,l,i,0,.2,-r)),t.quad(t.v(n,l+.06,a-r*.05,-.315,.8,r*.4),t.v(c,u+.06,a-r*.05,-.315,.8,r*.4),t.v(c,u,a,0,.2,r),t.v(n,l,a,0,.2,r))}}return t.build()}function Kt(e,t){let n=new F(256);return n.ec=t?255:0,n.lathe(e,{seg:6,flat:!0,a0:b/6,a1:b/6+T}),n.build()}let qt=e=>.3*C(l(b*C(e,.62)),.75)*(1-.2*e);function Jt(){let e=new F(512),t=qt,n=e=>-.22*e*e;e.ea=1,e.eb=23;for(let r of[1,-1])for(let i of[1,-1])for(let a=0;a<9;a++){let o=a/9,s=(a+1)/9,c=(o+s)/2,u=e=>.045*l(b*C(e,.6))+.004,d=[0,o,n(o)+r*u(o)],f=[0,s,n(s)+r*u(s)],p=[i*t(o),o,n(o)-.02*l(b*o)],m=[i*t(s),s,n(s)-.02*l(b*s)],h=[i*(t(c)*.52),c,n(c)+r*u(c)*.72],g=(t,n,i)=>{let a=P(ae([n[0]-t[0],n[1]-t[1],n[2]-t[2]],[i[0]-t[0],i[1]-t[1],i[2]-t[2]]));a[2]*r<0&&(a=[-a[0],-a[1],-a[2]]),e.tri(e.v(t[0],t[1],t[2],a[0],a[1],a[2]),e.v(n[0],n[1],n[2],a[0],a[1],a[2]),e.v(i[0],i[1],i[2],a[0],a[1],a[2]))};g(d,f,h),g(f,m,h),g(m,p,h),g(p,d,h)}return e.build()}function Yt(){let e=new F(512),t=qt,n=e=>-.22*e*e;e.mat=W.GOLD;for(let r of[1,-1]){let i=[];for(let e=0;e<=18;e++){let a=e/18;i.push([r*t(a),a,n(a)-.02*l(b*a),.0045])}e.tube(i,4,!1)}return e.build()}let K={h:78,r0:3.3,r1:2.75,tip:9},Xt=[80,88,72,80,72,88],Zt=e=>e<K.h-K.tip?O(K.r0,K.r1,e/(K.h-K.tip)):K.r1*(K.h-e)/K.tip;function Qt(){let e=new F(8192);e.lathe([[10.5,zt.mid-.2,W.QUAY],[10.5,7.6,W.TRIM],[10.42,7.7,W.TRIM],[9.3,7.7,W.QUAY],[9.3,9.2,W.TRIM],[9.22,9.3,W.TRIM],[7.6,9.3,W.MARBLE],[7.6,11.2,W.TRIM],[7.5,11.3,W.PAVE],[5.2,11.3,W.TRIM],[5.2,12.1,W.TRIM],[5.1,12.2,W.TRIM],[4.3,12.2,W.GOLD],[4.3,12.7,W.GOLD],[4.2,12.8,W.GOLD],[3.2,12.8,W.GOLD]],{seg:40,ao:(e,t)=>t<8?.62+.38*k(3,7.5,t):1}),e.mat=W.GOLD;let t=[];for(let e=0;e<=150;e++){let n=e/150,r=12.8+n*(K.h-4),i=n*4.5*T,a=Zt(r-12.6)*.92+.3;t.push([a*u(i),r,a*l(i),.2*(1-.5*n)])}e.tube(t,6,!1);let n=12.6+K.h;for(let t=0;t<6;t++){let r=t/6*T,i=[];for(let e=0;e<=8;e++){let t=e/8,a=n-K.tip-2+t*(K.tip+3.2),o=(K.r1+.35)*C(1-t,.7)+.05;i.push([o*u(r),a,o*l(r),.07])}e.tube(i,4)}for(let[t,r]of[[n-K.tip-2,K.r1+.35],[n-K.tip*.45,K.r1*.62]]){let n=[];for(let e=0;e<=18;e++){let i=e/18*T;n.push([r*u(i),t,r*l(i),.07])}e.tube(n,4,!1)}return e.build()}function $t(){let e=new F(256);return e.mat=W.TRIM,e.box(-1.1,0,-1.1,1.1,1.5,1.1,.07,!1),e.mat=W.GOLD,e.box(-1.13,1.15,-1.13,1.13,1.27,1.13,.02),e.mat=W.TRIM,e.box(-.85,1.5,-.85,.85,1.75,.85,.06),e.build()}let en=2.6;function tn(e){let t=new F(512);t.mat=W.TRIM;let n=e?0:.035;return t.box(-.24,0,-.24,.24,1.12,.24,n,!1),t.box(-.3,1.12,-.3,.3,1.24,.3,n*.8),e||(t.box(-.2,1.24,-.2,.2,1.36,.2,.05),t.box(-.28,0,-.28,.28,.16,.28,.03,!1)),t.box(.24,.95,-.09,2.3600000000000003,1.06,.09,n*.7),t.box(.24,.06,-.08,2.3600000000000003,.17,.08,n*.7),e||(t.mat=W.GOLD,t.box(.24,.9,-.03,2.3600000000000003,.95,.03,.01),t.box(.24,.17,-.03,2.3600000000000003,.215,.03,.01)),t.build()}function nn(e){let t=new F(512),n=.22,r=.9,i=e?1:4,a=2.08/i;t.eb=28,t.ea=1;for(let e of[1,-1])for(let o=0;o<i;o++){let i=.26+o*a,s=[i+a/2,1.12/2,e*.055],c=[[i,n,e*.012],[i+a,n,e*.012],[i+a,r,e*.012],[i,r,e*.012]];for(let n=0;n<4;n++){let r=c[n],i=c[(n+1)%4],a=P(ae([i[0]-r[0],i[1]-r[1],i[2]-r[2]],[s[0]-r[0],s[1]-r[1],s[2]-r[2]]));a[2]*e<0&&(a=a.map(e=>-e)),t.tri(t.v(r[0],r[1],r[2],a[0],a[1],a[2]),t.v(i[0],i[1],i[2],a[0],a[1],a[2]),t.v(s[0],s[1],s[2],a[0],a[1],a[2]))}}return t.build()}function rn(e,t,n,r,i,a,o,s,c,d,f,p=0){let _=x(r-t,i-n),v=(r-t)/_,S=(i-n)/_,C=-S,w=v,T=e=>O(o,s,e/_)+c*l(b*e/_),E=h(1.5,_*.06),D=(_-E*(d+1))/d,k=(p?0:De)+.5,A=[[0,f]];for(let e=0;e<d;e++){let t=E+e*(D+E),n=t+D/2,r=h(T(n)-.75-k,D*.5);A.push([t,f],[t,k]);for(let e=1;e<14;e++){let t=b*(1-e/14);A.push([n+u(t)*D/2,k+l(t)*r])}A.push([t+D,k],[t+D,f])}A.push([_,f]);let j=(r,i,a,o,s,c,l)=>e.v(t+v*r+C*i,a,n+S*r+w*i,v*o+C*c,s,S*o+w*c,l),ee=Lt(A.map(e=>[e[0],-e[1]]),40);for(let t=0;t<A.length-1;t++){let n=A[t],r=A[t+1],i=ee[t][0],o=ee[t][1];if(e.mat=W.QUAY,e.ea=p?255:0,x(n[0]-r[0],n[1]-r[1])>1e-4&&(n[1]>f+.01||r[1]>f+.01)&&e.quad(j(n[0],-a,n[1],i[0],-i[1],0,.5),j(n[0],a,n[1],i[0],-i[1],0,.5),j(r[0],a,r[1],o[0],-o[1],0,.5),j(r[0],-a,r[1],o[0],-o[1],0,.5)),m(n[0]-r[0])>1e-4)for(let t of[-1,1])e.quad(j(n[0],t*a,n[1],0,0,t,.85),j(r[0],t*a,r[1],0,0,t,.85),j(r[0],t*a,T(r[0])-.34,0,0,t,.95),j(n[0],t*a,T(n[0])-.34,0,0,t,.95))}e.ea=0;let M=g(8,y(_/2.5)),te=[[-.5,0],[-.5,.3],[-.46,.34],[.08,.34],[.12,.3],[.12,-.02],[.06,-.1],[0,-.34]],ne=Lt(te);for(let t=0;t<M;t++){let n=_*t/M,r=_*(t+1)/M,i=T(n),o=T(r);e.mat=W.PAVE,e.quad(j(n,-a+.5,i,0,1,0),j(n,a-.5,i,0,1,0),j(r,a-.5,o,0,1,0),j(r,-a+.5,o,0,1,0)),e.mat=W.TRIM;for(let t of[-1,1])for(let s=0;s<te.length-1;s++){let c=te[s],l=te[s+1],u=ne[s][0],d=ne[s][1];e.quad(j(n,t*(a+c[0]),i+c[1],0,u[1],t*u[0]),j(r,t*(a+c[0]),o+c[1],0,u[1],t*u[0]),j(r,t*(a+l[0]),o+l[1],0,d[1],t*d[0]),j(n,t*(a+l[0]),i+l[1],0,d[1],t*d[0]))}}return{L:_,ux:v,uz:S,vx:C,vz:w,top:T}}function an(){let e=[0],t=3.4;for(;e[e.length-1]<6800;){let n=e[e.length-1];e.push(n+t),t=n<3150?h(t*1.013,9):t*1.07}let n=e.length,r=Rt,i=1441,a=new Float32Array(n*i*3),o=new Float32Array(n*i*3),s=new Uint8Array(n*i*3);for(let t=0;t<=r;t++){let o=t%r/r*T,c=u(o),d=l(o),f=H.out(o)+.66;for(let r=0;r<n;r++){let n=f+e[r],o=(r*i+t)*3,l=n*c,u=n*d,p=n<3600?rt(l,u):1e9;a[o]=l,a[o+2]=u,a[o+1]=r===0&&p>8?10:at(l,u),s[o+1]=255*(1-k(7,18,p))}}let c=new Float32Array(n*i),d=new Float32Array(n*i),p=(e,t)=>D(e,0,n-1)*i+(t+r)%r;for(let e=0;e<n;e++)for(let t=0;t<=r;t++){let l=(e*i+t)*3,u=(h(e+1,n-1)*i+t)*3,d=(g(e-1,0)*i+t)*3,f=(e*i+(t+1)%r)*3,_=(e*i+(t+r-1)%r)*3,v=a[u]-a[d],y=a[u+1]-a[d+1],b=a[u+2]-a[d+2],S=a[f]-a[_],C=a[f+1]-a[_+1],w=a[f+2]-a[_+2];o[l]=C*b-w*y,o[l+1]=w*v-S*b,o[l+2]=S*y-C*v,c[e*i+t]=1-m(o[l+1])/(x(o[l],o[l+1],o[l+2])||1),s[l+2]=D(128+((a[p(e+2,t)*3+1]+a[p(e-2,t)*3+1]+a[p(e,t+2)*3+1]+a[p(e,t-2)*3+1])/4-a[l+1])*22,0,255)}for(let[e,t]of[[c,d],[d,c]])for(let a=0;a<n;a++)for(let n=0;n<=r;n++){let r=0;for(let t=-1;t<=1;t++)for(let i=-1;i<=1;i++)r+=e[p(a+t,n+i)];t[a*i+n]=r/9}for(let e=0;e<n*i;e++)s[e*3]=D(c[e]*400,0,255);let v=(t,n,o)=>{let c=a[(t*i+n%r)*3+1];if(o>1&&t>0&&e[t]<3600){let e=!1,r=c;for(let i=-o+1;i<o;i++)for(let c=-o+1;c<o;c++){let o=p(t+i,n+c)*3;s[o+1]>12&&(e=!0),a[o+1]<r&&(r=a[o+1])}e&&(c=r)}return c},y=(e,t,c,l,u,d)=>{let f=[],p=[];for(let n=e;n<t;n+=d)f.push(n);f.push(t);for(let e=c;e<l;e+=d)p.push(e);p.push(l);let m=new F((f.length+2)*(p.length+2)),h=d*2.5;m.mat=W.TERRAIN;let g=(e,t,c=0,l=0)=>{let f=(e*i+t%r)*3,p=v(e,t,d),g=a[f],_=a[f+2];if(c||l){let o=(D(e-c,0,n-1)*i+(t-l+r)%r)*3,s=g-a[o],u=_-a[o+2],d=x(s,u)||1;g+=s/d*h,_+=u/d*h,p-=h}return m.ea=s[f],m.eb=s[f+1],m.ec=s[f+2],m.v(g-u[0],p-u[1],_-u[2],o[f],o[f+1],o[f+2],1-.3*D((s[f+2]-128)/90,0,1))},_=f.map(e=>p.map(t=>g(e,t))),y=f.length,b=p.length;for(let e=0;e<y-1;e++)for(let t=0;t<b-1;t++)m.quad(_[e][t],_[e][t+1],_[e+1][t+1],_[e+1][t]);for(let[e,t]of[[0,-1],[y-1,1]]){if(f[e]===0)continue;let n=g(f[e],p[0],t,0);for(let r=1;r<b;r++){let i=g(f[e],p[r],t,0);m.quad(_[e][r-1],_[e][r],i,n),n=i}}for(let[e,t]of[[0,-1],[b-1,1]]){let n=g(f[0],p[e],0,t);for(let r=1;r<y;r++){let i=g(f[r],p[e],0,t);m.quad(_[r-1][e],_[r][e],i,n),n=i}}return m.build()},b=[],S=[0,150,420,900,1700,3200,1e9].map(t=>{let r=0;for(;r<n-1&&e[r]<t;)r++;return r});for(let e=0;e<S.length-1;e++)for(let t=0;t<16;t++){let n=S[e],c=S[e+1],l=t*r/16,u=(t+1)*r/16,d=u-l+1;if(c<=n)continue;let f=((n+c>>1)*i+(l+u>>1))*3,p=[a[f],a[f+1],a[f+2]];if(L){b.push({lods:(L>1?[2,4,8]:[1,2,4]).map(e=>y(n,c,l,u,p,e)),c:p});continue}let m=new F((c-n+1)*d+4);m.mat=W.TERRAIN;for(let e=n;e<=c;e++)for(let t=l;t<=u;t++){let n=(e*i+t)*3;m.ea=s[n],m.eb=s[n+1],m.ec=s[n+2],m.v(a[n]-p[0],a[n+1]-p[1],a[n+2]-p[2],o[n],o[n+1],o[n+2],1-.3*D((s[n+2]-128)/90,0,1))}for(let e=0;e<c-n;e++)for(let t=0;t<d-1;t++){let n=e*d+t;m.quad(n,n+1,n+d+1,n+d)}b.push({lods:[m.build()],c:p})}let C=(t,o)=>{let s=f(o,t);s<0&&(s+=T);let c=s/T*r,l=h(_(c),1439),u=c-l,d=x(t,o)-H.out(s)-.66;if(d<=0)return 10;let p=0,m=n-1;for(;m-p>1;){let t=p+m>>1;e[t]<=d?p=t:m=t}let g=D((d-e[p])/(e[m]-e[p]),0,1),v=(p*i+l)*3+1,y=(m*i+l)*3+1,b=a[v],S=a[v+3],C=a[y],w=a[y+3];return u>=g?b+u*(S-b)+g*(w-S):b+g*(C-b)+u*(w-C)},w=(t,i,a)=>{let o=f(i,t);o<0&&(o+=T);let s=o/T*r,c=h(_(s),1439),l=x(t,i)-H.out(o)-.66;if(l<=0)return 10;let u=0,d=n-1;for(;d-u>1;){let t=u+d>>1;e[t]<=l?u=t:d=t}let p=0;for(;p<S.length-2&&S[p+1]<=u;)p++;let m=S[p],g=S[p+1],y=m+_((u-m)/a)*a,b=h(y+a,g),C=_(c/90)*90,w=C+_((c-C)/a)*a,E=h(w+a,C+90),O=(s-w)/(E-w),k=D((l-e[y])/(e[b]-e[y]),0,1),A=v(y,w,a),j=v(y,E,a),ee=v(b,w,a),M=v(b,E,a);return O>=k?A+O*(j-A)+k*(M-j):A+k*(ee-A)+O*(M-ee)};return{chunks:b,heightAt:C,drawnAt:L>1?(e,t)=>w(e,t,2):C}}function on(e,t,n,r,i,a=Rt/2){e.mat=0,e.ea=i;let o=-1,s=-1;for(let i=0;i<=a;i++){let c=i%a/a*T,d=u(c),f=l(c),p=typeof t==`function`?t(c):t,m=typeof n==`function`?n(c):n,h=e.v(p*d,r,p*f,0,1,0),g=e.v(m*d,r,m*f,0,1,0);o>=0&&e.quad(o,h,g,s),o=h,s=g}e.ea=0}function sn(){let e=new F(65536);e.mat=W.SEA,e.ea=2;let t=192/he,n=e.v(0,0,0,0,1,0),r=null;for(let i=1.5;i<95e3;i*=1.034**he){let a=[];for(let n=0;n<=t;n++){let r=n/t*T;a.push(e.v(i*u(r),0,i*l(r),0,1,0))}for(let i=0;i<t;i++)r?e.quad(r[i],r[i+1],a[i+1],a[i]):e.tri(n,a[i],a[i+1]);r=a}return e.build()}function cn(){let e=new F(16384);e.mat=0;let t=(t,n,r,i)=>{let a=null;for(let o=0;o<=i;o++){let s=O(n,r,o/i),c=u(s),d=l(s),f=t.map((n,r)=>{let i=t[g(r-1,0)],a=t[h(r+1,t.length-1)],o=a[0]-i[0],s=a[1]-i[1];return e.eb=y(D(n[2],0,1)*255),e.ec=y(D(n[3],0,1)*255),e.v(n[0]*c,n[1],n[0]*d,-s*c,o,-s*d)});if(a)for(let n=0;n<t.length-1;n++)e.quad(a[n],f[n],f[n+1],a[n+1]);a=f}},n=(n,r,i,a,o)=>{let s=r-i,c=h(1,s/10),l=.1+.3*c,u=.5+2.9*c;for(let d=0;d<6;d++){let f=a?w(a/n)+.004:0,m=ke[d]+f,h=ke[d]+b/3-f,g=a?36:12,_=[[n-.24,r+.02],[n-.1,r+.03],[n,r-.02],[n+.05,r-.15]];for(let e=1;e<=6;e++){let t=e/6;_.push([n+.05+l*p(t),r-.15-(s-.15)*t])}e.ea=3,t(_.map(e=>[e[0],e[1],(e[1]-i)/16,(r+.03-e[1])/16]),m,h,g),e.ea=4,t([0,.3,.65,1].map(e=>[n-.05+(l+o)*e,i+.05,c,e]),m,h,g),e.ea=5;for(let e of[0,1])t([0,.25,.6,1].map(t=>[n+l*.5+e*.45+(.8+e*.9)*c*t*(.6+.4*t)+.25*t,i+.03+u*(.75+.25*e)*t,c,t]),m,h,g)}};return n(85.03,19.84,De,G.hw+.7,4.2),n(70.53,29.84,19.9,G.hw,2.2),n(58.03,39.84,29.9,G.hw,2.2),n(21.02,42.04,39.95,0,1.6),n(15.52,44.44,42,0,1.6),e.ea=e.eb=e.ec=0,e.build()}let ln=e=>{let t=e()*2-1,n=e()*T,r=p(1-t*t);return[r*u(n),t,r*l(n)]};function un(e,t,n,r,i,a,o,s,c,l={}){for(let u=0;u<i;u++){let i=ln(t),u=r*C(t(),.4),d=[n[0]+i[0]*u,n[1]+i[1]*u*(l.flat||1),n[2]+i[2]*u],f=P([d[0]-s[0],d[1]-s[1]+.35*c,d[2]-s[2]]),p=ln(t),m=P([f[0]+p[0]*.8,f[1]+p[1]*.8,f[2]+p[2]*.8]),h=P(ae([.01,1,.02],m)),g=ae(m,h),_=a*(.75+.5*t()),v=x(d[0]-s[0],d[1]-s[1],d[2]-s[2])/c;e.mat=W.LEAF+(l.tile2!==void 0&&t()<l.frac2?l.tile2:o),e.ec=t()*255|0,e.card(d,[h[0]*_,h[1]*_,h[2]*_],[g[0]*_,g[1]*_,g[2]*_],f,D(.28+.78*k(.15,1,v),0,1))}}let dn={olive:{trunk:2.2,r0:.36,lean:.5,boughs:5,spread:52,len:3.9,twigs:5,gnarl:.75,lift:.12,tile:St.OLIVE,cards:34,size:.5,clump:1.35},plane:{trunk:4,r0:.42,lean:.2,boughs:6,spread:44,len:5.6,twigs:5,gnarl:.45,lift:.2,tile:St.BROAD,cards:34,size:.66,clump:1.9},pine:{trunk:9,r0:.42,lean:.25,boughs:7,spread:66,len:4.8,twigs:4,gnarl:.35,lift:.3,tile:St.PINE,cards:32,size:.72,clump:1.7,flat:.5},bloom:{trunk:1.7,r0:.3,lean:.6,boughs:6,spread:58,len:3.6,twigs:5,gnarl:.5,lift:.18,tile:St.BLOSSOM,tile2:St.BROAD,frac2:.25,cards:30,size:.5,clump:1.35}};function fn(e,t,n){let r=new F(4096),i=A(e),a=[],o=[[8,6,4],[6,4,0],[5,0,0],[3,0,0],[3,0,0]][n],s=(e,a,s,c,l)=>{let u=l?3:4,d=[[e[0],e[1],e[2],c]],f=e,p=a;for(let e=1;e<=u;e++)p=P([p[0]+(i()-.5)*t.gnarl,p[1]+(i()-.5)*t.gnarl*.5+(l?t.lift:0),p[2]+(i()-.5)*t.gnarl]),f=[f[0]+p[0]*s/u,f[1]+p[1]*s/u,f[2]+p[2]*s/u],d.push([f[0],f[1],f[2],c*(1-.5*e/u)]);return o[l]&&(r.mat=W.BARK,r.tube(n>3?[d[0],d[u]]:d,o[l],n<4)),{q:f,dir:p,pts:d}},c=s([0,-.4,0],P([(i()-.5)*t.lean,1,(i()-.5)*t.lean]),t.trunk+.4,t.r0,0),d=i()*T;for(let e=0;e<t.boughs;e++){let n=d+(e+i()*.5)/t.boughs*T,r=t.spread*(.75+.5*i())*E,o=P([l(r)*u(n)+c.dir[0]*.3,u(r),l(r)*l(n)+c.dir[2]*.3]),f=s(c.pts[c.pts.length-1-e%2],o,t.len*(.8+.4*i()),t.r0*.5,1);for(let e=0;e<t.twigs;e++){let n=f.pts[1+e%3],r=i()*T,c=s(n,P([o[0]*.5+u(r)*.8,.3+i()*.5,o[2]*.5+l(r)*.8]),t.len*.5*(.7+.6*i()),t.r0*.2,2);a.push(c.q,c.pts[2])}a.push(f.q)}let f=[0,0,0];for(let e of a)f[0]+=e[0]/a.length,f[1]+=e[1]/a.length,f[2]+=e[2]/a.length;let p=0;for(let e of a)p=g(p,x(e[0]-f[0],e[1]-f[1],e[2]-f[2]));p+=t.clump;let m=[t.cards,v(t.cards/3),g(1,y(t.cards/10)),1,1][n],h=t.size*[1,1.6,2.7,4.6,7.6][n]*fe;return a.forEach((i,a)=>{n>2&&a%(n>3?9:3)||un(r,A(e*7919+a*131+17),i,t.clump,m,h,t.tile,f,p,t)}),r.build()}function pn(e,t){let n=new F(4096),r=A(e),i=e=>1.3*C(l(b*C(e,.5)),.75)*(1-.3*e)+.05;n.mat=W.BARK,t<4&&n.tube([[0,-.4,0,.2],[0,1.2,0,.17]],t===3?3:5,!1),n.mat=W.CORE;let a=[],o=t>3?3:t===3?4:9;for(let e=0;e<=o;e++){let n=e/o;a.push([i(.04+n*.94)*.66,(t>3&&!e?-.4:.7)+n*13.8])}n.lathe(a,{seg:t>3?3:t===3?4:t?5:8,ao:()=>.45});let s=[900,260,60,18,6][t],c=.36*[1,1.7,3.2,5.5,5.5][t]*fe,d=.52*[1,1.7,3.2,5.5,10][t]*fe;for(let e=0;e<s;e++){let e=.03+.95*C(r(),.85),t=r()*T,a=i(e)*(.78+.2*r()),o=u(t),s=l(t),f=.2+.25*r(),p=P([o*f,1,s*f]),m=[-s,0,o],h=P([o,.35,s]);n.mat=W.LEAF+St.CYPRESS,n.ec=r()*255|0,n.card([o*a,.5+e*14.1,s*a],[m[0]*c,0,m[2]*c],[p[0]*d,p[1]*d,p[2]*d],h,.5+.5*r()*(.5+.5*e))}return n.build()}function mn(e,t,n,r,i,a,o={}){let s=new F(512),c=A(e);for(let e=0;e<i;e++){let e=ln(c);e[1]=m(e[1]);let i=.55+.45*c(),l=[e[0]*t*i,.12+e[1]*n*i,e[2]*t*i],u=P([e[0],e[1]+.5,e[2]]),d=ln(c),f=o.up?P([e[0]+d[0]*.4,.05,e[2]+d[2]*.4]):P([u[0]+d[0]*.7,u[1]+d[1]*.5,u[2]+d[2]*.7]),p=P(ae([.01,1,.02],f)),h=ae(f,p),g=a*(.8+.4*c());s.mat=W.LEAF+(o.tile2!==void 0&&c()<o.frac2?o.tile2:r),s.ec=c()*255|0,s.card(l,[p[0]*g,p[1]*g,p[2]*g],[h[0]*g,h[1]*g,h[2]*g],u,.4+.6*i*(.4+.6*e[1]))}return s.build()}let hn=(e,t,n,r,i)=>{let a=u(n),o=l(n);return[[(e[0]*a+t[0]*o)*r,(e[1]*a+t[1]*o)*r,(e[2]*a+t[2]*o)*r],[(t[0]*a-e[0]*o)*i,(t[1]*a-e[1]*o)*i,(t[2]*a-e[2]*o)*i]]};function gn(e,t,n,r,i,a=1){let o=new F(512),s=A(e),c=W.LEAF+St.VLEAF,d=W.LEAF+St.VBLOSSOM;for(let f=0;f<r;f++){let r=[s(),s(),s(),s(),s(),s(),s()],p=f*.6180339+r[0]*.12,v=(p-_(p)-.5)*t,y=f%6,b=n*(.35+.65*(.5+.5*l(v*2.3+e)*l(v*5.1+e*2))),x=.37*a*(.85+.3*r[2]),S=e=>(e>-1.45?.1:-.04)+.05*r[4],C=(e,t,n,r,i,a,s)=>{let c=P(ae(m(t[1])>.9?[0,0,1]:[0,1,0],t)),l=ae(t,c),u=hn(c,l,n,r,i);o.card(e,u[0],u[1],a,s)};if(o.ec=r[6]*255|0,y===1){let e=r[3]*T,t=.12+.22*r[5];o.mat=r[6]<i?d:c,C([v,.05+.05*r[1],-.2+.2*(r[4]-.5)],P([l(e)*t,1,u(e)*t]),r[5]*T,x,x,[0,1,.35],1)}else if(y===5){let e=(r[3]-.5)*2.4,t=.95+.35*r[5],n=u(t);o.mat=r[6]<h(1,i*2)?d:c,C([v,.02+x*n*.75,-.2+.16*(r[4]-.5)],[l(e)*n,l(t),u(e)*n],r[1]*T,x,x,P([l(e)*.4,1,.5]),.9)}else if(y===3){let e=x*1.1,t=e*(1+.5*r[1]),n=-(.5+.2*r[5])*b-t*.35,i=(r[3]-.5)*.5;o.mat=W.LEAF+St.TRAIL,o.card([v,n,S(n)+.02],[e*u(i),0,-e*l(i)],[0,t,0],P([l(i)*.5,.35,1]),.6+.4*r[5])}else{let e=.08-x*.7-r[1]*g(.7*b-x*1.2,0),t=(r[3]-.5)*.6,n=.16+.26*r[6],a=u(n);o.mat=r[6]<i*1.3?d:c,C([v,e,S(e)+x*l(n)*.8],[l(t)*a,l(n),u(t)*a],r[5]*T,x,x,P([l(t)*.5,.35,1]),(.55+.45*r[5])*(f%4?1:.75))}}return o.build()}function _n(e,t){let n=new F(512),r=A(e*13+5),i=6.2,a=[84,28,8][t],o=.44*[1,1.7,3.3][t];t<2&&(n.mat=W.CORE,n.box(-2.85,-.3,-.34,i/2-.25,1,.34,.3,!1));for(let t=0;t<a;t++){let a=[r(),r(),r(),r(),r(),r()],s=t*.6180339+a[0]*.1,c=(s-_(s)-.5)*i,d=a[1]*b,f=.62+.38*a[2],p=1.25+.3*l(c*1.7+e*3)+.25*a[3],m=[0,l(d),u(d)],h=[c,.1+m[1]*p*f,m[2]*.66*f],g=ln(r),v=P([(a[4]-.5)*.7,m[1]+.45,m[2]]),y=P([v[0]+g[0]*.7,v[1]+g[1]*.5,v[2]+g[2]*.7]),x=P(ae([.01,1,.02],y)),S=ae(y,x),C=o*(.8+.4*a[5]);n.mat=W.LEAF+St.BROAD,n.ec=r()*255|0,n.card(h,[x[0]*C,x[1]*C,x[2]*C],[S[0]*C,S[1]*C,S[2]*C],v,.4+.6*f*(.4+.6*m[1]))}return n.build()}function vn(){let e=new F(128);return e.mat=W.ROCK,L>1?(e.box(-3.1,-.5,-.33,3.1,1.05,.33,0,!1),e.build()):(e.box(-3.1,-.5,-.3,3.1,.9,.3,.08,!1),e.box(-3.1,.9,-.36,3.1,1.05,.36,.06),e.build())}function yn(e,t){let n=new F(4096),r=A(e*77+3),i={t:0};if(n.mat=W.TERRACE,n.lathe([[11,-2],[11,.1],[10.9,.16],[0,.16]],{seg:t?10:18}),jn(n,Dn(-2.6,-1.2,3.6+r()*1.4,2.6+r()*.8,.5),.16,[3.3],2.8,(t,n,r)=>t===2&&n===r>>1?Pn:j(e+t,n)<.3?i:{...Nn,hs:2,s:.9},{lod:t}),jn(n,Dn(5.2,1.4,2.5+r()*.8,3.3+r()*1.1,.4),.16,[4.4],3.2,(e,t,n)=>e===4&&t===n>>1?{t:3,m:.5,s:.02,hs:2.6,d:.4}:i,{lod:t}),r()<.7){let e=-5+r()*2,a=5.6;Mn(n,e,jn(n,[En(e,a,2.1,0,T)],.16,[4.6],1.1,()=>i,{lod:t}),a,1.1,t)}return n.build()}function bn(e){let t=new F(256);return t.mat=W.TRIM,t.box(-1.2,0,-.42,1.2,.62,.42,e?0:.05,!1),t.box(-1.26,.62,-.48,1.26,.74,.48,e?0:.04),t.mat=W.CORE,t.box(-1.1,.7,-.34,1.1,.78,.34,0),t.build()}function xn(e){let t=new F(1024),n=2.6,r=6.6,i=e=>-g(e-.3,0)*.6+.3;if(t.mat=W.TRIM,t.box(-3,-.3,-.9,3,.04,.3,.03),t.mat=W.STEP,e)t.eb=255,t.quad(t.v(-2.6,0,.3,0,1,0,.85),t.v(n,0,.3,0,1,0,.85),t.v(n,-3.78,r,0,1,0,.85),t.v(-2.6,-3.78,r,0,1,0,.85)),t.eb=0;else for(let e=0;e<21;e++){let r=.3+e*.3,i=-e*.18;t.quad(t.v(-2.6,i,r,0,1,0,.8),t.v(n,i,r,0,1,0,.8),t.v(n,i,r+.3,0,1,0),t.v(-2.6,i,r+.3,0,1,0)),t.quad(t.v(-2.6,i,r+.3,0,0,1),t.v(n,i,r+.3,0,0,1),t.v(n,i-.18,r+.3,0,0,1,.7),t.v(-2.6,i-.18,r+.3,0,0,1,.7))}t.mat=W.QUAY,t.quad(t.v(-3,-3.78,r,0,0,1),t.v(3,-3.78,r,0,0,1),t.v(3,-7.4,r,0,0,1,.6),t.v(-3,-7.4,r,0,0,1,.6));for(let e of[-1,1]){let a=e*n,o=e*3;for(let n=0;n<7;n++){let s=O(.3,r,n/7),c=O(.3,r,(n+1)/7),l=i(s),u=i(c);t.mat=W.QUAY,t.quad(t.v(o,l,s,e,0,0),t.v(o,u,c,e,0,0),t.v(o,-7.4,c,e,0,0,.6),t.v(o,-7.4,s,e,0,0,.6)),t.mat=W.TRIM,t.quad(t.v(a,l,s,-e,0,0),t.v(a,u,c,-e,0,0),t.v(a,u-.5,c,-e,0,0,.7),t.v(a,l-.5,s,-e,0,0,.7)),t.quad(t.v(a,l,s,-e*.3,1,.3),t.v(a,u,c,-e*.3,1,.3),t.v(o,u,c,e*.3,1,.3),t.v(o,l,s,e*.3,1,.3))}}return t.build()}function Sn(){let e=new F(256);return e.mat=W.TRIM,e.lathe([[.26,0],[.3,.05],[.3,.1],[.16,.2],[.2,.34],[.42,.62],[.47,.84],[.4,.98],[.44,1.04],[.4,1.08],[.3,1.02]],{seg:12}),e.build()}function Cn(e,t=9){let n=new F(512),r=e*7.3;n.mat=W.ROCK;for(let e=0;e<=t;e++)for(let i=0;i<=t*2;i++){let a=e/t*b,o=i/(t*2)*T,s=[l(a)*u(o),u(a),l(a)*l(o)],c=.62+.5*M(s[0]*1.3+r,s[1]*1.3+s[2]*1.7+r,3)+.12*ee(s[0]*5+r,s[2]*5+s[1]*4);n.v(s[0]*c,s[1]*c*.7,s[2]*c,s[0],s[1]*1.3,s[2],.55+.45*k(-.6,.3,s[1]))}for(let e=0;e<t;e++)for(let r=0;r<t*2;r++){let i=e*(t*2+1)+r;n.quad(i,i+1,i+t*2+2,i+t*2+1)}return n.build()}function wn(){let e=new F(512),t=[];e.mat=W.ALLOY;for(let e=0;e<=14;e++){let n=e/14,r=.62*C(l(b*C(n,.5)),.9)*(1-.3*n);t.push([r,-2.2+4.5*n])}let n=new F(512);n.mat=W.ALLOY,n.lathe(t,{seg:16});let r=n.build(),i=new Float32Array(r.vb),a=new Int8Array(r.vb);for(let t=0;t<r.nv;t++){let n=t*5,r=t*20;e.v(i[n+1],i[n]*.85,i[n+2],a[r+13],a[r+12]*1.15,a[r+14])}for(let t=0;t<r.ib.length;t+=3)e.tri(r.ib[t],r.ib[t+1],r.ib[t+2]);return e.build()}let Tn=(e,t,n,r)=>{let i=x(n-e,r-t),a=(n-e)/i,o=(r-t)/i,s=o,c=-a;return{L:i,P:(n,r,i)=>[e+a*n+s*i,r,t+o*n+c*i],N:(e,t,n,r)=>[a*t+s*r,n,o*t+c*r]}},En=(e,t,n,r,i,a=!1)=>{let o=a?-1:1,s=e=>a?i-e/n:r+e/n;return{L:m(i-r)*n,curved:!0,P:(r,i,a)=>{let c=s(r),d=n+o*a;return[e+d*u(c),i,t+d*l(c)]},N:(e,t,n,r)=>{let i=s(e),a=u(i),c=l(i);return[-c*o*t+a*o*r,n,a*o*t+c*o*r]}}},Dn=(e,t,n,r,i)=>[Tn(e+n,t-r+i,e+n,t+r-i),En(e+n-i,t+r-i,i,0,b/2),Tn(e+n-i,t+r,e-n+i,t+r),En(e-n+i,t+r-i,i,b/2,b),Tn(e-n,t+r-i,e-n,t-r+i),En(e-n+i,t-r+i,i,b,b*1.5),Tn(e-n+i,t-r,e+n-i,t-r),En(e+n-i,t-r+i,i,b*1.5,T)];function On(e,t,n,r,i,a,o){let s=(n,r,i,a,o,s,c)=>{let l=t.P(n,r,i),u=t.N(n,a,o,s);return e.v(l[0],l[1],l[2],u[0],u[1],u[2],c)},c=(t,n,r)=>e.quad(s(t[0][0],t[0][1],t[0][2],n[0],n[1],n[2],r),s(t[1][0],t[1][1],t[1][2],n[0],n[1],n[2],r),s(t[2][0],t[2][1],t[2][2],n[0],n[1],n[2],r),s(t[3][0],t[3][1],t[3][2],n[0],n[1],n[2],r)),d=e.mat,f=o.lod||0,p=e=>o.foot?.55+.45*k(0,1.4,e-i):1,m=(t,n,r,i,a,o,c)=>{let l=[s(t,r,a,o[0],o[1],o[2],c*p(r)),s(n,r,a,o[0],o[1],o[2],c*p(r)),s(n,i,a,o[0],o[1],o[2],c),s(t,i,a,o[0],o[1],o[2],c)];e.quad(l[0],l[1],l[2],l[3])};if(f>1){if(m(n,n+r,i,a,0,[0,0,1],1),!o.t)return;let c=n+o.m,l=n+r-o.m,u=i+o.s,f=i+o.hs,p=(l-c)/2;if(o.t===2){e.mat=W.CORE,m(c,l,u,f+p*.7,.04,[0,0,1],.5),e.mat=d;return}e.mat=W.WINDOW,e.ec=1+_(j(y(n*9+t.L*31),y(i*9+r*57))*254);let h=(t,n)=>(e.ea=y((t-c)/(l-c)*255),e.eb=y((n-u)/(f+p-u)*255),s(t,n,.04,0,0,1,.8)),g=h(c,f),v=h(l,f);e.quad(h(c,u),h(l,u),v,g),e.tri(g,v,h((c+l)/2,f+p)),e.ea=e.eb=e.ec=0,e.mat=d;return}if(!o.t){if(o.foot){m(n,n+r,i,i+1.4,0,[0,0,1],1);let t=[s(n,i+1.4,0,0,0,1,1),s(n+r,i+1.4,0,0,0,1,1),s(n+r,a,0,0,0,1,1),s(n,a,0,0,0,1,1)];e.quad(t[0],t[1],t[2],t[3])}else m(n,n+r,i,a,0,[0,0,1],1);return}let g=n+o.m,v=n+r-o.m,x=(g+v)/2,S=(v-g)/2,C=i+o.s,w=i+o.hs,T=f?5:10,E=o.d,D=[];for(let e=0;e<=T;e++){let t=b*(1-e/T);D.push([x+S*u(t),w+S*l(t),u(t),l(t)])}let O=o.t===2?[[0,1],[-E,-1]]:[[0,1]];for(let[e,t]of O){m(n,g,i,a,e,[0,0,t],1),m(v,n+r,i,a,e,[0,0,t],1),o.s>0&&m(g,v,i,C,e,[0,0,t],1);for(let n=0;n<T;n++)c([[D[n][0],D[n][1],e],[D[n+1][0],D[n+1][1],e],[D[n+1][0],a,e],[D[n][0],a,e]],[0,0,t],1)}let A=o.t===2?.6:.5;c([[g,C,0],[g,w,0],[g,w,-E],[g,C,-E]],[1,0,0],A),c([[v,C,0],[v,w,0],[v,w,-E],[v,C,-E]],[-1,0,0],A),o.s>0&&c([[g,C,0],[v,C,0],[v,C,-E],[g,C,-E]],[0,1,0],A);for(let t=0;t<T;t++){let n=D[t],r=D[t+1];e.quad(s(n[0],n[1],0,-n[2],-n[3],0,A+.2),s(r[0],r[1],0,-r[2],-r[3],0,A+.2),s(r[0],r[1],-E,-r[2],-r[3],0,A),s(n[0],n[1],-E,-n[2],-n[3],0,A))}if(o.t!==2){e.mat=W.WINDOW,e.ec=1+_(j(y(n*9+t.L*31),y(i*9+r*57))*254);let a=(t,n,r)=>(e.ea=y((t-g)/(v-g)*255),e.eb=y((n-C)/(w+S-C)*255),s(t,n,-E,0,0,1,r));e.quad(a(g,C,.8*p(C)),a(v,C,.8*p(C)),a(v,w,.8),a(g,w,.8));let o=a(x,w,.8);for(let t=0;t<T;t++)e.tri(o,a(D[t][0],D[t][1],.75),a(D[t+1][0],D[t+1][1],.75));if(e.ea=e.eb=e.ec=0,!f){e.mat=W.GOLD;let t=h(.14,S*.16),n=-E+.04,r=[0,0,1];m(g,g+t,C,w,n,r,.9),m(v-t,v,C,w,n,r,.9),m(g,v,C,C+t,n,r,.9),m(g,v,w-.03,w+.03,n,r,.9),m(x-.03,x+.03,C,w+S-t,n,r,.9);for(let e=0;e<T;e++){let i=D[e],a=D[e+1],o=1-t/S;c([[i[0],i[1],n],[a[0],a[1],n],[x+(a[0]-x)*o,w+(a[1]-w)*o,n],[x+(i[0]-x)*o,w+(i[1]-w)*o,n]],r,.9)}}}if(!f&&o.t===1){e.mat=W.TRIM;let t=g-.14,n=v+.14,r=C+.03,i=C-.11,a=.1;c([[t,r,a],[n,r,a],[n,r,-E+.02],[t,r,-E+.02]],[0,1,0],1),c([[t,i,a],[n,i,a],[n,r,a],[t,r,a]],[0,0,1],1),c([[t,i,0],[n,i,0],[n,i,a],[t,i,a]],[0,-1,0],.6),c([[t,i,0],[t,i,a],[t,r,a],[t,r,0]],[-1,0,0],.9),c([[n,i,0],[n,i,a],[n,r,a],[n,r,0]],[1,0,0],.9)}if(!f){e.mat=W.TRIM;let t=1+.03/S,n=1+.24/S;for(let r=0;r<T;r++){let i=D[r],a=D[r+1];e.quad(s(x+(i[0]-x)*t,w+(i[1]-w)*t,.045,-i[2]*.6,-i[3]*.6,.8,1),s(x+(a[0]-x)*t,w+(a[1]-w)*t,.045,-a[2]*.6,-a[3]*.6,.8,1),s(x+(a[0]-x)*n,w+(a[1]-w)*n,.045,a[2]*.6,a[3]*.6,.8,1),s(x+(i[0]-x)*n,w+(i[1]-w)*n,.045,i[2]*.6,i[3]*.6,.8,1))}}e.mat=d}function kn(e,t,n,r,i,a=1){let o=Lt(i),s=(n,r,i)=>{let a=t.P(n,r[1],r[0]),o=t.N(n,0,i[1],i[0]);return e.v(a[0],a[1],a[2],o[0],o[1],o[2])};for(let t=0;t<a;t++){let c=O(n,r,t/a),l=O(n,r,(t+1)/a);for(let t=0;t<i.length-1;t++)i[t][2]!==void 0&&(e.mat=i[t][2]),e.quad(s(c,i[t],o[t][0]),s(l,i[t],o[t][0]),s(l,i[t+1],o[t][1]),s(c,i[t+1],o[t][1]))}}let An=(e,t)=>e.curved?g(2,v(e.L/(t>1?3.2:1.3))):1;function jn(e,t,n,r,i,a,o={}){let s=n,c=o.lod||0,l=o.mat===void 0?W.PLASTER:o.mat;r.forEach((n,o)=>{t.forEach((t,u)=>{e.mat=l;let d=t.curved&&t.L<4?An(t,c):g(1,y(t.L/i)),f=t.L/d;for(let r=0;r<d;r++){let i=t.curved&&t.L<4?{t:0,foot:!o,lod:c}:{...a(u,r,d,o),lod:c,foot:!o};if(On(e,t,r*f,f,s,s+n,i),!o&&!c)for(let[n,a]of i.t>1?[[r*f,r*f+i.m],[(r+1)*f-i.m,(r+1)*f]]:[[r*f,(r+1)*f]])kn(e,t,n,a,[[0,s+.52,W.TRIM],[.07,s+.45],[.07,s-.3]],t.curved?g(1,v((a-n)/1.3)):1);e.mat=l}!c&&o<r.length-1&&kn(e,t,0,t.L,[[0,s+n+.1,W.TRIM],[.06,s+n+.07],[.06,s+n-.07],[0,s+n-.1]],An(t))}),s+=n});let u=c>1?[[-.3,s,W.TRIM],[-.3,s+.95],[.14,s+.95],[.14,s-.12],[0,s-.3]]:c?[[-.3,s,W.TRIM],[-.3,s+.95],[.12,s+.95],[.12,s+.8],[.02,s+.74,l],[.02,s+.1,W.TRIM],[.24,s],[.24,s-.12],[0,s-.3]]:[[-.3,s,W.TRIM],[-.3,s+.9],[-.26,s+.95],[.08,s+.95],[.12,s+.9],[.12,s+.8],[.02,s+.74,l],[.02,s+.12,W.TRIM],[.2,s+.06],[.24,s],[.24,s-.12],[.1,s-.22],[0,s-.3]],d=[];for(let n of t){let t=An(n,c);kn(e,n,0,n.L,u,t);for(let e=0;e<t;e++)d.push(n.P(n.L*e/t,s,-.3))}e.mat=W.TERRACE;let f=0,p=0;for(let e of d)f+=e[0]/d.length,p+=e[2]/d.length;let m=e.v(f,s,p,0,1,0),h=d.map(t=>e.v(t[0],s,t[2],0,1,0,.8));for(let t=0;t<h.length;t++)e.tri(m,h[t],h[(t+1)%h.length]);return s}function Mn(e,t,n,r,i,a){let o=a>1?6:a?8:12,s=i*.95,c=[],d=a>1?3:6;e.lathe(a>1?[[i+.25,n,W.TRIM],[i+.25,n+.58],[i,n+.58]]:[[i+.25,n,W.TRIM],[i+.25,n+.5],[i+.18,n+.58],[i,n+.58]],{seg:o,cx:t,cz:r});for(let e=0;e<=d;e++){let t=e/d*b/2;c.push([i*u(t)+.02,n+.58+s*l(t),W.WINDOW])}if(e.lathe(c,{seg:o,cx:t,cz:r,flat:!0}),e.mat=W.GOLD,!a)for(let n=0;n<o;n++){let i=n/o*T,a=c.map(e=>[t+(e[0]+.03)*u(i),e[1]+.02,r+(e[0]+.03)*l(i),.05]);e.tube(a,4,!1)}e.lathe(a>1?[[.35,n+.5+s,W.GOLD],[.12,n+.9+s],[0,n+1.7+s]]:[[.35,n+.5+s,W.GOLD],[.35,n+.75+s],[.12,n+.9+s],[.08,n+1.5+s],[0,n+1.7+s]],{seg:a>1?4:6,cx:t,cz:r})}let Nn={t:1,m:.55,s:.95,hs:2,d:.28},Pn={t:3,m:.6,s:.02,hs:2.25,d:.34};function Fn(e,t,n){n===void 0&&(n=Fn(e,t,null).wr);let r=new F(8192),i=A(e*131+7),a=[],o=i()<.28,s=null,c=0,l=(e,t,n)=>e.P((t+.5)*e.L/n,0,0),u=i()<.45?3:2,d=[3.9,3.2,3.1].slice(0,u),p=o?0:4.6+i()*2.6,h=o?0:3.6+i()*1.6,_=4.5+i()*1.6,v=o?[En(0,0,_,0,T)]:Dn(0,0,p,h,.9),S=o?_:p,C=o?_:h;r.mat=W.TERRACE,r.lathe([[S+C+.4,-.5],[S+C+.4,.14],[S+C+.34,.2],[0,.2]].map(e=>[e[0]*.62+2.2,e[1]]),{seg:t>1?8:t?12:20});let w=1.15,E=(e,t,r)=>{if(!n)return!1;let i=l(v[e],t,r);return m(i[0]-n[0])<n[2]+w&&m(i[2]-n[1])<n[3]+w},D=(e,t,n)=>{let r=l(e,t,n);return o?x(r[0],r[2])<_+w:m(r[0])<p+w&&m(r[2])<h+w},O=jn(r,v,.2,d,o?2.6:3,(t,n,r,i)=>i===0&&t===0&&n===r>>1?Pn:E(t,n,r)||j(e*7+t*13+i,n)<.16?{t:0}:i===0?{...Nn,hs:2.3,s:.8}:Nn,{lod:t}),k=(e,t)=>{for(let n of e){let e=g(1,y(n.L/2.7));for(let r=0;r<e;r++){let i=(r+.5)*n.L/e,o=n.P(i,t,.16),s=n.N(i,0,0,1);a.push([o[0],t,o[2],f(s[0],s[2]),0])}}};if(k(v,O+.95),a.push([S*.4*(i()-.5),O,C*.4*(i()-.5),i()*6,1],[S+1.2,.2,1.9,b/2,2],[S+1.2,.2,-1.9,b/2,2]),i()<.62){let n=3.2+i()*1.6,o=2.8+i()*1.4,l=i()<.5?1:-1,f=(i()-.5)*S*.6,p=l*(C+o-.8);s=[f,p,n,o];let m=Dn(f,p,n,o,.8),h=jn(r,m,.2,d.slice(0,u-1),3,(t,n,r,i)=>D(m[t],n,r)||j(e*3+t,n+i*5)<.2?{t:0}:Nn,{lod:t});c=h+.95,k(m,h+.95),a.push([f,h,p,i()*6,1],[f+1.2,h,p-.5,i()*6,1]),i()<.4&&Mn(r,f,h,p,1.5+i()*.5,t)}return i()<.5&&Mn(r,0,O,0,1.7+i()*.9,t),{mesh:r.build(),anchors:a,wr:s,shape:[o?_:0,p,h,O+.95,s?s[0]:0,s?s[1]:0,s?s[2]:-1,s?s[3]:-1,c]}}function In(e,t,n,r,i,a,o,s){let c=+(L>1),d=t+i/2,p=t-i/2,m={t:2,m:.75,s:0,hs:4.5,d:.9},h={t:1,m:.9,s:1.3,hs:3.6,d:.3},_={t:1,m:.95,s:.7,hs:1.5,d:.26},b=(e,t)=>{let n=[d*u(e),d*l(e)],r=[p*u(e),p*l(e)];return t?Tn(r[0],r[1],n[0],n[1]):Tn(n[0],n[1],r[0],r[1])},x=En(0,0,d,n,r),S=En(0,0,p,n,r,!0),C=[x,b(r,!1),S,b(n,!0)],w=a>0?0:2,T=jn(e,C,10,[7.4,3.3],4.4,(e,t,n,r)=>r?e%2?{t:0}:_:e===w?m:e%2?t===n>>1?{...Pn,hs:3.4,m:1.2}:{t:0}:h,{mat:W.MARBLE,lod:c}),E=a>0?d-3.4:p+3.4,D=En(0,0,E,n,r,a<0),k=g(1,y(D.L/4.4));e.mat=W.MARBLE;for(let t=0;t<k;t++)On(e,D,t*D.L/k,D.L/k,10,16.9,t%3==1?{...Pn,hs:3.1,m:1.1,lod:c}:{...h,s:1.1,hs:3.1,lod:c});let A=g(2,v((r-n)*t/2)),ee=a>0?d-.9:p+.9;for(let t=0;t<A;t++){let i=O(n,r,t/A),a=O(n,r,(t+1)/A),o=16.9;e.mat=W.TRIM,e.quad(e.v(ee*u(i),o,ee*l(i),0,-1,0,.45),e.v(ee*u(a),o,ee*l(a),0,-1,0,.45),e.v(E*u(a),o,E*l(a),0,-1,0,.35),e.v(E*u(i),o,E*l(i),0,-1,0,.35)),e.mat=W.PAVE,e.quad(e.v(ee*u(i),10.04,ee*l(i),0,1,0,.7),e.v(ee*u(a),10.04,ee*l(a),0,1,0,.7),e.v(E*u(a),10.04,E*l(a),0,1,0,.55),e.v(E*u(i),10.04,E*l(i),0,1,0,.55))}let M=g(1,y((r-n)*t/19));for(let i=0;i<M;i++){let a=O(n,r,(i+.5)/M);Mn(e,t*u(a),T,t*l(a),2.3+.8*j(o,i),c)}for(let[e,t]of[[x,1],[S,-1]]){let t=g(1,y(e.L/2.7));for(let n=0;n<t;n++){let r=(n+.5)*e.L/t,i=e.P(r,T+.95,.16),a=e.N(r,0,0,1);if(s.push([i[0],T+.95,i[2],f(a[0],a[2]),0]),n%3==0){let t=e.P(r,T,-1.6);s.push([t[0],T,t[2],0,1])}}}}function Ln(e,t){let n=new F(16384),r=new F(4096),i=8.5+e*.12,a=y(T*e/(t?9:4.6))&-2;n.lathe([[e+4.2,-.6,W.TRIM],[e+4.2,.22],[e+4.1,.3,W.STEP],[e+2.8,.3,W.TRIM],[e+2.8,.52],[e+2.7,.6,W.STEP],[e+1.4,.6,W.TRIM],[e+1.4,.82],[e+1.3,.9,W.PAVE],[e-1,.9]],{seg:t?24:48});let o=En(0,0,e,0,T),s=o.L/a;n.mat=W.MARBLE;for(let e=0;e<a;e++)On(n,o,e*s,s,.9,.9+i,e%(a>>2)==0?{t:3,m:s*.2,s:.02,hs:4.6,d:.8,lod:t,foot:1}:{t:1,m:s*.21,s:1.5,hs:5,d:.7,lod:t,foot:1});let c=.9+i;kn(n,o,0,o.L,[[-.5,c,W.TRIM],[-.5,c+.5],[.3,c+.5],[.36,c+.42],[.36,c+.25],[.1,c+.05],[.1,c-.3],[0,c-.4]],t?24:48),n.lathe([[e-.5,c+.5,W.MARBLE],[e-.5,.9,W.GROUND],[0,.9]],{seg:t?24:48,ao:(e,t)=>t<c?.75:1});let d=t?4:7,f=e-.25,p=[],m=e*.92;for(let e=0;e<=d;e++){let t=e/d*b/2*.985;p.push([f*C(u(t),.85)+.3*(1-e/d),c+.5+m*l(t)])}let h=t?a:a*2;r.mat=0,r.lathe(p,{seg:h,flat:!0}),n.mat=W.GOLD;for(let e=0;e<h;e+=t?2:1){let r=e/h*T;n.tube(p.map(t=>[(t[0]+.04)*u(r),t[1]+.03,(t[0]+.04)*l(r),e%2?.055:.1]),t?3:4,!1)}for(let e=1;e<d;e++){let r=[];for(let t=0;t<=h;t++){let n=t/h*T;r.push([(p[e][0]+.04)*u(n),p[e][1]+.03,(p[e][0]+.04)*l(n),.07])}n.tube(r,t?3:4,!1)}let g=p[d][1],_=p[d][0];return n.lathe([[_+.4,g-.3,W.GOLD],[_+.4,g+.3],[_*.7,g+.6],[_*.7,g+2.2],[_*.9,g+2.4],[.3,g+3.6],[.12,g+3.8],[.1,g+5.4],[0,g+5.6]],{seg:t?8:12}),{solid:n.build(),glass:r.build(),top:g}}function Rn({type:e,put:t,paint:n,MAP:r,balRun:i,gH:a,hard:o}){let s=A(20261),c=A(90210),d=s,p=(e,t)=>e+(t-e)*d(),S={olive:[.55,.59,.47],plane:[.38,.49,.28],pine:[.32,.42,.27],bloom:[.4,.49,.3],cypress:[.26,.34,.22],shrub:[.36,.47,.28]},C=(e,t)=>{let n=S[e],r=.78+.34*d(),i=d();return Un(n[0]*r*(.92+.22*i),n[1]*r*(.94+.1*d()),n[2]*r*(1.12-.25*i),(t&255)/255)},w={olive:[5.091632558262888,6.610734612997041],plane:[6.196414964566972,7.050782126253885],pine:[6.66909194238408,6.577589764967548],bloom:[4.719842778853082,5.045086544746204],cypress:[1.3475943214130373,1.3544764400252955]},ee={},te={},ie=L>1,P=R([0,1,2,3],[0,1,2,4],[1,2,3,4]),ae=(t,n,r,...i)=>{let a=e(P.map(r),q.LEAF,...i);return te[a]=w[t][n],a};for(let e of[`olive`,`plane`,`pine`,`bloom`])ee[e]=[0,1].map(t=>ae(e,t,n=>fn(e.length*97+t*31+5,dn[e],n),...R([85,215,3400,0,0,330],[110,280,3400,0,0,430],[90,220,3400,1500,0,500])));ee.cypress=[0,1].map(e=>ae(`cypress`,e,t=>pn(41+e,t),...R([90,225,3400,0,0,340],[117,292,3400,0,0,442],[95,230,3400,1500,0,520])));let oe=new Map,se=0,ce=0,le=(e,t,n,r)=>{let i=_(e/12),a=_(t/12),o=v((n+14)*r/12);for(let s=i-o;s<=i+o;s++)for(let i=a-o;i<=a+o;i++){let a=oe.get(s*8192+i);if(a){for(let i=0;i<a.length;i+=3)if((e-a[i])**2+(t-a[i+1])**2<((n+a[i+2])*r)**2)return!1}}let s=i*8192+a,c=oe.get(s);return c?c.push(e,t,n):oe.set(s,[e,t,n]),!0},I=(e,n,r,i,a=1,o=d()*256|0,s=.69,c=!1)=>{let l=ee[e][o&1],u=a*p(.85,1.2),f=N(d()*T),m=C(e,o),h=p(.9,1.15);return c&&!V(n,i,te[l]*u*.45-1.2)||!le(n,i,te[l]*u,s)?(ce++,!1):(t(l,n,r,i,u,f,m,h),se++,!0)},z=[[.9,.8,St.HYDRANGEA,40,.34,{tile2:St.BROAD,frac2:.5}],[.6,.55,St.LAVENDER,30,.34,{up:1}],[1.1,.9,St.BLOSSOM,44,.36,{tile2:St.BROAD,frac2:.5}],[1,1.1,St.BROAD,30,.46,{}],[.8,.5,St.BLOSSOM,30,.32,{tile2:St.LAVENDER,frac2:.5}]].map((t,n)=>e([mn(11+n,t[0],t[1],t[2],t[3],t[4]*fe,t[5]),mn(11+n,t[0],t[1],t[2],v(t[3]/3),t[4]*1.7*fe,t[5]),mn(11+n,t[0],t[1],t[2],4,t[4]*3.1*fe,t[5])],q.LEAF,120,290,1400,420)),ue=[[3,3,4,1],[2,6],[0,5,5,1],[4],[1,4,7,0]],B=(e,n,r,i,a=1)=>t(z[e],n,r,i,a*p(.8,1.3),N(d()*T),C(`shrub`,ue[e][d()*ue[e].length|0]),p(.85,1.2)),de=[[2.8,2.3,36,0],[2.8,2.6,40,.55],[2.6,1.6,30,.3]].map((t,n)=>e([gn(71+n,t[0],t[1],t[2],t[3]),gn(71+n,t[0],t[1],v(t[2]/3),t[3],1.7),gn(71+n,t[0],t[1],7,t[3],3.4)],q.LEAF,140,300,1200,400)),pe=(e,n,r,i,a=d()*3|0)=>t(de[a],e,n,r,p(.9,1.25),N(i),C(`shrub`,[0,5,1,0,2][d()*5|0]),p(.8,1.3)),me=e([bn(0),bn(1)],q.SOLID,100,1e9,420),he=e([Sn()],q.SOLID,1e9,1e9,200),ge=(e,n,r,i)=>{t(me,e,n,r,1,N(i));let a=u(i),o=l(i),s=d()*5|0;for(let t of[-.65,.65])B(s,e+a*t,n+.7,r-o*t,.62)},_e=[],V=(e,t,n)=>{for(let r of _e)if((e-r[0])**2+(t-r[1])**2<(n+r[2])**2)return!1;return!0},ve=[15,18.5,22].map(t=>{let n=Ln(t,0),r=Ln(t,1);return{R:t,solid:e([n.solid,r.solid],q.SOLID,260,1e9,1e9),glass:e([n.glass,r.glass],q.GLASS,260,1e9,1e9,0,zn)}}),ye=new F(65536),be=[];for(let e=0;e<6;e++){let r=Ae[e];for(let i of[-1,1]){let a=r+i*p(15.5,18.5)*E,s=p(170,178),c=ve[(e*2+ +(i>0))%3],f=0;for(;ze(s*u(a),s*l(a))<c.R+9.5&&f++<40;)f%4==0&&c.R>15?c=ve[ve.indexOf(c)-1]:(s-=2.5,a+=i*.6*E);let m=s*u(a),h=s*l(a);t(c.solid,m,10,h,1,N(d()*6)),t(c.glass,m,10,h),_e.push([m,h,c.R+5.5]),o.domes.push(m,h,c.R),n(m,h,c.R+9,0,255,2);for(let e=0;e<9;e++){let t=d()*T,n=e?p(3,c.R-6):0;I(e?[`olive`,`bloom`,`olive`][e%3]:`plane`,m+n*u(t),10.9,h+n*l(t),(e?.95:1)*c.R/18)}for(let e=0;e<26;e++){let e=d()*T,t=p(1,c.R-2.5);B(d()*5|0,m+t*u(e),10.9,h+t*l(e))}let g=(e,t,n)=>Le(e,t)===2&&ze(e,t)>n;for(let t=0;t<20;t++){let n=t/20*T+d()*.1,r=c.R+6.6,i=m+r*u(n),a=h+r*l(n),o=m+(r+1.5)*u(n),s=h+(r+1.5)*l(n);t%5!=0&&(g(i,a,1.6)&&B((e+t*3)%5,i,10,a),t%5==2&&g(o,s,2)&&I(`cypress`,o,10,s,.8))}}let i=r-20.5*E,a=r+20.5*E,s=0;for(let e=i;e<=a;e+=.02)s=g(s,H.moat(e));let c=s+10.5;In(ye,c,i,a,11,-1,e,be),o.halls.push(c,(i+a)/2,(a-i)/2,11);for(let e=i;e<=a;e+=.03)_e.push([c*u(e),c*l(e),7])}t(e([ye.build()],q.SOLID),0,0,0);for(let e of be)e[4]===0?d()<.5&&pe(e[0],e[1],e[2],e[3]):B(d()*5|0,e[0],e[1],e[2],1.1);for(let e=0;e<6;e++)_e.push([190*u(Ae[e]),190*l(Ae[e]),12]);let xe=[];for(let t=0;t<14;t++){let n=Fn(t+1,+!!ie),r=Fn(t+1,ie?2:1);xe.push({ty:e([n.mesh,r.mesh],q.SOLID,330,1e9,3e3),anchors:n.anchors}),o.shapes.push(...n.shape)}let Se=[[.92,.85,.72],[.9,.86,.78],[.84,.84,.82],[.72,.86,.84],[.93,.74,.7],[.93,.9,.84],[.9,.8,.62]],Ce=0,we=(e,r,i,a)=>{let s=d()*14|0,c=xe[s],f=p(.92,1.1),m=Se[d()*Se.length|0],h=u(a),g=l(a);t(c.ty,e,r,i,f,N(a),Un(m[0],m[1],m[2])),_e.push([e,i,8.2*f]),Ce++,o.villas.push(e,r,i,h,g,f,s),x(e,i)<420&&(n(e,i,9.5,2,200,2.5),n(e,i,7,1,230,2));for(let n of c.anchors){let o=e+(n[0]*h+n[2]*g)*f,s=i+(-n[0]*g+n[2]*h)*f,c=r+n[1]*f;n[4]===0?d()<.7&&pe(o,c,s,n[3]+a,d()<.6?1:d()*3|0):n[4]===1?(B(d()*5|0,o,c,s,1.1),d()<.5&&t(he,o+1,c,s+.6,1.2)):d()<.8&&ge(o,c,s,n[3]+a)}};for(let[e,t]of[[H.mid,H.chi],[H.cho,H.gar]])for(let n=262;n<372;n+=21.5){let r=_(T*n/25);for(let i=0;i<r;i++){let a=(i+p(.15,.85))/r*T,o=n+p(-6,6),s=o*u(a),c=o*l(a);o<e(a)+12||o>t(a)-12||Re(s,c)<18||!V(s,c,9)||we(s,10,c,a+(d()<.5?0:b)+p(-.5,.5))}}for(let e of ke)for(let t=128;t<640;t+=8.5)for(let n of[-1,1]){let r=t*u(e)-n*10.6*l(e),i=t*l(e)+n*10.6*u(e),o=Le(r,i);if((t<420?(o===4||o===6)&&ze(r,i)>13&&V(r,i,1.5):m(je(e,b/2))>.1&&Ve(e)-t>30&&d()<.7)&&I(`cypress`,r,t<420?10:a(r,i),i),t<420&&(o===2||o===4||o===6)&&ze(r,i)>4){let r=(t+4.2)*u(e)-n*8.4*l(e),i=(t+4.2)*l(e)+n*8.4*u(e);Le(r,i)===o&&ze(r,i)>3&&ge(r,10,i,-e)}}let Te=(e,t)=>{let n=d(),r=M(e/60+5,t/60+2,2);return n<.17?`cypress`:n<.17+.28*(1.3-r)?`olive`:n<.56?`plane`:n<.65?`pine`:`bloom`};for(let e=-420;e<420;e+=6.3)for(let t=-420;t<420;t+=6.3){let r=e+p(0,5.8),i=t+p(0,5.8),a=Le(r,i);a!==2&&a!==4&&a!==6||ze(r,i)<2.6||Re(r,i)<12.5||!V(r,i,a===2?2:-1.2)||d()>(a===2?.42:.86)||(I(Te(r,i),r,10,i,a===2?.9:1,void 0,void 0,a!==2),a===2?(n(r,i,1.2,0,0,.8),n(r,i,1.2,1,255,.8),B(3,r+.5,10,i+.3,.6),B(d()*5|0,r-.4,10,i-.5,.6)):n(r,i,1.4,1,180,1.5))}for(let e=-420;e<420;e+=2.5)for(let t=-420;t<420;t+=2.5){let i=e+p(0,2.3),a=t+p(0,2.3),o=Le(i,a);if(o!==4&&o!==6&&o!==2)continue;let s=M(i/23+9,a/23+1,3),c=ze(i,a);c<1.4||Re(i,a)<8.3||!V(i,a,.3)||!(o===2?s>.64&&r[(_(a+1024)*2048+_(i+1024))*4]<128:s>.43||c<5&&s>.3)||d()<.2||(B(_(M(i/41+3,a/41+7,2)*9)%5,i,10,a),n(i,a,1.3,1,255,1))}for(let e=0;e<2600;e++){let e=d()*T,t=p(130,214),r=t*u(e),i=t*l(e);Le(r,i)!==2||ze(r,i)<3.2||Re(r,i)<9||!V(r,i,1.2)||M(r/19+2,i/19+6,2)<.52||(B(_(M(r/37+13,i/37+1,2)*9)%5,r,10,i),n(r,i,1.5,0,0,1.2),n(r,i,1.5,1,255,1.2))}let Ee=e([xn(0),xn(1)],q.SOLID,75,1e9,1500);for(let[e,n]of[[H.moat,1],[H.civ,-1],[H.mid,1],[H.chi,-1],[H.cho,1],[H.gar,-1],[H.out,1]]){let r=p(10,50);for(let i=0;i<T;){let a=e(i),o=a*u(i),s=a*l(i),c=(e(i+.001)-e(i-.001))/.002,h=c*u(i)-a*l(i),g=c*l(i)+a*u(i),_=x(h,g),v=g/_*-n,y=-h/_*-n;r-=2.7,e===H.out&&m(je(i,it.t))*a<16?i+=2.7/_:r<0&&e!==H.moat&&e!==H.chi&&e!==H.cho&&Re(o,s)>18?(t(Ee,o+v*.25,10.3,s+y*.25,1,N(f(v,y))),r=p(45,85),i+=6/_):(Re(o,s)>9&&M(i*a/26+a,3.3,2)>(e===H.moat?.6:.47)&&d()<.8&&pe(o+v*.1,10.28,s+y*.1,f(v,y)),i+=2.7/_)}}let Oe=(e,t)=>ot(e,t)>.62,Me=(e,t,n)=>m(e)<1023&&m(t)<1023?r[(_(t+1024)*2048+_(e+1024))*4+n]:0;for(let e=0,t=0;e<900&&t<46;e++){let e=d()*T,r=p(455,800),i=r*u(e),o=r*l(e);if(Ve(e)-r<45||Re(i,o)<20||!V(i,o,22)||m(je(e,b/2))<.85||rt(i,o)<45)continue;let s=a(i,o);if(!(m(a(i+6,o)-s)+m(a(i,o+6)-s)>1.3||s<6)){we(i,s-.1,o,d()*T),t++,n(i,o,15,3,0,6);for(let e=0;e<9;e++){let t=d()*T,n=p(10,20),r=i+n*u(t),s=o+n*l(t);I(e<3?`cypress`:Te(r,s),r,a(r,s),s)}for(let e=0;e<14;e++){let e=d()*T,t=p(8.5,13),n=i+t*u(e),r=o+t*l(e);B(d()*5|0,n,a(n,r),r)}}}for(let e=-1e3;e<1e3;e+=8)for(let t=-1e3;t<1e3;t+=8){let n=e+4,r=t+4,i=x(n,r),o=f(r,n);if(!(i<H.out(o)+14||Ve(o)-i<12||i>1050)&&!(Re(n,r)<9||!V(n,r,6)||rt(n,r)<19)){if(Oe(n,r)){let n=e+p(0,8),r=t+p(0,8);I(Te(n,r),n,a(n,r),r,1.1,void 0,.6)}else if(d()<.05&&Me(n,r,3)<80){let n=e+p(0,8),r=t+p(0,8);I(d()<.5?`cypress`:`olive`,n,a(n,r),r)}}}let Pe=[1,2,3].map(t=>e(R([Cn(t)],[Cn(t),Cn(t,4)],[Cn(t,3)]),q.SOLID,L===1?150:1e9,1e9,1500));for(let e=0;e<T;e+=.004){if(m(je(e,b/2))<.8||d()<.35)continue;let n=Ve(e)+p(-16,26),r=n*u(e),i=n*l(e),o=a(r,i);o>3.5||o<-3||t(Pe[d()*3|0],r,o-.2,i,p(.8,4.2),re(N(d()*6),ne(1,0,.3,p(-.5,.5))),4294967295,p(.6,1.1))}for(let e=-2900;e<3100;e+=15)for(let t=-3300;t<-430;t+=15){let n=e+p(0,15),r=t+p(0,15);if(x(n,r)<700||Ne(n,r)<.25)continue;let i=a(n,r);i<12||i>330+130*M(n/300,r/300,2)||m(a(n+8,r)-i)+m(a(n,r+8)-i)>9||M(n/210+1,r/210+5,3)<.36+i/1400||rt(n,r)<15||I(d()<.55?`pine`:d()<.6?`plane`:`cypress`,n,i,r,p(1.2,1.9),void 0,.55)}d=c;let Fe=(e,t,n=3)=>{let r=x(e,t),i=f(t,e);return r-H.out(i)>26&&We(i)-r>28&&rt(e,t)>18&&Re(e,t)>8.5&&m(je(i,b/2))>48*E&&V(e,t,n)},Ie=(e,t,n)=>{let r=_(e/12),i=_(t/12),a=v((n+8)/12);for(let o=r-a;o<=r+a;o++)for(let r=i-a;r<=i+a;r++){let i=oe.get(o*8192+r);if(i){for(let r=0;r<i.length;r+=3)if((e-i[r])**2+(t-i[r+1])**2<(n+i[r+2]*.5)**2)return!1}}return!0},He=[0,1].map(t=>e([0,1,2].map(e=>_n(t,e)),q.LEAF,110,260,1500,500)),Ue=e([vn()],q.SOLID,1e9,1e9,1300),Ge=[0,1,2].map(t=>e([yn(t,0),yn(t,1)],q.SOLID,300,1e9,3e3)),Ke=Un(.74,.69,.62),qe=[2,5],Ye=e=>T*(440+(e+.5)*62)/ct(e);for(let e of qe){let t=ct(e);for(let r=0;r<t;r+=1.5/Ye(e)){let[t,i]=ut(e,r,e);Fe(t,i,4)&&(n(t,i,1.5,0,255,1.3),n(t,i,2.4,3,0,1.5),n(t,i,1.4,2,0,1.5))}}let Xe=0,Ze=0;for(let e=0;e<11;e++)for(let r=0,i=ct(e);r<i;r++){let i=ft(e,r);if(i.farm){if(j(e*3+1,r*11+5)<.5){let[i,o]=ut(e+.24,r+.26,e),s=a(i,o);if(Fe(i,o,15)&&Ie(i,o,11)&&s>6&&m(a(i+8,o)-s)+m(a(i,o+8)-s)<1.1){let e=Se[d()*Se.length|0],r=-f(o,i)+(d()<.5?0:b)+p(-.3,.3);t(Ge[Xe++%3],i,s-.12,o,p(.95,1.1),N(r),Un(e[0],e[1],e[2])),_e.push([i,o,11.5]),n(i,o,13,3,0,4),n(i,o,12,2,0,3),n(i,o,9.5,0,255,3);for(let e=0;e<5;e++){let t=d()*T,n=p(12.5,17),r=i+n*u(t),s=o+n*l(t);I(e<2?`cypress`:e<4?`olive`:`plane`,r,a(r,s),s)}for(let e=0;e<6;e++){let e=d()*T,t=p(11.5,14),n=i+t*u(e),r=o+t*l(e);B(d()*5|0,n,a(n,r),r)}}}if(i.kind===4)for(let t=.1;t<.92;t+=7.6/62)for(let n=.08;n<.94;n+=7.6/Ye(e)){let[o,s]=ut(e+t,r+n,e);Fe(o,s,5)&&I(i.id<.5?`olive`:`bloom`,o,a(o,s),s,.62,void 0,.6)}}}let Qe=(e,n)=>{let r=n<.26?0:n<.62?1:n<.8?2:3,i=[`cypress`,`olive`,`plane`][_(n*97)%3];if(r)for(let n=0;n+1<e.length;n++){let o=e[n],s=e[n+1],c=(o[0]+s[0])/2,l=(o[1]+s[1])/2,u=x(s[0]-o[0],s[1]-o[1]),d=a(c,l);if(u<2||d<3||!Fe(c,l)||Me(c,l,0)>60)continue;let m=N(-f(s[1]-o[1],s[0]-o[0])),h=u/6.2;Ze++,r===1?t(He[n&1],c,d-.1,l,h,m,C(`shrub`,0),p(.85,1.25)/h):r===2?t(Ue,c,d,l,h,m,Ke,1/h):n%2==0&&I(i,c,d,l,.85,void 0,.6)}},nt=(e,t)=>{let n=[];for(let r=0;r<=e;r++)n.push(t(r/e));return n};for(let e=0;e<11;e++)for(let t=0,n=ct(e),r=Ye(e);t<n;t++){let i=ft(e,t),a=ut(e-.1,t+.5,e),o=lt(a[0],a[1]),s=qe.includes(e);if(i.farm||ft(o.b,o.s).farm)for(let n of s?[-3.3,3.3]:[0])Qe(nt(g(1,y(r/6.2)),r=>ut(e+n/62,t+r,e)),j(e*13+7+(n>0?50:0),t*5+2)*(s?.74:1)+(s?.26:0));(i.farm||ft(e,(t+1)%n).farm)&&Qe(nt(10,n=>ut(e+n,t+1,e)),j(e*13+1,t*5+2))}let at=(e,n,r)=>{let i=M(e/75+2.2,n/75+9.1,2),o=d();if(o<.12+.5*k(.4,.7,i))for(let r=0,i=1+(d()*3|0);r<i;r++){let r=e+p(-3.5,3.5),i=n+p(-3.5,3.5);t(z[3],r,a(r,i)-.1,i,p(1.3,2.7),N(d()*T),C(d()<.4?`olive`:`shrub`,4),p(.7,1.1))}else if(o<.75&&M(e/38+6.1,n/38+1.7,2)>.58){let t=[1,4,0,2][_(M(e/160+3,n/160+8,2)*8)&3];for(let r=0;r<4;r++){let r=e+p(-5,5),i=n+p(-5,5);B(t,r,a(r,i),i,.8)}}else if(o>(r?.8:.9))for(let i=0,o=1+(d()*3|0);i<o;i++){let i=e+p(-4,4),o=n+p(-4,4),s=p(.5,r?3.2:1.9);t(Pe[d()*3|0],i,a(i,o)-.3*s,o,s,re(N(d()*6),ne(1,0,.3,p(-.4,.4))),Ke,p(.6,1.1))}};for(let e=-1160;e<1160;e+=13)for(let t=-1160;t<1160;t+=13){let n=e+p(0,13),r=t+p(0,13),i=x(n,r),o=f(r,n);i<H.out(o)+16||i>1160||We(o)-i<8||m(je(o,b/2))<45*E||Me(n,r,3)>80||Me(n,r,0)>80||Re(n,r)<7||rt(n,r)<12||!V(n,r,2)||a(n,r)<2.5||at(n,r,!1)}for(let e=-2900;e<3100;e+=16)for(let t=-3400;t<-500;t+=16){let n=e+p(0,16),r=t+p(0,16);if(x(n,r)<=1160||Ne(n,r)<.15||rt(n,r)<12)continue;let i=a(n,r);i<2.5||i>520||m(a(n+8,r)-i)+m(a(n,r+8)-i)>11||at(n,r,!0)}d=s;let st=e([wn()],q.SOLID,1e9,1e9,2500),dt=e([wn()],q.SOLID,1e9,1e9,1e9,0,Vn|Bn),U=new F(32768),pt=b/2,ht=(e,t,n)=>{let r=[];for(let i=0;i<n;i++)r.push([e,t+.18,W.STEP]),e-=.3,t+=.18,r.push([e,t,W.STEP]);return r},gt=(...e)=>(t,n)=>{for(let[r,i,a]of e)if(t<=r+.01&&t>=r-a*.3-.01&&n>=i-.01)return(r-t)/.3-(n-i)/.18>-.5?.5:1;return n<1?.6+.4*k(-6,1,n):1},_t=8.6*E,vt=e=>{let t=new F(8192),n=(t,n,r)=>e?[]:ht(t,n,r),r=e=>e<479.3&&e>471.9||e<461.3&&e>453.9;return t.ea=255,t.lathe([[487,-7,W.QUAY],[487,1.26,W.TRIM],[486.9,1.36,W.TERRACE],[479.2,1.36,W.STEP],...n(479.2,1.36,24),[472,5.68,W.TERRACE],[461.2,5.68,W.STEP],...n(461.2,5.68,24),[454,10,W.TERRACE],[444,10,W.TRIM],[444,9.6]],{seg:11,cx:-466,a0:-_t/2-3e-4,a1:_t/2+3e-4,up:e?W.STEP:void 0,ao:e?(e,t)=>t<1?.6+.4*k(-6,1,t):r(e)?.8:1:gt([479.2,1.36,24],[461.2,5.68,24])}),t.build()},yt=e([vt(0),vt(1)],q.SOLID,105,1e9,1e9);for(let e=0;e<10;e++){let n=pt+(e-4.5)*_t;t(yt,466*u(n),0,466*l(n),1,N(-n))}for(let e of[-1,1]){let t=pt+e*tt,n=u(t),r=l(t),i=-r*e,a=n*e,o=(e,t,o)=>[e*n+i*o,t,e*r+a*o],s=[[444,10],[454,10],[461.2,5.68],[472,5.68],[479.2,1.36],[487,1.36]],c=(e,t,n=1)=>U.quad(...e.map(e=>U.v(e[0],e[1],e[2],t[0],t[1],t[2],n)));U.mat=W.QUAY,U.ea=255,U.poly([[444,-7],...s,[487,-7]].map(e=>o(e[0],e[1],0)),[i,0,a],.85),U.ea=0,U.mat=W.TRIM;for(let e=0;e<s.length-1;e++){let[t,l]=s[e],[u,d]=s[e+1],f=(d-l)/(u-t),p=.4,m=.6;c([o(t,l+p,0),o(u,d+p,0),o(u,d+p,m),o(t,l+p,m)],[-f*n,1,-f*r]),c([o(t,l+p,m),o(u,d+p,m),o(u,d-1.4,m),o(t,l-1.4,m)],[i,0,a]),c([o(t,l+p,0),o(u,d+p,0),o(u,d-.25,0),o(t,l-.25,0)],[-i,0,-a])}c([o(487,1.76,0),o(487,1.76,.6),o(487,-7,.6),o(487,-7,0)],[n,0,r],.9),c([o(444,10.4,0),o(444,10.4,.6),o(444,8.6,.6),o(444,8.6,0)],[-n,0,-r])}U.ea=255;for(let e of[-1,1]){let t=pt+e*8*E,n=pt+e*37*E;U.lathe([[646,-7,W.QUAY],[646,2.6,W.TRIM],[645.9,2.7,W.PAVE],[634.1,2.7,W.TRIM],[634,2.6,W.QUAY],[634,-7]],{seg:50,a0:h(t,n),a1:g(t,n)}),U.lathe([[9,-7,W.QUAY],[9,2.72,W.TRIM],[8.9,2.82,W.PAVE],[5,2.82,W.TRIM],[5,3.6],[4.9,3.7,W.PAVE],[0,3.7]],{seg:20,cx:640*u(t),cz:640*l(t)}),Mn(U,640*u(t),3.7,640*l(t),2.6,0),U.lathe([[7.6,-7,W.QUAY],[7.6,2.72,W.TRIM],[7.5,2.82,W.PAVE],[0,2.82]],{seg:16,cx:640*u(n),cz:640*l(n)})}U.ea=0,rn(U,0,446,0,598,7,10.3,10.3,0,9,-7,1);for(let e of[-1,1])for(let t=0;t<19;t++)i([e*6.81,10.64,446+t*8],[e*6.81,10.64,454+t*8]);U.ea=255,U.lathe([[16,-7,W.QUAY],[16,9.96,W.TRIM],[15.9,10.26,W.PAVE],[0,10.26]],{seg:32,cz:608,ao:(e,t)=>.6+.4*k(0,4,t)}),U.ea=0,Mn(U,0,10.26,608,4.2,0);for(let e=3;e<21;e++){let t=e/24*T-pt+b/24,n=(e+1)/24*T-pt+b/24;i([15.4*u(t),10.26,608+15.4*l(t)],[15.4*u(n),10.26,608+15.4*l(n)])}U.ea=255;for(let e=-5;e<=5;e++){if(!e)continue;let n=pt+e*6.6*E,r=u(n),i=l(n);U.fr=[487*r,0,487*i,u(-n),l(-n),1],U.mat=W.QUAY,U.box(-.5,-7,-1.6,26,1.1,1.6,.06),U.mat=W.TERRACE,U.box(-.5,1.1,-1.7,26.1,1.36,1.7,.05),U.fr=null,t(st,505*r-3.6*i,1.5,505*i+3.6*r,1,N(-n),Un(1,1,1,(e+6)/12)),e%2&&Mn(U,466.5*r,5.68,466.5*i,2.4,0)}U.ea=0;for(let e=pt-40*E;e<pt+40*E;e+=8.6/460){if(m(e-pt)<.03)continue;let n=u(e),r=l(e),i=y(e*460/8.6);ge(450.5*n,10,450.5*r,-e+pt),ge(470.6*n,5.68,470.6*r,-e+pt),i%3==0&&(I(`cypress`,447*n,10,447*r,.9),I(i%2?`bloom`:`olive`,465*n,5.68,465*r,.9),t(he,484.5*n,1.36,484.5*r,1.5)),i%5==2&&t(st,491.5*n,1.5,491.5*r,1,N(-e+(i%2?.3:2.8)),Un(1,1,1,i*37%255/255))}{let n=new F(32768),r=[];for(let e of[-1,1])In(n,433,pt+h(e*4.5,e*23)*E,pt+g(e*4.5,e*23)*E,9,1,9+e,r),o.halls.push(433,pt+e*13.75*E,9.25*E,9);t(e([n.build()],q.SOLID),0,0,0);for(let e of r)e[4]===0?d()<.5&&pe(e[0],e[1],e[2],e[3]):B(d()*5|0,e[0],e[1],e[2],1.1)}{let[n,r]=Be,o=205*E,s=290*E,c=16.3,f=51.99999999999999;{let i=(o+s)/2,a=38*u(i),d=38*l(i),p=e=>{let t=new F(16384);return t.ea=255,t.lathe([[f,-6,W.QUAY],[f,1.44,W.TRIM],[51.89999999999999,1.54,W.PAVE],[48.599999999999994,1.54,W.STEP],...e?[]:ht(48.599999999999994,1.54,82),[24,c,W.PAVE],[22,c,W.PAVE]],{seg:44,cx:-a,cz:-d,a0:o,a1:s,up:e?W.STEP:void 0,ao:e?(e,t)=>t<1?.6+.4*k(-6,1,t):e>24.1&&e<48.599999999999994?.8:1:gt([48.599999999999994,1.54,82])}),t.build()};t(e([p(0),p(1)],q.SOLID,105,1e9,1e9),n+a,0,r+d)}U.ea=255,U.lathe([[24.4,2,W.QUAY],[24.4,16,W.TRIM],[24.3,c,W.PAVE],[0,c]],{seg:64,cx:n,cz:r,a0:s,a1:o+T}),U.lathe([[22,c,W.PAVE],[0,c]],{seg:24,cx:n,cz:r,a0:o,a1:s});for(let[e,t]of[[o,-1],[s,1]]){let i=u(e),a=l(e);U.mat=W.QUAY,U.quad(U.v(n+24*i,c,r+24*a,-a*t,0,i*t),U.v(n+f*i,1.5,r+f*a,-a*t,0,i*t),U.v(n+f*i,-6,r+f*a,-a*t,0,i*t),U.v(n+24*i,-6,r+24*a,-a*t,0,i*t))}U.ea=0;for(let e=0;e<42;e++){let t=O(s,o+T,e/42),a=O(s,o+T,(e+1)/42);i([n+23.7*u(t),c,r+23.7*l(t)],[n+23.7*u(a),c,r+23.7*l(a)])}for(let[e,t]of[[o,1],[s,-1]]){let i=u(e),a=l(e),o=-a*t,s=i*t,d=48.599999999999994,f=.55,p=e=>c-(e-24)*.6+.95,m=(e,t,c,l,u,d,f=1)=>U.v(n+e*i+o*c,t,r+e*a+s*c,l,u,d,f);U.mat=W.TRIM,U.quad(m(24,p(24),f,o,0,s),m(d,p(d),f,o,0,s),m(d,p(d)-1.3,f,o,0,s,.6),m(24,p(24)-1.3,f,o,0,s,.6)),U.quad(m(24,p(24),0,-o,0,-s),m(d,p(d),0,-o,0,-s),m(d,p(d)-1,0,-o,0,-s),m(24,p(24)-1,0,-o,0,-s)),U.quad(m(24,p(24),0,.6*i,1,.6*a),m(d,p(d),0,.6*i,1,.6*a),m(d,p(d),f,.6*i,1,.6*a),m(24,p(24),f,.6*i,1,.6*a)),U.quad(m(d,p(d),0,i,0,a),m(d,p(d),f,i,0,a),m(d,p(d)-1.3,f,i,0,a),m(d,p(d)-1.3,0,i,0,a)),U.quad(m(24,p(24),0,-i,0,-a),m(24,p(24),f,-i,0,-a),m(24,c,f,-i,0,-a),m(24,c,0,-i,0,-a))}for(let e=0;e<12;e++){let t=s+.2+e*.2,i=20.5;ge(n+i*u(t),c,r+i*l(t),-t+b/2),e%3==1&&I(`cypress`,n+18*u(t),c,r+18*l(t))}for(let e=0;e<5;e++){let t=o+.12+e*.13,i=20.8;ge(n+i*u(t),c,r+i*l(t),-t+b/2)}I(`cypress`,n+17*u(o+.3),c,r+17*l(o+.3),1.1),I(`bloom`,n+15*u(o+.75),c,r+15*l(o+.75));for(let e=0;e<40;e++){let e=s+.3+d()*2.2,t=p(13,19.5);B(d()*5|0,n+t*u(e),c,r+t*l(e))}I(`olive`,n+9,c,r-12),I(`pine`,n+15,c,r+3),we(n+40,a(n+40,r+16)-.2,r+16,2.9);for(let e=0;e<110;e++){let e=d()*T,i=p(30,95),o=n+14+i*u(e),s=r+14+i*l(e),c=a(o,s);c<5&&c>-3.5&&x(o-n,s-r)>53.99999999999999&&t(Pe[d()*3|0],o,c-.3,s,p(1,4.5),re(N(d()*6),ne(1,0,.3,p(-.5,.5))),4294967295,p(.6,1.1))}}t(e([U.build()],q.SOLID),0,0,0);let bt=new F(4096),xt=new F(16384),Ct=$e(),wt=[];bt.mat=0,bt.ea=0,xt.mat=W.FALL;{let e=-1,t=-1,n=-1,r=-1,i=De;for(let a=it.z+4;a>Ct.zh+34;a-=3){let o=Je(a),s=et(a)-(a>it.z-2?.012:0),c=Je(a-1)-o,l=x(c,1),u=bt.v(o-10/l,s,a-10*c/l,0,1,0),d=bt.v(o+10/l,s,a+10*c/l,0,1,0);e>=0&&bt.quad(e,u,d,t),e=u,t=d;let f=(s-i)/(3*l);xt.eb=y(D(f*2.5,0,1)*255),xt.ea=0;let p=xt.v(o-5/l,s+.1,a-5*c/l,0,1,.3);xt.ea=255;let m=xt.v(o+5/l,s+.1,a+5*c/l,0,1,.3);n>=0&&f>.16&&xt.quad(n,p,m,r),n=p,r=m,i=s}}t(e([bt.build()],q.WATER),0,0,0);{let n=new F(2048),r=it.t,i=H.out(r)+.33,a=-l(r),o=u(r),s=i*u(r),c=i*l(r),d=9.6;rn(n,s-a*d,c-o*d,s+a*d,c+o*d,2.4,10.31,10.31,.3,1,zt.out);for(let e of[-1,1])n.fr=[s+a*e*10.5,0,c+o*e*10.5,a,-o,1],n.mat=W.QUAY,n.box(-1.7,zt.out-.2,-2.9,1.7,10.2,2.9,.08,!1),n.mat=W.TRIM,n.box(-1.8,10.2,-3,1.8,10.4,3,.05),n.fr=null;t(e([n.build()],q.SOLID),0,0,0),_e.push([s,c,14])}let Tt=(e,t)=>[(a(e+4,t)-a(e-4,t))/8,(a(e,t+4)-a(e,t-4))/8],Et=(e,t,n,r,i,a)=>{let o=[],s=0,c=-n,l=0;for(let u=0;u<i;u++){let[i,u]=Tt(e,t),d=x(i,u),f=h(1,d/.12);if(l=d<.05?l+1:0,d>.001){s=s*(1-f)+n*i/d*f,c=c*(1-f)+n*u/d*f;let e=x(s,c)||1;s/=e,c/=e}if(o.push([e,t,d,s,c]),l*r>60||a(e,t))break;e+=s*r,t+=c*r}return o};wt.push(Et(Je(Ct.zh+40),Ct.zh+40,1,1.6,280,(e,t)=>a(e,t)>330).reverse());for(let e of mt){let t=-1300,n=0;for(let r=-1250;r>-2700;r-=12){let i=a(e,r),o=m(a(e,r-6)-a(e,r+6))/12;i>110&&i<420&&o>n&&(n=o,t=r)}let r=Et(e,t,1,4,16,()=>!1),i=r[r.length-1];wt.push(Et(i[0],i[1],-1,1.6,420,(e,t)=>rt(e,t)<4))}for(let e of wt){let t=null,n=0,r=e[0][0];for(let[i,o,s,c,l]of e){let e=O(7,3.6,k(.3,.9,s))*(.75+.5*M((n+=1.6)*.07+r,3.3,2)),u=[],[d,f]=Tt(i,o);xt.eb=y(k(.15,.7,s)*255);for(let t=-2;t<=2;t++){let n=i-l*e*t/2,r=o+c*e*t/2;xt.ea=y((t+2)/4*255),u.push(xt.v(n,a(n,r)+.12+.2*(1-m(t)/2),r,-d,1,-f))}if(t)for(let e=0;e<4;e++)xt.quad(t[e],u[e],u[e+1],t[e+1]);t=u}}xt.ea=xt.eb=0,t(e([xt.build()],q.SOLID,1e9,1e9,1e9,0,zn),0,0,0);for(let e=0;e<13;e++){let n=p(0,T),r=[232,232,398,398,105,300,232,398,232,398,105,232,300][e];t(dt,r*u(n),p(9,26),r*l(n),1,N(-n-b/2),Un(1,1,1,e/13))}}let q={SOLID:0,LEAF:1,CRYSTAL:2,GLASS:3,WATER:4,CASCADE:5},zn=1,Bn=8,Vn=16,Hn=[0,0,0,1],Un=(e,t,n,r=1)=>(y(D(r,0,1)*255)<<24|y(D(n,0,1)*255)<<16|y(D(t,0,1)*255)<<8|y(D(e,0,1)*255))>>>0;function Wn(){let e=[],t=[],n=new ArrayBuffer(786432),r=new Float32Array(n),i=new Uint32Array(n),a=0,o=(n,r,i=1e9,a=1e9,o=1e9,s=0,c=0,l=1e9)=>(t.push({lods:n.map(t=>e.push(t)-1),kind:r,d:[i,a,o,s],d23:l,flags:c,n:0}),t.length-1),s=(o,s,c,l,u=1,d=Hn,f=4294967295,p=1)=>{if((a+1)*48>n.byteLength){let e=new ArrayBuffer(n.byteLength*2);new Uint8Array(e).set(new Uint8Array(n)),n=e,r=new Float32Array(e),i=new Uint32Array(e)}let m=a++*12;r[m]=s,r[m+1]=c,r[m+2]=l,r[m+3]=u,r[m+4]=d[0],r[m+5]=d[1],r[m+6]=d[2],r[m+7]=d[3],i[m+8]=f,i[m+9]=o,r[m+10]=t[o].flags&16?1e6:e[t[o].lods[0]].rad*u*g(1,p),r[m+11]=p,t[o].n++},c=new Uint8Array(16777216),d=new Uint8Array(16777216),S=[null,[.4,.31,.12,.3,0],[.26,.2,.4,.85,1],[.1,.19,.055,.9,1],null,[.2,.145,.095,.5,0],[.085,.2,.06,.22,0]],C=(e,t,n,r,i,a=1.5)=>{let o=g(0,_(e+1024-n-a)),s=h(2047,v(e+1024+n+a)),l=g(0,_(t+1024-n-a)),u=h(2047,v(t+1024+n+a));for(let d=l;d<=u;d++)for(let l=o;l<=s;l++){let o=x(l+.5-1024-e,d+.5-1024-t),s=D((n+a-o)/a,0,1),u=(d*2048+l)*4+r;c[u]=c[u]+(i-c[u])*s}};for(let e=0;e<2048;e++)for(let t=0;t<2048;t++){let n=t+.5-1024,r=e+.5-1024,i=x(n,r),a=(e*2048+t)*4;if(i<420){let e=Le(n,r),t=Re(n,r);c[a]=e===2||t<8.5?255:0}else{d[a]=140,d[a+1]=162,d[a+2]=115;let e=f(r,n),t=i<1250?k(20,50,i-H.out(e))*k(25,60,We(e)-i)*k(14,22,rt(n,r))*(1-k(.57,.62,ot(n,r))):0;if(t>0){let e=lt(n,r),i=ft(e.b,e.s),o=S[i.kind],s=.8+.4*i.id;if(i.farm&&(c[a+2]=255*t*(1-k(1,3.2,e.edge))),o){c[a+3]=255*t*k(1.4,3.4,e.edge),c[a+1]=255*o[4];for(let e=0;e<3;e++)d[a+e]=255*p(h(1,o[e]*s));d[a+3]=255*o[3]}}}}s(o([Bt()],q.SOLID,1e9,1e9,1e9,0,32),0,0,0),s(o([Ut()],q.SOLID),0,0,0);let A=o([Gt(0),Gt(1)],q.SOLID,125,1e9,1e9);for(let e of ke)s(A,Wt[0]*u(e),Wt[1],Wt[0]*l(e),1,N(-e));let j=an();for(let e of j.chunks)s(o(e.lods,q.SOLID,R(1e9,650,500),R(1e9,1950,1500),1e9,0,33),e.c[0],e.c[1],e.c[2]),L&&(r[(a-1)*12+10]*=2);let ee=o([tn(0),tn(1)],q.SOLID,130,1e9,700),M=o([nn(0),nn(1)],q.CRYSTAL,130,1e9,420,0,65),te=(e,t)=>{let n=x(t[0]-e[0],t[2]-e[2]),r=g(1,y(n/en)),i=n/r/en,a=N(-f(t[2]-e[2],t[0]-e[0]));for(let n=0;n<r;n++){let o=n/r,c=O(e[0],t[0],o),l=O(e[1],t[1],o),u=O(e[2],t[2],o);s(ee,c,l,u,i,a,4294967295,1/i),s(M,c,l,u,i,a,4294967295,1/i)}},ne=(e,t,n,r)=>{let i=g(1,y(m(r-n)*e/en));for(let a=0;a<i;a++){let o=O(n,r,a/i),s=O(n,r,(a+1)/i);te([e*u(o),t,e*l(o)],[e*u(s),t,e*l(s)])}},re=new F(32768);for(let e=0;e<6;e++){let t=ke[e],n=u(t),r=l(t),i=(e,t,i,a,o,s,c)=>{let l=rn(re,e*n,e*r,t*n,t*r,7,i,a,o,s,c),u=g(2,y(l.L/7.8));for(let t of[-1,1])for(let i=0;i<u;i++){let a=l.L*i/u,o=l.L*(i+1)/u,s=t*6.81,c=t=>[e*n+l.ux*t+l.vx*s,l.top(t)+.34,e*r+l.uz*t+l.vz*s];te(c(a),c(o))}};i(H.moat(t)+.4,G.r0,10.31,G.y0,.5,3,zt.moat),i(H.civ(t)-.4,H.mid(t)+.4,10.31,10.31,1.15,3,zt.mid),i(H.chi(t)-.4,H.cho(t)+.4,10.31,10.31,e?.5:1,e?1:3,zt.ch),i(H.gar(t)-.4,H.out(t)+.4,10.31,10.31,1.15,3,zt.out)}s(o([re.build()],q.SOLID),0,0,0);for(let e=0;e<6;e++)for(let[t,n]of[[57.2,40.46],[69.3,30.46],[83.8,20.46]]){let r=w((G.hw+1)/t);ne(t,n,ke[e]+r,ke[e]+b/3-r)}s(o([Kt([[8.5,0],[7.25,84],[3.5,95.5],[0,101]])],q.CRYSTAL),0,44.4,0);let P=o([Jt()],q.CRYSTAL,1e9,1e9,1e9,0,64),oe=o([Yt()],q.SOLID);for(let e=0;e<16;e++){let t=e%2==0,n=e/16*T+.11,r=(t?25:47)*E,i=t?33:28,a=t?10.4:13.2,o=[l(r)*u(n),u(r),l(r)*l(n)],c=[-l(n),0,u(n)],d=ae(c,o),f=ie(c,o,d);s(P,a*u(n),44.5,a*l(n),i,f),s(oe,a*u(n),44.5,a*l(n),i,f)}let se=o([Kt([[.25,0],[1.2,2.4],[1.32,7],[.95,10.4],[0,12.6]],!0)],q.CRYSTAL),ce=o([$t()],q.SOLID);for(let e=0;e<12;e++){let t=(e+.5)/12*T,n=50.4*u(t),r=50.4*l(t);s(ce,n,40,r,1,N(-t)),s(se,n,41.7,r,1,N(-t))}let le=[72,80,88].map(e=>(K.h=e,[o([Kt([[K.r0,0],[K.r1,e-K.tip],[K.r1*.78,e-K.tip*.72],[0,e]])],q.CRYSTAL),o([Qt()],q.SOLID)]));for(let e=0;e<6;e++){let t=Ae[e],n=le[[72,80,88].indexOf(Xt[e])],r=190*u(t),i=190*l(t);s(n[0],r,12.6,i,1,N(e*.4)),s(n[1],r,0,i,1,N(e*1.3))}let I=new F(16384);on(I,H.civ,H.mid,De,0),on(I,H.chi,H.cho,De,0),on(I,H.gar,H.out,De,0),on(I,85,H.moat,De,1),on(I,Vt[0],Vt[1],39.95,1,96),on(I,58,60.4,29.9,1,192),on(I,70.5,72.9,19.9,1,192),on(I,15.5,20.1,42,1,64),on(I,57,57.8,39.84,1,192),on(I,69.5,70.3,29.84,1,192),on(I,84,84.8,19.84,1,192),s(o([I.build()],q.WATER),0,0,0),s(o([sn()],q.WATER),0,0,0),s(o([cn()],q.CASCADE),0,0,0);let z={domes:[],halls:[],villas:[],shapes:[]};return Rn({type:o,put:s,paint:C,MAP:c,balRun:te,gH:j.heightAt,hard:z}),{meshes:e,types:t,inst:n.slice(0,a*48),nI:a,MAP:c,LANDMAP:d,ground:j.drawnAt,hard:z}}let Gn=le.features.has(`timestamp-query`),J=await le.requestDevice({requiredFeatures:Gn?[`timestamp-query`,`indirect-first-instance`]:[`indirect-first-instance`]}),Kn=!1,qn=!1,Jn=0;J.lost.then(e=>{e.reason!==`destroyed`&&(Kn=!0,Jn&&=(cancelAnimationFrame(Jn),0),o(`device_lost`))});let Yn=e.getContext(`webgpu`);if(!Yn){o(`webgpu_unavailable`);return}let Xn=navigator.gpu.getPreferredCanvasFormat(),Zn=J.queue,Y=`rgba16float`,Qn=`depth32float`,$n=GPUTextureUsage,er=GPUBufferUsage,tr=GPUShaderStage,nr=tr.VERTEX|tr.FRAGMENT,X=$n.RENDER_ATTACHMENT|$n.TEXTURE_BINDING,rr=e=>J.createShaderModule({code:e}),ir=(e,t)=>{let n=J.createBuffer({size:g(16,e.byteLength+3&-4),usage:t|er.COPY_DST});return Zn.writeBuffer(n,0,e.buffer||e,e.byteOffset||0,e.byteLength),n},ar=(e,t,n,r,i={})=>J.createTexture({size:[e,t,i.layers||1],format:n,usage:r,mipLevelCount:i.mips||1}),or=(e,t=nr)=>J.createBindGroupLayout({entries:[...e].map((e,n)=>({binding:n,visibility:t,...e===`u`?{buffer:{}}:e===`r`?{buffer:{type:`read-only-storage`}}:e===`w`?{buffer:{type:`storage`}}:e===`s`?{sampler:{}}:e===`c`?{sampler:{type:`comparison`}}:e===`d`?{texture:{sampleType:`depth`}}:e===`k`?{texture:{viewDimension:`cube`}}:{texture:{}}}))}),sr=(e,t)=>J.createBindGroup({layout:e,entries:t.map((e,t)=>({binding:t,resource:e instanceof GPUBuffer?{buffer:e}:e instanceof GPUTexture?e.createView():e}))}),cr=(...e)=>J.createPipelineLayout({bindGroupLayouts:e}),lr=(e,t)=>({view:e,loadOp:t?`clear`:`load`,storeOp:`store`,clearValue:[0,0,0,0]}),ur=(e,t,n,r=`fs`,i)=>J.createRenderPipeline({layout:cr(t),vertex:{module:e,entryPoint:`vs`},fragment:{module:e,entryPoint:r,targets:[{format:n,blend:i}]}}),dr=J.createSampler({addressModeU:`repeat`,addressModeV:`repeat`,magFilter:`linear`,minFilter:`linear`,mipmapFilter:`linear`,maxAnisotropy:R(8,4,1)}),fr=J.createSampler({magFilter:`linear`,minFilter:`linear`,mipmapFilter:`linear`,maxAnisotropy:R(4,2,1)}),pr=J.createSampler({compare:`less-equal`,magFilter:`linear`,minFilter:`linear`}),mr=or(`ts`,tr.FRAGMENT),hr=rr(`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }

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
`),gr={color:{srcFactor:`one`,dstFactor:`one`},alpha:{srcFactor:`one`,dstFactor:`one`}},_r=(e,t,n)=>ur(hr,mr,t,e,n),vr={rgba8unorm:_r(`fsMip`,`rgba8unorm`),[Y]:_r(`fsMip`,Y),r16float:_r(`fsMip`,`r16float`)},yr=_r(`fsDown0`,Y),br=_r(`fsDown`,Y),xr=_r(`fsUp`,Y,gr),Sr=e=>sr(mr,[e,fr]),Cr=(e,t)=>e.createView({baseMipLevel:t,mipLevelCount:1}),wr=(e,t)=>{for(let n=1;n<t.mipLevelCount;n++){let r=e.beginRenderPass({colorAttachments:[lr(Cr(t,n),!0)]});r.setPipeline(vr[t.format]),r.setBindGroup(0,Sr(Cr(t,n-1))),r.draw(3),r.end()}},Tr=async()=>{await Zn.onSubmittedWorkDone()};i(.06),await c();let Er=e=>32-Math.clz32(e),Dr=ar(_e,_e,`rgba8unorm`,X,{mips:Er(_e)}),Or=ar(_e,_e,`rgba8unorm`,X,{mips:Er(_e)}),kr=ar(ge*4,ge*3,`rgba8unorm`,X,{mips:Er(ge)-1});{let e=rr(vt);for(let[t,n]of[[Dr,`fsA`],[Or,`fsN`],[kr,`fsLeaf`]]){let r=J.createRenderPipeline({layout:`auto`,vertex:{module:e,entryPoint:`vs`},fragment:{module:e,entryPoint:n,targets:[{format:`rgba8unorm`}]}}),i=J.createCommandEncoder(),a=i.beginRenderPass({colorAttachments:[lr(Cr(t,0),!0)]});a.setPipeline(r),a.draw(3),a.end(),wr(i,t),Zn.submit([i.finish()]),await Tr()}}let Ar=ar(ye,ye,Y,X,{mips:6}),jr=new Float32Array(4),Mr=J.createBuffer({size:16,usage:er.UNIFORM|er.COPY_DST}),Nr=or(`u`,tr.FRAGMENT),Pr=ur(rr(xt),Nr,Y),Fr=sr(Nr,[Mr]),Ir=[0,1,2,3,4].map(e=>Sr(Cr(Ar,e))),Lr=[0,1,2].map(()=>new Float32Array(216)),Rr=Lr.map(()=>J.createBuffer({size:864,usage:er.UNIFORM|er.COPY_DST})),zr=d(30*E),Br=.3,Vr=.8,Hr=gt(),Ur=Hr.Ts.map(e=>e*16*1.35);for(let e of Lr)e.set(Oe,124),e.set(Ur,128),e[131]=Vr,e[174]=1,e[179]=1;function Wr(e,t,n,r,i,a,o,s,c){let l=144+t*4;e[l]=n,e[l+1]=r,e[l+2]=i,e[l+3]=c-(n*a+r*o+i*s)}function Gr(e,t,n,r,i,a,o,s,c,d){let f=u(a),m=l(a),h=u(i),g=l(i),_=f*g,v=-f*h,y=-g*m,b=g*_-h*v,x=h*m,S=o/s,C=zr*S,w=1/C,T=1/zr,E=-(_*t+m*n+v*r),D=-(h*t+g*r)*w,O=-(y*t+b*n+x*r)*T;e[0]=h*w+c*_,e[4]=c*m,e[8]=g*w+c*v,e[12]=D+c*E,e[1]=y*T+d*_,e[5]=b*T+d*m,e[9]=x*T+d*v,e[13]=O+d*E,e[2]=0,e[6]=0,e[10]=0,e[14]=Br,e[3]=_,e[7]=m,e[11]=v,e[15]=E,e[112]=t,e[113]=n,e[114]=r,e[116]=o,e[117]=s,e[118]=1/o,e[119]=1/s,e[120]=c,e[121]=d,e[132]=h,e[133]=0,e[134]=g,e[135]=C,e[136]=y,e[137]=b,e[138]=x,e[139]=zr,e[140]=_,e[141]=m,e[142]=v,e[143]=Br;let k=1/p(C*C+1),A=1/p(zr*zr+1);Wr(e,0,(_*C+h)*k,m*C*k,(v*C+g)*k,t,n,r,0),Wr(e,1,(_*C-h)*k,m*C*k,(v*C-g)*k,t,n,r,0),Wr(e,2,(_*zr+y)*A,(m*zr+b)*A,(v*zr+x)*A,t,n,r,0),Wr(e,3,(_*zr-y)*A,(m*zr-b)*A,(v*zr-x)*A,t,n,r,0),Wr(e,4,_,m,v,t,n,r,0),Wr(e,5,0,0,0,0,0,0,1e9)}let Kr=P([Oe[2],0,-Oe[0]]),qr=ae(Oe,Kr);function Jr(e,t,n,r,i,a,o,s,c){let l=2*i/s,u=y((Kr[0]*t+Kr[1]*n+Kr[2]*r)/l)*l,d=y((qr[0]*t+qr[1]*n+qr[2]*r)/l)*l,f=Oe[0]*t+Oe[1]*n+Oe[2]*r,p=o-a,m=Lr[2];for(let t=0;t<3;t++)m[e+t*4]=Kr[t]/i,m[e+t*4+1]=qr[t]/i,m[e+t*4+2]=-Oe[t]/p,m[e+t*4+3]=0;m[e+12]=-u/i,m[e+13]=-d/i,m[e+14]=(o+f)/p,m[e+15]=1;for(let t=0;t<16;t++)Lr[0][e+t]=m[e+t],Lr[1][e+t]=m[e+t];if(c){for(let t=0;t<16;t++)m[t]=m[e+t];Wr(m,0,Kr[0],Kr[1],Kr[2],0,0,0,i-u),Wr(m,1,-Kr[0],-Kr[1],-Kr[2],0,0,0,i+u),Wr(m,2,qr[0],qr[1],qr[2],0,0,0,i-d),Wr(m,3,-qr[0],-qr[1],-qr[2],0,0,0,i+d),Wr(m,4,0,0,0,0,0,0,1e9),Wr(m,5,0,0,0,0,0,0,1e9)}}i(.14),await c();let Yr=ar(256,128,Y,X),Xr=ar(256,256,Y,X,{layers:6,mips:9}),Zr=ar(256,256,Y,X,{layers:6,mips:6}),Qr=ar(16,16,Y,X,{layers:6}),$r=(e,t={})=>e.createView({dimension:`cube`,...t});{let e=rr(yt(Hr)),t=J.createCommandEncoder(),n=async()=>{Zn.submit([t.finish()]),await Tr(),t=J.createCommandEncoder()},r=t.beginRenderPass({colorAttachments:[lr(Yr.createView(),!0)]});r.setPipeline(J.createRenderPipeline({layout:`auto`,vertex:{module:e,entryPoint:`vs`},fragment:{module:e,entryPoint:`fs`,targets:[{format:Y}]}})),r.draw(3),r.end(),Zn.writeBuffer(Rr[0],0,Lr[0]),await n();let i=or(`ussttk`,nr),a=rr(bt),o=J.createRenderPipeline({layout:cr(i),vertex:{module:a,entryPoint:`vs`},fragment:{module:a,entryPoint:`fs`,targets:[{format:Y}]}}),s=(e,t,n)=>e.createView({dimension:`2d`,baseArrayLayer:t,arrayLayerCount:1,baseMipLevel:n,mipLevelCount:1}),c=(e,n,a,c,l)=>{r=t.beginRenderPass({colorAttachments:[lr(s(e,n,a),!0)]}),r.setPipeline(o),r.setBindGroup(0,sr(i,[Rr[0],dr,fr,Yr,Dr,l])),r.draw(3,1,0,n+6*c),r.end()};for(let e=0;e<6;e++)c(Xr,e,0,0,$r(Qr));for(let e=1;e<9;e++)for(let t=0;t<6;t++)c(Xr,t,e,1,$r(Xr,{baseMipLevel:e-1,mipLevelCount:1}));await n();for(let e=0;e<6;e++){for(let t=0;t<6;t++)c(Zr,t,e,2+e,$r(Xr));await n()}for(let e=0;e<6;e++)c(Qr,e,0,9,$r(Xr));Zn.submit([t.finish()]),await Tr()}i(.28),await c();let ei=Wn();i(.68),await c();let ti=0,ni=0;for(let e of ei.meshes)e.v0=ti,e.i0=ni,e.ni=e.ib.length,ti+=e.nv,ni+=e.ni;let ri=J.createBuffer({size:g(16,ti*20),usage:er.VERTEX|er.COPY_DST}),ii=J.createBuffer({size:g(16,ni*4),usage:er.INDEX|er.COPY_DST});for(let e of ei.meshes)e.nv&&Zn.writeBuffer(ri,e.v0*20,e.vb),e.ni&&Zn.writeBuffer(ii,e.i0*4,e.ib),e.vb=e.ib=null;let ai=ir(new Uint8Array(ei.inst),er.STORAGE);await Tr();let oi=[],si=new ArrayBuffer(ei.types.length*48),ci=new Uint32Array(si),li=new Float32Array(si),ui=0;ei.types.forEach((e,t)=>{for(let n=0;n<4;n++)n<e.lods.length?(ci[t*12+n]=oi.length,oi.push({mesh:ei.meshes[e.lods[n]],kind:e.kind,flags:e.flags,first:ui,n:e.n,lod:n}),ui+=e.n):ci[t*12+n]=4294967295;li.set(e.d,t*12+4),li[t*12+8]=e.d23});let di=new Uint32Array(oi.length*5);oi.forEach((e,t)=>di.set([e.mesh.ni,0,e.mesh.i0,e.mesh.v0,e.first],t*5));let fi=ir(new Uint8Array(si),er.STORAGE),pi=[0,1,2].map(()=>ir(di,er.STORAGE|er.INDIRECT|er.COPY_SRC)),mi=[0,1,2].map(()=>J.createBuffer({size:g(16,ui*4),usage:er.STORAGE})),hi=or(`urrww`,tr.COMPUTE),gi=rr(Ct),_i=J.createComputePipeline({layout:cr(hi),compute:{module:gi,entryPoint:`reset`}}),vi=J.createComputePipeline({layout:cr(hi),compute:{module:gi,entryPoint:`cull`}}),yi=[0,1,2].map(e=>sr(hi,[Rr[e],ai,fi,pi[e],mi[e]])),bi=v(oi.length/64),xi=v(ei.nI/64),Si=(e,t=0,n=0)=>new Uint32Array(oi.map((r,i)=>r.kind===e&&!(r.flags&t)&&(r.flags&n)===n?i:-1).filter(e=>e>=0)),Z=[q.SOLID,q.LEAF,q.CRYSTAL,q.GLASS,q.WATER,q.CASCADE].map(e=>({all:Si(e,32),mir:Si(e,34),gnd:Si(e,0,32),gndMir:Si(e,2,32),near:Si(e,5),cast:Si(e,12)})),Ci=Si(q.CRYSTAL,64),wi=Si(q.CRYSTAL,0,64),Ti=ar(V,V,`rgba8unorm`,X|$n.COPY_DST,{mips:5}),Ei=ar(V,V,`rgba8unorm`,X|$n.COPY_DST,{mips:5}),Di=e=>{if(V===2048)return e;let t=new Uint8Array(V*V*4);for(let n=0;n<1024;n++)for(let r=0;r<1024;r++)for(let i=0;i<4;i++){let a=(n*4096+r*2)*4+i;t[(n*1024+r)*4+i]=e[a]+e[a+4]+e[a+8192]+e[a+8196]+2>>2}return t};Zn.writeTexture({texture:Ti},Di(ei.MAP),{bytesPerRow:V*4},[V,V]),Zn.writeTexture({texture:Ei},Di(ei.LANDMAP),{bytesPerRow:V*4},[V,V]),ei.MAP=ei.LANDMAP=null;{let e=J.createCommandEncoder();wr(e,Ti),wr(e,Ei),Zn.submit([e.finish()])}await Tr();let Oi=or(`ussrrttttt`),ki=or(`tdttkddddtc`,tr.FRAGMENT),Ai=cr(Oi),ji=cr(Oi,ki),Mi=[0,1,2].map(e=>sr(Oi,[Rr[e],dr,fr,ai,mi[e],Dr,Or,kr,Ti,Ei])),Ni=(e,t,n)=>({shaderLocation:e,offset:t,format:n}),Pi=[{arrayStride:20,attributes:[Ni(0,0,`float32x3`),Ni(1,12,`snorm8x4`),Ni(2,16,`unorm8x4`)]}],Fi=rr(L>1?Dt:Et),Ii=rr(Tt),Li=rr(Pt+It),Ri=(e,t,n,r)=>J.createRenderPipeline({layout:Ai,vertex:{module:Fi,entryPoint:`vs`,buffers:Pi},fragment:{module:Fi,entryPoint:r?`fsDepth`:`fs`,targets:[`rgba8unorm`,Y,`rgba8unorm`].map(e=>({format:e,writeMask:r?0:15})),constants:{REFL:t}},primitive:{cullMode:e},depthStencil:{format:Qn,depthWriteEnabled:!n,depthCompare:n?`equal`:`greater`}}),zi=L<2,Bi=e=>[Ri(`back`,e),zi?Ri(`none`,e,!0):Ri(`none`,e),zi&&Ri(`none`,e,!1,!0)],Vi=L<2?Bi(0):[Ri(`back`,0)],Hi=xe&&Bi(1),Q=(e,t,n)=>{for(let r=0;r<n.length;r++)e.drawIndexedIndirect(pi[t],n[r]*20)},Ui=(e,t,n,r)=>{zi&&(e.setPipeline(n[2]),Q(e,t,r)),e.setPipeline(n[1]),Q(e,t,r)},Wi=(e,t,n,r)=>J.createRenderPipeline({layout:Ai,vertex:{module:Fi,entryPoint:`vs`,buffers:Pi},fragment:{module:Fi,entryPoint:e,targets:[`rgba8unorm`,Y,`rgba8unorm`].map(e=>({format:e,writeMask:r}))},primitive:{cullMode:`none`},depthStencil:{format:Qn,depthWriteEnabled:t,depthCompare:n}}),Gi=L>1&&Wi(`fsPre`,!0,`greater`,0),Ki=L>1&&Wi(`fsLeafLow`,!1,`equal`,15),qi=(e,t,n)=>J.createRenderPipeline({layout:Ai,vertex:{module:Ii,entryPoint:`vs`,buffers:Pi},fragment:t?{module:Ii,entryPoint:t,targets:[]}:void 0,primitive:{cullMode:n},depthStencil:{format:e,depthWriteEnabled:!0,depthCompare:`less`,depthBias:2,depthBiasSlopeScale:2.2}}),Ji=e=>[qi(e,null,`back`),qi(e,`fsLeaf`,`none`),qi(e,`fsCrystal`,`none`),qi(e,`fsGlass`,`none`)],Yi={color:{srcFactor:`one`,dstFactor:`one-minus-src-alpha`},alpha:{srcFactor:`one`,dstFactor:`one-minus-src-alpha`}},Xi=(e,t,n,r)=>J.createRenderPipeline({layout:ji,vertex:{module:Li,entryPoint:`vs`,buffers:Pi},fragment:{module:Li,entryPoint:e,targets:[{format:Y,blend:r}]},primitive:{cullMode:t},depthStencil:{format:Qn,depthWriteEnabled:n,depthCompare:`greater`}}),Zi=Xi(`fsCrystal`,`back`,!0),Qi=Xi(`fsWater`,`none`,!0),$i=Xi(`fsGlass`,`front`,!1,Yi),ea=Xi(`fsGlass`,`back`,!1,Yi),ta=Xi(`fsCascade`,`none`,!1,Yi);i(.82),await c();let na=`depth16unorm`,ra=ue?Qn:na,ia=[ar(z[0]||1,z[0]||1,Qn,X),ar(z[1],z[1],na,X),ar(z[2],z[2],ra,X),ar(z[3],z[3],ra,X)],aa=B?Ji(Qn):null,oa=Ji(na),sa=ue?aa:oa,ca=ar(ve,ve,`r16float`,X,{mips:8}),la=(e,t=!0)=>({colorAttachments:[],depthStencilAttachment:{view:e.createView(),depthClearValue:1,depthLoadOp:t?`clear`:`load`,depthStoreOp:`store`}}),ua=(e,t)=>{e.setBindGroup(0,yi[t]),e.setPipeline(_i),e.dispatchWorkgroups(bi),e.setPipeline(vi),e.dispatchWorkgroups(xi)},da=R(1,se?4:1,4),fa=async(e,t,n,r=0,i=Kr,a=qr)=>{let o=r?da:1,s=Lr[2],c=e.width/o;for(let l=0;l<o;l++)for(let u=0;u<o;u++){if(o>1){let e=r*(2*u/o-1),t=e+2*r/o,n=r*(2*l/o-1),c=n+2*r/o;Wr(s,0,i[0],i[1],i[2],0,0,0,-e),Wr(s,1,-i[0],-i[1],-i[2],0,0,0,t),Wr(s,2,a[0],a[1],a[2],0,0,0,-n),Wr(s,3,-a[0],-a[1],-a[2],0,0,0,c)}Zn.writeBuffer(Rr[2],0,s);let d=J.createCommandEncoder(),f=d.beginComputePass();ua(f,2),f.end();let p=d.beginRenderPass(la(e,u+l===0));p.setBindGroup(0,Mi[2]),p.setVertexBuffer(0,ri),p.setIndexBuffer(ii,`uint32`),o>1&&p.setScissorRect(c*u,c*(o-1-l),c,c),p.setPipeline(t[0]),Q(p,2,Z[q.SOLID].cast),p.setPipeline(t[1]),Q(p,2,Z[q.LEAF].cast),n&&(p.setPipeline(t[2]),Q(p,2,Z[q.CRYSTAL].cast),p.setPipeline(t[3]),Q(p,2,Z[q.GLASS].cast)),p.end(),Zn.submit([d.finish()]),o>1&&await Tr()}};{let e=Lr[2];e[173]=2,e[174]=0,e[175]=0,e[176]=0,e[177]=0,e[178]=0,e[180]=R(0,se?250:100,250),Jr(64,0,0,0,480,-900,900,z[1],!0),await fa(ia[1],oa,!0,480),await Tr(),Jr(80,0,0,0,1400,-2600,2600,z[2],!0),e[174]=.2,await fa(ia[2],sa,!0,1400),await Tr(),Jr(96,0,0,0,6800,-9e3,9e3,z[3],!0),e[174]=1,await fa(ia[3],sa,!0,6800),await Tr(),e.fill(0,0,16),e[0]=1/512,e[9]=-1/512,e[6]=-1/260,e[14]=200/260,e[15]=1,e[174]=0,Wr(e,0,1,0,0,0,0,0,512),Wr(e,1,-1,0,0,0,0,0,512),Wr(e,2,0,0,1,0,0,0,512),Wr(e,3,0,0,-1,0,0,0,512);let t=ar(ve,ve,B?Qn:na,X);await fa(t,aa||oa,!0,512,[1,0,0],[0,0,-1]);let n=or(`d`,tr.FRAGMENT),r=rr(`
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i32(i & 1u) * 4 - 1), f32(i32(i >> 1u) * 4 - 1), 0., 1.); }
@group(0) @binding(0) var t: texture_depth_2d; @fragment fn fs(@builtin(position) fc: vec4f) -> @location(0) vec4f { return vec4f(200. - 260. * textureLoad(t, vec2i(fc.xy), 0), 0., 0., 1.); }`),i=J.createCommandEncoder(),a=i.beginRenderPass({colorAttachments:[lr(Cr(ca,0),!0)]});a.setPipeline(ur(r,n,`r16float`)),a.setBindGroup(0,sr(n,[t])),a.draw(3),a.end(),wr(i,ca),Zn.submit([i.finish()]),t.destroy(),e[174]=1,e[175]=1,e[180]=0}let pa=la(ia[0]),ma=or(`ussctttdttkkddddtttt`,tr.FRAGMENT),ha=or(`udtt`,tr.FRAGMENT),ga=or(`ustdttk`,tr.FRAGMENT),_a=we&&ur(rr(Ft),ga,Y,`fs`,gr),va=or(`ucddd`,tr.FRAGMENT),ya=Ce&&ur(rr(At),va,`rg16float`),ba=or(`usttd`,tr.FRAGMENT),xa=or(`ustt`,tr.FRAGMENT),Sa=ur(rr(jt),ma,Y),Ca=Se&&ur(rr(kt),ha,`rg16float`),wa=ur(rr(Mt),ba,Y),Ta=ur(rr(Nt),xa,Xn),Ea=J.createRenderPipeline({layout:cr(mr),vertex:{module:hr,entryPoint:`vsFit`},fragment:{module:hr,entryPoint:`fsFit`,targets:[{format:Y}]}}),Da=ar(1,1,`rg16float`,X|$n.COPY_DST),Oa=ar(1,1,Qn,X),ka=ar(1,1,Y,X);Zn.writeTexture({texture:Da},new Uint16Array([15360,15360]),{},[1,1]);let Aa=[0,1,2,3,4,5].map(e=>({colorAttachments:[lr(Cr(Ar,e),!0)]})),ja=0,Ma=0,Na=0,Pa=0,Fa=0,Ia=0,La=[],Ra=null,za,Ba,Va,Ha,Ua,Wa,Ga,Ka,qa,Ja,Ya,Xa,Za,Qa,$a,eo=[],to,no=[],ro=[],io,ao,oo,so,co,lo=[],uo=[],fo,po,mo,ho,go,_o=Te,vo=R(3686400,2073600,921600),yo=se?25e4:4e5,bo=se&&L>1?41e4:vo,xo=0,So=0,Co=0,wo=0,To=0,Eo=3,$=new Float64Array(16);function Do(e,t,n,r,i,a){let o=r-e,s=i-t,c=a-n;$[0]=e,$[1]=t,$[2]=n,$[3]=f(o,-c),$[4]=f(s,p(o*o+c*c))}function Oo(){let t=h(window.devicePixelRatio||1,1.5);Fa=g(2,y((e.clientWidth||window.innerWidth)*t)),Ia=g(2,y((e.clientHeight||window.innerHeight)*t));let n=h(1,p(h(bo,vo)/(Fa*Ia))),r=g(2,y(Fa*n)&-2),i=g(2,y(Ia*n)&-2);if(r===ja&&i===Ma)return;let a=Ra&&Ra[$[14]+1&1];ja=r,Ma=i,Na=ja>>1,Pa=Ma>>1,e.width=ja,e.height=Ma,Yn.configure({device:J,format:Xn,alphaMode:`opaque`});for(let e of La)e!==a&&e.destroy();La=[];let o=(e,t,n,r=X)=>{let i=ar(e,t,n,r);return La.push(i),i},s=(e,t)=>[o(e,t,`rgba8unorm`),o(e,t,Y),o(e,t,`rgba8unorm`),o(e,t,Qn,X|$n.COPY_SRC)],c=s(ja,Ma),l=xe?s(Na,Pa):null,u=o(ja,Ma,Y,X|$n.COPY_SRC),d=o(ja,Ma,Y,$n.TEXTURE_BINDING|$n.COPY_DST),f=o(ja,Ma,Qn,$n.TEXTURE_BINDING|$n.COPY_DST),m=xe?o(Na,Pa,Y):ka,_=Se?o(ja>>1,Ma>>1,`rg16float`):Da;Ra=[o(ja,Ma,Y),o(ja,Ma,Y)];let v=e=>({colorAttachments:[lr(e[0].createView(),!0),lr(e[1].createView(),!0),lr(e[2].createView(),!0)],depthStencilAttachment:{view:e[3].createView(),depthClearValue:0,depthLoadOp:`clear`,depthStoreOp:`store`}}),b=(e,t)=>({colorAttachments:[lr(e.createView(),!1)],depthStencilAttachment:{view:t.createView(),depthLoadOp:`load`,depthStoreOp:`store`}});za=v(c),xe&&(Va=v(l)),Ba={colorAttachments:[0,1,2].map(e=>lr(c[e].createView(),!1)),depthStencilAttachment:{view:c[3].createView(),depthLoadOp:`load`,depthStoreOp:`store`}};let x=Ce?o(ja>>2,Ma>>2,`rg16float`):Da;Se&&(Ha={colorAttachments:[lr(_.createView(),!0)]},oo=sr(ha,[Rr[0],c[3],c[1],c[2]])),Ce&&(Ua={colorAttachments:[lr(x.createView(),!0)]},Wa=sr(va,[Rr[0],pr,c[3],ia[1],ia[2]])),qa={colorAttachments:[lr(u.createView(),!0)]},xe&&(Ja={colorAttachments:[lr(m.createView(),!0)]}),we&&(Ga={colorAttachments:[lr(u.createView(),!1)]},Ka=sr(ga,[Rr[0],fr,d,f,c[1],c[2],$r(Zr)])),Ya=b(u,c[3]),Xa=b(u,c[3]),Qa=b(u,c[3]),$a=b(u,c[3]),xe&&(Za=b(m,l[3]));let S=(e,t,n,r)=>sr(ma,[e,fr,dr,pr,t[0],t[1],t[2],t[3],n,Yr,$r(Zr),$r(Qr),ia[0],ia[1],ia[2],ia[3],Ar,Dr,ca,r]);io=S(Rr[0],c,_,x),xe&&(ao=S(Rr[1],l,Da,Da));let C=(e,t,n)=>sr(ki,[e,t,n,Yr,$r(Zr),ia[0],ia[1],ia[2],ia[3],Ar,pr]);so=C(d,f,m),xe&&(co=C(ka,Oa,ka)),eo=[0,1].map(e=>({colorAttachments:[lr(Ra[e].createView(),!0)]})),lo=[0,1].map(e=>sr(ba,[Rr[0],fr,u,Ra[1-e],c[3]]));let w=[];for(let e=0;e<_o;e++)w.push(o(g(1,ja>>e+1),g(1,Ma>>e+1),Y));no=[],ro=[[],[]];for(let e=0;e<_o;e++){no.push({colorAttachments:[lr(w[e].createView(),!0)]});for(let t of[0,1])ro[t].push(Sr(e?w[e-1].createView():Ra[t].createView()))}for(let e=_o-1;e>0;e--){no.push({colorAttachments:[lr(w[e-1].createView(),!1)]});for(let t of[0,1])ro[t].push(Sr(w[e].createView()))}if(to={colorAttachments:[{view:null,loadOp:`clear`,storeOp:`store`,clearValue:[0,0,0,1]}]},uo=[0,1].map(e=>sr(xa,[Rr[0],fr,Ra[e],w[0]])),fo={texture:u},po={texture:d},mo={texture:c[3]},ho={texture:f},go=[ja,Ma],a){let e=J.createCommandEncoder(),t=Sr(a.createView());for(let n of Ra){let r=e.beginRenderPass({colorAttachments:[lr(n.createView(),!0)]});r.setPipeline(Ea),r.setBindGroup(0,t),r.draw(3),r.end()}Zn.submit([e.finish()]),a.destroy()}else $[13]=1;xo=Co=0,So=-300}Oo(),window.addEventListener(`resize`,Oo);let ko=new Float32Array(32);for(let e=0;e<16;e++){let t=(e,t)=>{let n=1,r=0;for(;e>0;)n/=t,r+=e%t*n,e=_(e/t);return r};ko[e*2]=t(e+1,2)-.5,ko[e*2+1]=t(e+1,3)-.5}let Ao=new Float32Array(16),jo=[null];function Mo(e){let t=Lr[0],n=Lr[1],r=Lr[2],i=$[14],a=$[8],o=i&1,s=$[0],c=$[1],u=$[2],d=(i&15)*2;Gr(t,s,c,u,$[3],$[4],ja,Ma,0,0);for(let e=0;e<16;e++)t[32+e]=Ao[e],Ao[e]=t[e];Gr(t,s,c,u,$[3],$[4],ja,Ma,ko[d]*2/ja,ko[d+1]*2/Ma),t[115]=a,t[122]=i,t[123]=-1e9,t[131]=Vr*e;let f=a%12,p=(f<6?f:f-12)/.7;t[168]=f,t[169]=.5+.5*l(a*T/7),t[170]=S(-p*p),t[172]=$[13],t[173]=0,t[174]=de,t[175]=1,t[176]=s,t[177]=c,t[178]=u,t[179]=1/de;let m=xe?1-k(170,235,c):0;for(let e=0;e<5;e++){let n=144+e*4;t[n+1]*De+t[n+3]<-445&&(m=0)}if(t[171]=m,B&&(Jr(48,s+t[140]*36,c+t[141]*36,u+t[142]*36,46,-420,700,B,!0),r[115]=a,r[173]=2,r[174]=1.85*de,r[175]=1,r[176]=s,r[177]=c,r[178]=u,Zn.writeBuffer(Rr[2],0,r)),xe){Gr(n,s,2*De-c,u,$[3],-$[4],Na,Pa,0,0),n[115]=a,n[122]=i,n[123]=6.45;for(let e=0;e<4;e++)n[168+e]=t[168+e];n[173]=1,n[174]=3*de,n[175]=1,n[176]=s,n[177]=c,n[178]=u,Zn.writeBuffer(Rr[1],0,n)}Zn.writeBuffer(Rr[0],0,t),jr[0]=a,Zn.writeBuffer(Mr,0,jr);let h=J.createCommandEncoder(),g=h.beginRenderPass(Aa[0]);g.setPipeline(Pr),g.setBindGroup(0,Fr),g.draw(3),g.end();for(let e=1;e<6;e++)g=h.beginRenderPass(Aa[e]),g.setPipeline(vr[Y]),g.setBindGroup(0,Ir[e-1]),g.draw(3),g.end();let _=h.beginComputePass();ua(_,0),m>0&&ua(_,1),B&&ua(_,2),_.end(),B&&(g=h.beginRenderPass(pa),g.setBindGroup(0,Mi[2]),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(aa[0]),Q(g,2,Z[q.SOLID].near),g.setPipeline(aa[1]),Q(g,2,Z[q.LEAF].near),g.end()),m>0&&(g=h.beginRenderPass(Va),g.setBindGroup(0,Mi[1]),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Hi[0]),Q(g,1,Z[q.SOLID].mir),Ui(g,1,Hi,Z[q.LEAF].mir),g.setPipeline(Hi[0]),Q(g,1,Z[q.SOLID].gndMir),g.end(),g=h.beginRenderPass(Ja),g.setPipeline(Sa),g.setBindGroup(0,ao),g.draw(3),g.end(),g=h.beginRenderPass(Za),g.setBindGroup(0,Mi[1]),g.setBindGroup(1,co),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Zi),Q(g,1,Z[q.CRYSTAL].mir),g.setPipeline(ta),Q(g,1,Z[q.CASCADE].mir),g.setPipeline($i),Q(g,1,Z[q.GLASS].mir),g.setPipeline(ea),Q(g,1,Z[q.GLASS].mir),g.end()),g=h.beginRenderPass(za),g.setBindGroup(0,Mi[0]),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Vi[0]),Q(g,0,Z[q.SOLID].all),L<2?Ui(g,0,Vi,Z[q.LEAF].all):(g.setPipeline(Gi),Q(g,0,Z[q.LEAF].all),g.end(),g=h.beginRenderPass(Ba),g.setBindGroup(0,Mi[0]),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Ki),Q(g,0,Z[q.LEAF].all)),g.setPipeline(Vi[0]),Q(g,0,Z[q.SOLID].gnd),g.end(),Se&&(g=h.beginRenderPass(Ha),g.setPipeline(Ca),g.setBindGroup(0,oo),g.draw(3),g.end()),Ce&&(g=h.beginRenderPass(Ua),g.setPipeline(ya),g.setBindGroup(0,Wa),g.draw(3),g.end()),g=h.beginRenderPass(qa),g.setPipeline(Sa),g.setBindGroup(0,io),g.draw(3),g.end(),h.copyTextureToTexture(fo,po,go),h.copyTextureToTexture(mo,ho,go),we&&(g=h.beginRenderPass(Ga),g.setPipeline(_a),g.setBindGroup(0,Ka),g.draw(3),g.end()),g=h.beginRenderPass(Ya),g.setBindGroup(0,Mi[0]),g.setBindGroup(1,so),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Zi),Q(g,0,Ci),g.end(),L<2?(h.copyTextureToTexture(fo,po,go),h.copyTextureToTexture(mo,ho,go),g=h.beginRenderPass(Xa),g.setBindGroup(0,Mi[0]),g.setBindGroup(1,so),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Zi),Q(g,0,wi),g.end(),h.copyTextureToTexture(fo,po,go),h.copyTextureToTexture(mo,ho,go),g=h.beginRenderPass(Qa),g.setBindGroup(0,Mi[0]),g.setBindGroup(1,so),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Qi),Q(g,0,Z[q.WATER].all),g.end(),g=h.beginRenderPass($a),g.setBindGroup(0,Mi[0]),g.setBindGroup(1,so),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`)):(h.copyTextureToTexture(fo,po,go),g=h.beginRenderPass($a),g.setBindGroup(0,Mi[0]),g.setBindGroup(1,so),g.setVertexBuffer(0,ri),g.setIndexBuffer(ii,`uint32`),g.setPipeline(Zi),Q(g,0,wi),g.setPipeline(Qi),Q(g,0,Z[q.WATER].all)),g.setPipeline(ta),Q(g,0,Z[q.CASCADE].all),g.setPipeline($i),Q(g,0,Z[q.GLASS].all),g.setPipeline(ea),Q(g,0,Z[q.GLASS].all),g.end(),g=h.beginRenderPass(eo[o]),g.setPipeline(wa),g.setBindGroup(0,lo[o]),g.draw(3),g.end();for(let e=0;e<no.length;e++)g=h.beginRenderPass(no[e]),g.setPipeline(e===0?yr:e<_o?br:xr),g.setBindGroup(0,ro[o][e]),g.draw(3),g.end();to.colorAttachments[0].view=Yn.getCurrentTexture().createView(),g=h.beginRenderPass(to),g.setPipeline(Ta),g.setBindGroup(0,uo[o]),g.draw(3),g.end(),jo[0]=h.finish(),Zn.submit(jo),$[14]=i+1,$[13]=0}function No(){let e=h(vo,Fa*Ia),t=bo>e?e:bo,n=xo>1?(So-Co)/(xo-1):So,r=1;n>19?(To=0,++wo>1&&(r=15/n,wo=0,Eo=h(Eo*2,60))):(wo=0,t<e&&(n<12.5?r=15/n:++To>Eo&&(r=1.15,To=0))),r=D(r,.5,1.6),r>.96&&r<1.04&&(r=1);let i=D(t*r,h(yo,e),e);bo=i<e?i:vo,xo=So=Co=0,i!==t&&Oo()}function Po(e){if(Jn=0,Kn||qn)return;Jn=requestAnimationFrame(Po);let t=$[10]?e-$[10]:16.67;$[10]=e;let r=D(t/1e3,0,.08);t>0&&t<1e3&&(So+=t)>0&&(xo++,t>Co&&(Co=t),So>1e3&&No()),$[8]+=r;let i=n.update(r,$[8]);i.resetHistory&&($[13]=1),Do(...i.cam),Mo(i.fade)}function Fo(){Kn||qn||Jn||($[10]=0,Jn=requestAnimationFrame(Po))}function Io(){Jn&&=(cancelAnimationFrame(Jn),0)}s(e=>{e.type===`pause`?(qn=!0,Io()):e.type===`resume`?(qn=!1,Fo()):e.type===`camera`&&n.cut(typeof e.index==`number`?e.index:void 0)}),i(.96);let Lo=n.update(0,0);$[13]=1,Do(...Lo.cam),Mo(Lo.fade),await Tr(),i(1),a(r),Fo()}var h=new URLSearchParams(location.search),g=document.getElementById(`c`)||document.body.appendChild(document.createElement(`canvas`)),_=h.has(`shot`)?Number(h.get(`shot`))|0:0;m({canvas:g,params:h,director:new p({entrance:h.get(`entrance`)!==`off`,shot:_,onShotChange:e=>a(e)}),cameraIds:f.map(e=>e.id),onProgress:r,onReady:i,onError:o,onHostCommand:s}).catch(e=>{console.error(e),o(`init_failed`)})})();