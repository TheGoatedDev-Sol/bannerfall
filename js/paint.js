// The "hand-painted" look: brush-stroke tile textures drawn at load time, and one material that paints
// fur, plate, mail, bark, shingles and so on straight onto the vertex colours.
import * as THREE from 'three';
import { RNG, clamp } from './util.js';

export const shared = {
  uTime: { value: 0 },
  uRim: { value: new THREE.Color(0x9fb8ff) },
  uRimK: { value: 0.35 },
  uWind: { value: 1 },
  uEnvS: { value: new THREE.Color(0x9fc4ff) },
  uEnvG: { value: new THREE.Color(0x5a4a38) },
  uEnvH: { value: new THREE.Color(0xfff4e0) },
};

const NOISE = `
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
const COAT = `
uniform float uCoat; uniform vec3 uCoatC; uniform vec4 uCoatP;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 cell(vec2 p){vec2 i=floor(p),f=fract(p);float d=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(float(x),float(y)),c=o+vec2(h21(i+o),h21(i+o+7.7))*.8+.1-f;float q=dot(c,c);if(q<d){d=q;id=h21(i+o+3.3);}}return vec2(sqrt(d),id);}
// how much of the marking colour covers this point: 1 zebra 2 rosettes 3 spots 4 tiger 5 patches 6 giant net
float coatAt(vec3 p){ float n=vn(p*5.),n2=vn(p*17.); vec2 q=vec2(p.z*uCoatP.x,(p.y+abs(p.x)*.6)*uCoatP.x);
 if(uCoat<1.5){ float leg=smoothstep(uCoatP.y+.04,uCoatP.y-.1,p.y); float a=(p.z*1.+(p.y-uCoatP.y)*.28*sign(p.z+.1)+n*.09)*uCoatP.x,b=(p.y+n*.03)*uCoatP.x*1.5; float s=mix(sin(a),sin(b),leg); return smoothstep(-.02,.22,s+(n2-.5)*.25); }
 if(uCoat<2.5){ vec2 c=cell(q); float r=c.x+(n2-.5)*.16; float gap=step(.3,vn(vec3(q*2.6,c.y*9.))); return max(smoothstep(.2,.26,r)*(1.-smoothstep(.38,.45,r))*gap,(1.-smoothstep(.13,.2,r))*step(c.y,.35)); }
 if(uCoat<3.5){ vec2 c=cell(q); return 1.-smoothstep(.2,.31,c.x+(n2-.5)*.12+c.y*.12); }
 if(uCoat<4.5){ float a=(p.z+n*.16+(p.y-uCoatP.y)*.15)*uCoatP.x; float w=.12+.6*vn(vec3(floor(a/6.283+.5)*3.,p.y*3.,2.)); return smoothstep(w,w+.16,sin(a)+(n2-.5)*.4)*(.25+.75*smoothstep(uCoatP.y-.22,uCoatP.y+.08,p.y+n*.2)); }
 if(uCoat<5.5){ return smoothstep(.5,.6,vn(p*uCoatP.x)+(n2-.5)*.08); }
 vec2 c=cell(q); return smoothstep(.3,.42,c.x); }
