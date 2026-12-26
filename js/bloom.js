// Glow: bright, coloured parts of the finished picture bleed light around them.
import * as THREE from 'three';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Bloom {
  constructor(R) {
    this.R = R;
    this.sc = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.q.frustumCulled = false;
    this.sc.add(this.q);
    this.s = new THREE.Vector2();
    this.zero = new THREE.Vector2();
    const o = { depthTest: false, depthWrite: false, toneMapped: false };
    this.pick = new THREE.ShaderMaterial({
      ...o,
      uniforms: { t: { value: null }, p: { value: new THREE.Vector2() } },
      vertexShader: VS,
      fragmentShader:
        'varying vec2 v;uniform sampler2D t;uniform vec2 p;vec3 f(vec2 o){vec3 c=texture2D(t,v+o*p).rgb;float m=max(c.r,max(c.g,c.b)),n=min(c.r,min(c.g,c.b)),s=(m-n)/max(m,.001);return c*smoothstep(.8,1.,m)*mix(.1,1.,smoothstep(.12,.55,s));}void main(){gl_FragColor=vec4((f(vec2(-1.,-1.))+f(vec2(1.,-1.))+f(vec2(-1.,1.))+f(vec2(1.,1.)))*.25,1.);}',
    });
    this.blur = new THREE.ShaderMaterial({
      ...o,
      uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
      vertexShader: VS,
      fragmentShader:
        'varying vec2 v;uniform sampler2D t;uniform vec2 d;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316;c+=(texture2D(t,v+d*3.231).rgb+texture2D(t,v-d*3.231).rgb)*.0703;gl_FragColor=vec4(c,1.);}',
    });
    this.mix = new THREE.ShaderMaterial({
      ...o,
      transparent: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneMinusDstColorFactor,
      blendDst: THREE.OneFactor,
      uniforms: { a: { value: null }, b: { value: null }, k: { value: 1 } },
      vertexShader: VS,
      fragmentShader:
        'varying vec2 v;uniform sampler2D a,b;uniform float k;void main(){gl_FragColor=vec4(min(vec3(1.),(texture2D(a,v).rgb*.6+texture2D(b,v).rgb*.8)*k),1.);}',
    });
  }
  size(w, h) {
    this.w = w;
    this.h = h;
    this.free();
    const T = d =>
      new THREE.WebGLRenderTarget(Math.max(2, (w / d) | 0), Math.max(2, (h / d) | 0), { depthBuffer: false });
    this.f = new THREE.FramebufferTexture(w, h);
    this.f.minFilter = this.f.magFilter = THREE.LinearFilter;
    this.a = [T(4), T(4)];
    this.b = [T(16), T(16)];
  }
  free() {
    this.f?.dispose();
    for (const t of [...(this.a || []), ...(this.b || [])]) t.dispose();
  }
  pass(m, to) {
    this.q.material = m;
    this.R.setRenderTarget(to);
    this.R.render(this.sc, this.cam);
  }
  draw(k = 1) {
    const R = this.R,
      s = R.getDrawingBufferSize(this.s);
    if (s.x !== this.w || s.y !== this.h) this.size(s.x, s.y);
    R.copyFramebufferToTexture(this.zero, this.f);
    const sh = R.shadowMap.autoUpdate;
    R.shadowMap.autoUpdate = false;
    this.pick.uniforms.t.value = this.f;
    this.pick.uniforms.p.value.set(1 / this.w, 1 / this.h);
    this.pass(this.pick, this.a[0]);
    const bl = (src, l) => {
      const U = this.blur.uniforms,
        w = l[0].width,
        h = l[0].height;
      U.t.value = src;
      U.d.value.set(1 / w, 0);
      this.pass(this.blur, l[1]);
      U.t.value = l[1].texture;
      U.d.value.set(0, 1 / h);
      this.pass(this.blur, l[0]);
    };
    bl(this.a[0].texture, this.a);
    bl(this.a[0].texture, this.b);
    bl(this.b[0].texture, this.b);
    const ac = R.autoClear;
    R.autoClear = false;
    this.mix.uniforms.a.value = this.a[0].texture;
    this.mix.uniforms.b.value = this.b[0].texture;
    this.mix.uniforms.k.value = k;
    this.pass(this.mix, null);
    R.autoClear = ac;
    R.shadowMap.autoUpdate = sh;
  }
}