`;
const PATTERN = `
 vec3 rp=vRest; vec3 an=abs(vRN); vec2 uv2=an.y>.75?rp.xz:(an.x>an.z?rp.zy:rp.xy); float sc=uDetail; float k=vSurf.x+.5; float pt=1.; float sp=vSurf.y; vec3 hue=vec3(1.);
 if(k<1.){ pt=.9+.2*vn(rp*3.*sc); }
 else if(k<2.){ float w=vn(vec3(rp.x*14.,rp.y*3.,rp.z*14.)*sc); pt=.8+.34*w+.05*sin(uv2.x*220.*sc)*sin(uv2.y*220.*sc); }
 else if(k<3.){ float w=vn(rp*9.*sc),g=vn(rp*48.*sc); pt=.72+.38*w+.2*(g-.5); sp*=.5+w; }
 else if(k<4.){ vec2 q=uv2*vec2(30.,36.)*sc; q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-vec2(.5,.62); float r=length(f*vec2(1.,1.15)); pt=mix(1.22,.5,smoothstep(.2,.52,r)); pt*=.86+.28*vn(rp*8.*sc); sp*=1.2-smoothstep(.1,.5,r); }
 else if(k<5.){ float w=vn(rp*5.*sc),s=vn(vec3(rp.x*60.,rp.y*7.,rp.z*60.)*sc); pt=.78+.36*w+.16*(s-.5); float ed=smoothstep(.62,.7,vn(rp*13.*sc+7.)); pt*=1.-.05*ed; sp*=.55+.9*w; }
 else if(k<6.){ float b=vn(rp*4.*sc); vec3 q=rp+vec3(b*.05); float w=vn(vec3(q.x*70.,q.y*26.,q.z*17.)*sc),c=vn(vec3(q.x*24.,q.y*14.,q.z*7.)*sc); pt=.52+.42*w+.36*c+.16*b; if(uCoat>.5&&vSurf.z<0.) diffuseColor.rgb=mix(diffuseColor.rgb,uCoatC,coatAt(vRest)*clamp(-vSurf.z,0.,1.)); }
 else if(k<7.){ pt=.93+.1*vn(rp*8.*sc)+.05*vn(rp*60.*sc); hue=mix(vec3(1.),vec3(1.06,.97,.95),vn(rp*5.*sc)); }
 else if(k<8.){ float w=vn(vec3(rp.x*7.,rp.y*.9,rp.z*7.)*sc),g=vn(vec3(rp.x*30.,rp.y*2.2,rp.z*30.)*sc); pt=.66+.4*w+.28*g; }
 else if(k<9.){ float w=vn(rp*1.4*sc),g=vn(rp*6.*sc),c=abs(vn(rp*2.6*sc+3.)-.5); pt=.66+.4*w+.26*g; pt*=mix(.84,1.,smoothstep(.0,.03,c)); hue=mix(vec3(.96,.98,1.05),vec3(1.05,1.01,.93),w); }
 else if(k<10.){ float w=vn(rp*7.*sc); pt=.7+.6*w; hue=mix(vec3(.9,1.,.95),vec3(1.12,1.04,.8),w); }
 else if(k<11.){ float row=rp.y*3.1*sc; float r=floor(row); float ax=(an.x>an.z?rp.z:rp.x)*2.7*sc+.5*mod(r,2.); vec2 f=vec2(fract(ax),fract(row)); float id=h13(vec3(floor(ax),r,3.)); pt=.68+.5*id; pt*=mix(.5,1.,smoothstep(0.,.16,f.y))*mix(.62,1.,smoothstep(0.,.08,min(f.x,1.-f.x))); pt*=.86+.3*vn(rp*9.*sc); pt+=.12*smoothstep(.7,1.,f.y); }
 else if(k<12.){ float row=uv2.y*2.3*sc; float r=floor(row); float ax=uv2.x*1.35*sc+.5*mod(r,2.)+.2*h13(vec3(r)); vec2 f=vec2(fract(ax),fract(row)); float id=h13(vec3(floor(ax),r,1.)); vec2 e=min(f,1.-f); float m=smoothstep(.0,.07,e.x)*smoothstep(.0,.1,e.y); pt=mix(.5,.74+.42*id,m)*(.84+.32*vn(rp*5.*sc)); hue=mix(vec3(1.05,1.,.93),vec3(.95,.99,1.06),id); }
 else if(k<13.){ float w=vn(rp*3.*sc); pt=.8+.55*w; }
 else if(k<14.){ float w=vn(vec3(rp.x*9.,rp.y*1.5,rp.z*9.)*sc),g=vn(vec3(rp.x*22.,rp.y*5.,rp.z*22.)*sc); pt=.5+.62*smoothstep(.2,.75,w)+.24*g; }
 else if(k>=15.){ vec2 q=vec2(rp.z*uCoatP.z,(rp.y+abs(rp.x)*.8)*uCoatP.z*1.1); q.x+=.5*mod(floor(q.y),2.); vec2 f=abs(fract(q)-.5); float e=max(f.x,f.y*1.05); float id=h13(vec3(floor(q),2.)); pt=(.78+.34*id)*mix(1.12,.5,smoothstep(.33,.5,e)); sp*=1.1-smoothstep(.3,.5,e); float aa=clamp(max(fwidth(q.x),fwidth(q.y))*1.6-.15,0.,1.); pt=mix(pt,.92,aa); sp=mix(sp,vSurf.y*.5,aa); if(uCoat>.5&&vSurf.z<0.) diffuseColor.rgb=mix(diffuseColor.rgb,uCoatC,coatAt(vRest)*clamp(-vSurf.z,0.,1.)); }
 else { float w=vn(vec3(rp.x*26.,rp.y*3.5,rp.z*26.)*sc); pt=.6+.6*w; pt*=mix(.7,1.,fract(rp.y*1.6*sc)); }
 diffuseColor.rgb*=pt*hue; diffuseColor.rgb=mix(diffuseColor.rgb,uFlash.rgb,uFlash.a); paintSpec=sp*pt;
 if(uFade<1.){ float d=h13(vec3(gl_FragCoord.xy,1.)); if(d>uFade) discard; }
`;
// Phong material extended with the painter. Each call has its own flash, fade and detail values.
export function paintMat(o = {}) {
  const m = new THREE.MeshPhongMaterial({
    vertexColors: true,
    shininess: 26,
    specular: 0xffffff,
    side: o.side ?? THREE.FrontSide,
  });
  m.userData.uFlash = { value: new THREE.Vector4(1, 1, 1, 0) };
  m.userData.uFade = { value: 1 };
  m.userData.uDetail = { value: o.detail ?? 1 };
  m.userData.uGlowK = { value: o.glow ?? 1 };
  m.userData.uCoat = { value: 0 };
  m.userData.uCoatC = { value: new THREE.Color(0) };
  m.userData.uCoatP = { value: new THREE.Vector4(10, 0.5, 30, 0) };
  const sway = !!o.sway,
    fur = !!o.fur;
  if (fur) m.userData.uFurL = { value: o.furL ?? 0.05 };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, m.userData, shared);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 aSurf; varying vec3 vSurf; varying vec3 vRest; varying vec3 vRN; uniform float uTime; uniform float uWind;` +
          (fur ? 'attribute vec2 aShell; varying float vShell; uniform float uFurL;' : ''),
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
 vSurf=aSurf; vRest=position; vRN=normal;` +
          (fur
            ? '\n vShell=aShell.x; transformed+=normalize(normal+vec3(0.,-.55,-.75)*aShell.x)*aShell.x*aShell.y*uFurL;'
            : '') +
          (sway
            ? `
 #ifdef USE_INSTANCING
 vec3 ip=instanceMatrix[3].xyz; vRest+=ip*.37; float sw=max(0.,position.y-1.)*.012*uWind; transformed.x+=sin(uTime*1.1+ip.x*.3+position.y*.4)*sw; transformed.z+=cos(uTime*.9+ip.z*.3)*sw;
 #endif`
            : ''),
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vSurf; varying vec3 vRest; varying vec3 vRN; uniform vec4 uFlash; uniform float uFade,uDetail,uGlowK,uTime; uniform vec3 uRim,uEnvS,uEnvG,uEnvH; uniform float uRimK;` +
          (fur ? 'varying float vShell;' : '') +
          NOISE +
          COAT,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
 float paintSpec=0.;` +
          (fur
            ? `
 { vec3 fp=vRest*150.; fp.z*=.62; vec3 ci=floor(fp); float hd=h13(ci); vec3 fc=fract(fp)-.5; vec3 na=abs(vRN); float rr=na.x>na.y&&na.x>na.z?length(fc.yz):na.y>na.z?length(fc.xz):length(fc.xy); if(vSurf.x<4.5||vSurf.x>5.5||hd<vShell*.92||rr>.62*(1.-vShell*.75)) discard; }`
            : '') +
          PATTERN +
          (fur ? ' diffuseColor.rgb*=.55+.75*vShell;' : ''),
      )
      .replace('#include <specularmap_fragment>', 'float specularStrength=paintSpec*.8;')
      .replace(
        '#include <normal_fragment_maps>',
        `
 { float far=smoothstep(34.,5.,length(vViewPosition)); if(far>0.){ float bk=k<1.?.0:k<2.?.006:k<3.?.012:k<4.?.02:k<5.?.007:k<6.?.03:k<7.?.003:k<8.?.022:k<10.?.05:k<12.?.07:k<13.?.02:k<15.?.05:.02; float hh=pt*bk/sc*far; vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float det=dot(sx,r1); vec2 dh=vec2(dFdx(hh),dFdy(hh)); dh=clamp(dh,-.02,.02); vec3 gr=sign(det)*(dh.x*r1+dh.y*r2); normal=normalize(abs(det)*normal-gr); } }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `
 float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.); float up=.5+.5*normal.y;
 outgoingLight+=uRim*rim*uRimK*up*(.35+diffuseColor.rgb*1.6);
 if(k>=12.&&k<13.) outgoingLight+=diffuseColor.rgb*(.25+.5*rim);
 if(k>=3.&&k<5.){ vec3 V=normalize(vViewPosition); vec3 rf=reflect(-V,normal); float wy=dot(rf,(viewMatrix*vec4(0.,1.,0.,0.)).xyz); float wx=dot(rf,(viewMatrix*vec4(1.,0.,0.,0.)).xyz); float bl=vn(vec3(wx*3.,wy*4.,1.)); vec3 env=mix(uEnvG,uEnvS,smoothstep(-.35,.7,wy+bl*.25)); env+=uEnvH*(smoothstep(.16,.0,abs(wy-.12+bl*.1))*.55+smoothstep(.62,.9,wy)*.5); float mt=k<4.?.45:.85; outgoingLight=outgoingLight*(1.-mt*.35)+diffuseColor.rgb*env*mt*1.25*(.6+.6*paintSpec); }
 if(k>=6.&&k<7.) outgoingLight+=diffuseColor.rgb*vec3(.34,.1,.06)*rim*1.6+diffuseColor.rgb*vec3(.05,.015,.01);
 if(k>=5.&&k<6.) outgoingLight+=diffuseColor.rgb*uRim*rim*uRimK*2.2;
 float g=vSurf.z*uGlowK; if(g>0.) outgoingLight=mix(outgoingLight,diffuseColor.rgb*(1.1+.35*sin(uTime*2.+vRest.y*3.)),clamp(g,0.,1.))+diffuseColor.rgb*g*.9;
 #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'paint' + (sway ? 1 : 0) + (fur ? 'f' : '');
  return m;
}
export const glowMat = (color, opacity = 1, tex = null) =>
  new THREE.MeshBasicMaterial({
    color,
    map: tex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });

// ---- painted tiles -------------------------------------------------------
const cv = (s, h = s) => {
  const c = document.createElement('canvas');
  c.width = s;
  c.height = h;
  return c;
};
function wrapDraw(s, x, y, r, fn) {
  for (let ox = -1; ox <= 1; ox++)
    for (let oy = -1; oy <= 1; oy++) {
      const X = x + ox * s,
        Y = y + oy * s;
      if (X > -r && X < s + r && Y > -r && Y < s + r) fn(X, Y);
    }
}
const grey = (v, a = 1) => {
  v = Math.round(clamp(v, 0, 255));
  return `rgba(${v},${v},${v},${a})`;
};
function tex(c, rep = true) {
  const t = new THREE.CanvasTexture(c);
  if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function grassTile(seed = 1) {
  const s = 512,
    c = cv(s),
    g = c.getContext('2d'),
    r = RNG(seed);
  g.fillStyle = grey(112);
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 160; i++) {
    const R = r.range(30, 90),
      v = r.range(80, 150);
    wrapDraw(s, r() * s, r() * s, R, (x, y) => {
      const q = g.createRadialGradient(x, y, 0, x, y, R);
      q.addColorStop(0, grey(v, 0.35));
      q.addColorStop(1, grey(v, 0));
      g.fillStyle = q;
      g.fillRect(x - R, y - R, R * 2, R * 2);
    });
  }
  for (let i = 0; i < 5200; i++) {
    // tufts of brushed blades
    const v = 70 + 120 * (i / 5200) + r.range(-26, 26),
      L = r.range(9, 26),
      a = -Math.PI / 2 + r.range(-0.8, 0.8),
      w = r.range(1.4, 3.6),
      b = r.range(-7, 7);
    wrapDraw(s, r() * s, r() * s, 30, (x, y) => {
      g.strokeStyle = grey(v, 0.62);
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(
        x + Math.cos(a) * L * 0.5 + b,
        y + Math.sin(a) * L * 0.5,
        x + Math.cos(a) * L,
        y + Math.sin(a) * L,
      );
      g.stroke();
    });
  }
  return tex(c);
}
export function dirtTile(seed = 2) {
  const s = 512,
    c = cv(s),
    g = c.getContext('2d'),
    r = RNG(seed);
  g.fillStyle = grey(124);
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 700; i++) {
    const v = r.range(88, 160),
      R = r.range(10, 60),
      sq = r.range(0.35, 0.8),
      a = r() * 3;
    wrapDraw(s, r() * s, r() * s, R, (x, y) => {
      g.fillStyle = grey(v, 0.16);
      g.beginPath();
      g.ellipse(x, y, R, R * sq, a, 0, 7);
      g.fill();
    });
  }
  for (let i = 0; i < 420; i++) {
    const R = r.range(2.5, 11),
      sq = r.range(0.6, 0.95),
      a = r() * 3,
      v = r.range(120, 180);
    wrapDraw(s, r() * s, r() * s, 16, (x, y) => {
      g.fillStyle = grey(60, 0.5);
      g.beginPath();
      g.ellipse(x + 1.5, y + 2.5, R, R * sq, a, 0, 7);
      g.fill();
      g.fillStyle = grey(v);
      g.beginPath();
      g.ellipse(x, y, R, R * sq, a, 0, 7);
      g.fill();
      g.fillStyle = grey(v + 38, 0.8);
      g.beginPath();
      g.ellipse(x - R * 0.25, y - R * 0.3, R * 0.5, R * 0.3 * sq, a, 0, 7);
      g.fill();
    });
  }
  return tex(c);
}
export function rockTile(seed = 3) {
  const s = 512,
    c = cv(s),
    g = c.getContext('2d'),
    r = RNG(seed);
  g.fillStyle = grey(116);
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < 520; i++) {
    const R = r.range(16, 74),
      v = r.range(74, 164),
      n = r.int(4, 6),
      a0 = r() * 6;
    const pts = [...Array(n)].map((_, k) => [
      Math.cos(a0 + (k / n) * 6.283) * R * r.range(0.6, 1),
      Math.sin(a0 + (k / n) * 6.283) * R * r.range(0.4, 0.75),
    ]);
    wrapDraw(s, r() * s, r() * s, 80, (x, y) => {
      g.beginPath();
      pts.forEach((p, k) => (k ? g.lineTo(x + p[0], y + p[1]) : g.moveTo(x + p[0], y + p[1])));
      g.closePath();
      g.fillStyle = grey(v, 0.42);
      g.fill();
      g.strokeStyle = grey(v + 60, 0.28);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x + pts[0][0], y + pts[0][1]);
      g.lineTo(x + pts[1][0], y + pts[1][1]);
      g.stroke();
    });
  }
  for (let i = 0; i < 46; i++) {
    let pts = [[0, 0]],
      a = r() * 6;
    for (let k = 0; k < 6; k++) {
      a += r.range(-0.8, 0.8);
      const l = pts[pts.length - 1];
      pts.push([l[0] + Math.cos(a) * 18, l[1] + Math.sin(a) * 18]);
    }
    wrapDraw(s, r() * s, r() * s, 120, (x, y) => {
      for (const [o, col, w] of [
        [0, grey(46, 0.65), 3],
        [2, grey(190, 0.35), 1.6],
      ]) {
        g.strokeStyle = col;
        g.lineWidth = w;
        g.beginPath();
        pts.forEach((p, k) => (k ? g.lineTo(x + p[0] + o, y + p[1] + o) : g.moveTo(x + p[0] + o, y + p[1] + o)));
        g.stroke();
      }
    });
  }
  return tex(c);
}
// Leaf clusters and grass tufts as alpha cards
export function leafCard(kind) {
  const s = 256,
    c = cv(s),
    g = c.getContext('2d'),
    r = RNG(kind.length * 77 + kind.charCodeAt(0));
  g.clearRect(0, 0, s, s);
  const N = { broad: 170, needle: 260, willow: 120, petal: 150 }[kind];
  for (let i = 0; i < N; i++) {
    const t = i / N,
      a = r() * 6.283,
      d = Math.sqrt(r()) * 96 * (1 - t * 0.18),
      x = 128 + Math.cos(a) * d,
      y = 128 + Math.sin(a) * d * 0.92,
      v = 92 + 130 * t + r.range(-18, 18),
      L = kind === 'needle' ? 30 : kind === 'willow' ? 44 : r.range(16, 26),
      w = kind === 'needle' ? 3.4 : kind === 'willow' ? 7 : L * 0.52;
    const ang =
      kind === 'willow' ? 1.57 + r.range(-0.25, 0.25) : kind === 'needle' ? a + r.range(-0.5, 0.5) : r() * 6.283;
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.fillStyle = grey(v);
    g.beginPath();
    g.moveTo(-L / 2, 0);
    g.quadraticCurveTo(0, -w, L / 2, 0);
    g.quadraticCurveTo(0, w, -L / 2, 0);
    g.fill();
    if (kind !== 'needle') {
      g.strokeStyle = grey(v + 44, 0.7);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(-L / 2, 0);
      g.lineTo(L / 2, 0);
      g.stroke();
    }
    g.restore();
  }
  bleed(g, s, s);
  const t = tex(c, false);
  return t;
}
export function tuftCard(kind) {
  const W = 256,
    c = cv(W),
    g = c.getContext('2d'),
    r = RNG(kind.charCodeAt(0) * 9 + 5);
  const n = kind === 'reed' ? 16 : 34;
  for (let i = 0; i < n; i++) {
    const x = r.range(40, 216),
      H = r.range(90, 230) * (kind === 'reed' ? 1.05 : 1),
      b = (x - 128) * 0.5 + r.range(-34, 34),
      w = kind === 'reed' ? 9 : r.range(7, 14),
      v = 105 + (90 * i) / n + r.range(-12, 12);
    const q = g.createLinearGradient(0, 256, 0, 256 - H);
    q.addColorStop(0, grey(v * 0.5));
    q.addColorStop(1, grey(v * 1.25));
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(x - w / 2, 256);
    g.quadraticCurveTo(x + b * 0.3 - w / 3, 256 - H * 0.6, x + b, 256 - H);
    g.quadraticCurveTo(x + b * 0.3 + w / 2, 256 - H * 0.5, x + w / 2, 256);
    g.fill();
  }
  bleed(g, W, W);
  return tex(c, false);
}
export function flowerCard() {
  const W = 128,
    c = cv(W),
    g = c.getContext('2d');
  g.strokeStyle = 'rgb(70,105,50)';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(64, 128);
  g.quadraticCurveTo(58, 80, 64, 44);
  g.stroke();
  g.fillStyle = 'rgb(80,120,55)';
  g.beginPath();
  g.ellipse(48, 92, 18, 7, 0.6, 0, 7);
  g.fill();
  g.beginPath();
  g.ellipse(80, 84, 18, 7, -0.6, 0, 7);
  g.fill();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    g.fillStyle = i % 2 ? 'rgb(245,245,245)' : 'rgb(215,215,215)';
    g.beginPath();
    g.ellipse(64 + Math.cos(a) * 17, 42 + Math.sin(a) * 15, 15, 9, a, 0, 7);
    g.fill();
  }
  g.fillStyle = 'rgb(255,214,90)';
  g.beginPath();
  g.arc(64, 42, 9, 0, 7);
  g.fill();
  bleed(g, W, W);
  return tex(c, false);
}
function bleed(g, w, h) {
  // give transparent pixels a mid colour so edges do not halo
  const d = g.getImageData(0, 0, w, h),
    a = d.data;
  for (let i = 0; i < a.length; i += 4)
    if (a[i + 3] < 8) {
      a[i] = a[i + 1] = a[i + 2] = 96;
      a[i + 3] = 0;
    } else if (a[i + 3] < 255) a[i + 3] = a[i + 3] > 110 ? 255 : a[i + 3];
  g.putImageData(d, 0, 0);
}
export function softDot() {
  const c = cv(64),
    g = c.getContext('2d'),
    q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(255,255,255,1)');
  q.addColorStop(0.35, 'rgba(255,255,255,.55)');
  q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, 64, 64);
  return tex(c, false);
}
export function sparkTex() {
  const c = cv(64),
    g = c.getContext('2d');
  g.translate(32, 32);
  for (const [l, w, a] of [
    [30, 3, 1],
    [18, 7, 0.5],
  ]) {
    g.fillStyle = `rgba(255,255,255,${a})`;
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath();
      g.moveTo(0, -l);
      g.lineTo(w, 0);
      g.lineTo(-w, 0);
      g.fill();
    }
  }
  return tex(c, false);
}
export function smokeTex() {
  const c = cv(128),
    g = c.getContext('2d'),
    r = RNG(8);
  for (let i = 0; i < 34; i++) {
    const a = r() * 6.283,
      d = r() * 32,
      R = r.range(12, 28),
      x = 64 + Math.cos(a) * d,
      y = 64 + Math.sin(a) * d,
      q = g.createRadialGradient(x, y, 0, x, y, R);
    q.addColorStop(0, 'rgba(255,255,255,.2)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 128, 128);
  }
  return tex(c, false);
}
export function runeRing(n = 8) {
  const c = cv(256),
    g = c.getContext('2d'),
    r = RNG(n * 31);
  g.translate(128, 128);
  g.strokeStyle = '#fff';
  for (const [R, w] of [
    [120, 5],
    [92, 3],
    [54, 2],
  ]) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.stroke();
  }
  for (let i = 0; i < n * 2; i++) {
    g.save();
    g.rotate((i / n) * Math.PI);
    g.translate(0, -106);
    g.lineWidth = 3;
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      const x = r.range(-7, 7),
        y = r.range(-8, 8);
      k ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    g.restore();
  }
  g.lineWidth = 2;
  g.beginPath();
  for (let k = 0; k <= 5; k++) {
    const a = (k * 4 * Math.PI) / 5;
    g.lineTo(Math.cos(a) * 90, Math.sin(a) * 90);
  }
  g.stroke();
  return tex(c, false);
}
