// Студия: рендерер, отражения, задник, свет и сведение кадра (тени в углах, свечение, глубина резкости).
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

export function createRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false })
  r.shadowMap.enabled = true
  r.shadowMap.type = THREE.PCFShadowMap
  r.toneMapping = THREE.NoToneMapping
  return r
}

// Своя фотостудия для отражений: купол и несколько софтбоксов.
export function studioEnv(renderer) {
  const s = new THREE.Scene()
  s.add(new THREE.Mesh(
    new THREE.SphereGeometry(40, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `varying vec3 vP; void main(){
        float h = normalize(vP).y;
        vec3 c = mix(vec3(.62,.54,.52), vec3(.74,.72,.74), smoothstep(-.35,.05,h));
        c = mix(c, vec3(1.02,1.03,1.08), smoothstep(.05,.9,h));
        c *= 1. - .22 * smoothstep(.0,.06,.06 - abs(h + .06));
        gl_FragColor = vec4(c,1.);
      }`,
    }),
  ))
  const box = (w, h, pos, k, color = '#ffffff') => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }),
    )
    m.position.set(...pos)
    m.lookAt(0, 0, 0)
    s.add(m)
  }
  box(14, 9, [-13, 15, 11], 5.2, '#fff6ee')
  box(3, 17, [19, 5, 6], 2.6, '#eef2ff')
  box(18, 2.2, [2, 8, -20], 3.0)
  box(6, 6, [8, 18, -4], 2.2)
  box(2, 10, [-20, 3, -6], 1.6, '#ffe7dc')
  const pm = new THREE.PMREMGenerator(renderer)
  const tex = pm.fromScene(s, 0.015).texture
  pm.dispose()
  return tex
}

export function createBackdrop() {
  const uniforms = {
    uTop: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() },
    uSpot: { value: new THREE.Vector2(0.66, 0.56) }, uAspect: { value: 1.6 },
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }`,
    fragmentShader: `uniform vec3 uTop, uBot, uGlow; uniform vec2 uSpot; uniform float uAspect; varying vec2 vUv;
      void main(){
        vec3 c = mix(uBot, uTop, smoothstep(0., 1., vUv.y));
        vec2 d = (vUv - uSpot) * vec2(uAspect, 1.);
        c = mix(c, uGlow, (1. - smoothstep(0., .95, length(d))) * .7);
        gl_FragColor = vec4(c + .04, 1.);
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = -100
  return { mesh, uniforms }
}

export function createLights(scene) {
  const key = new THREE.DirectionalLight('#fff1e0', 2.35)
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  const c = key.shadow.camera
  c.left = -15; c.right = 15; c.top = 15; c.bottom = -15; c.near = 1; c.far = 60
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.025
  key.shadow.radius = 5
  const hemi = new THREE.HemisphereLight('#ffffff', '#d7a999', 0.38)
  const rim = new THREE.DirectionalLight('#cdd6ff', 0.9)
  scene.add(key, key.target, hemi, rim, rim.target)
  return {
    key, hemi,
    focus(p, dir) {
      key.target.position.copy(p)
      key.position.copy(p).add(dir)
      rim.target.position.copy(p)
      rim.position.set(p.x + 12, p.y + 6, p.z - 12)
    },
  }
}

// ── сведение кадра ─────────────────────────────────────────────────────────────
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`
const pass = (fragmentShader, uniforms, extra = {}) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })

const LIN = `uniform float uNear, uFar; float linZ(float d){ float z = d*2.-1.; return 2.*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }`

const AO = `
uniform highp sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uRes; uniform float uRadius; varying vec2 vUv;
vec3 viewPos(vec2 uv){ uv = (floor(uv * uRes) + .5) / uRes; float d = texture2D(tDepth, uv).x; vec4 p = uProjInv * vec4(uv*2.-1., d*2.-1., 1.); return p.xyz/p.w; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  vec2 tx = 1./uRes, c = (floor(vUv * uRes - .25) + .5) * tx;
  if (texture2D(tDepth, c).x >= .99999) { gl_FragColor = vec4(1.); return; }
  vec3 P = viewPos(c);
  vec3 r = viewPos(c + vec2(tx.x,0.)) - P, l = P - viewPos(c - vec2(tx.x,0.));
  vec3 u = viewPos(c + vec2(0.,tx.y)) - P, b = P - viewPos(c - vec2(0.,tx.y));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float rpx = clamp(uRadius * uProj[1][1] * .5 * uRes.y / -P.z, 3., 110.);
  float rot = ign(gl_FragCoord.xy) * 6.2831853, occ = 0.;
  const int S = 22;
  for (int i = 0; i < S; i++) {
    float fi = float(i) + .5, a = fi * 2.3999632 + rot;
    vec3 v = viewPos(c + vec2(cos(a), sin(a)) * sqrt(fi/float(S)) * rpx * tx) - P;
    float vv = dot(v, v);
    occ += max(0., dot(v, N) + P.z * .0016) / (vv + .06) * max(0., 1. - vv / (uRadius*uRadius*2.));
  }
  gl_FragColor = vec4(vec3(clamp(1. - occ * uRadius * 1.9 / float(S), 0., 1.)), 1.);
}`

const AOBLUR = `
uniform sampler2D tSrc; uniform highp sampler2D tDepth; uniform vec2 uTexel; varying vec2 vUv; ${LIN}
void main(){
  vec2 off = -.25 * uTexel;
  float zc = linZ(texture2D(tDepth, vUv + off).x), sum = 0., w = 0.;
  for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
    vec2 uv = vUv + vec2(float(x), float(y)) * uTexel;
    float k = exp(-abs(linZ(texture2D(tDepth, uv + off).x) - zc) * 3.);
    sum += texture2D(tSrc, uv).r * k; w += k;
  }
  gl_FragColor = vec4(vec3(sum / max(w, 1e-4)), 1.);
}`

const COC = `
uniform float uFocus, uRange, uFall;
float coc(float z){ return clamp((abs(z - uFocus) - uRange) / uFall, 0., 1.); }`

const DOF = `
uniform sampler2D tSrc; uniform highp sampler2D tDepth; uniform vec2 uTexel; uniform float uMax; varying vec2 vUv; ${LIN} ${COC}
void main(){
  vec2 off = -.25 * uTexel;
  float c0 = coc(linZ(texture2D(tDepth, vUv + off).x));
  float R = c0 * uMax;
  vec3 sum = texture2D(tSrc, vUv).rgb; float w = 1.;
  if (R > .5) for (int i = 1; i < 36; i++) {
    float fi = float(i), a = fi * 2.3999632, rr = sqrt(fi/36.) * R;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * rr * uTexel;
    float cs = coc(linZ(texture2D(tDepth, uv + off).x)) * uMax;
    float k = clamp(cs - rr + 1.5, 0., 1.);
    sum += min(texture2D(tSrc, uv).rgb, vec3(4.)) * k; w += k;
  }
  gl_FragColor = vec4(sum / w, c0);
}`

const BRIGHT = `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main(){
  vec3 c = .25 * (texture2D(tSrc, vUv + uTexel*vec2(-1,-1)).rgb + texture2D(tSrc, vUv + uTexel*vec2(1,-1)).rgb
                + texture2D(tSrc, vUv + uTexel*vec2(-1,1)).rgb + texture2D(tSrc, vUv + uTexel*vec2(1,1)).rgb);
  float br = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(min(c * max(br - 1.25, 0.) / max(br, 1e-4), vec3(12.)), 1.);
}`

const DOWN = `
uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
vec3 s(float x, float y){ return texture2D(tSrc, vUv + uTexel*vec2(x,y)).rgb; }
void main(){
  vec3 c = s(0.,0.)*.25 + (s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125 + (s(-2.,0.)+s(2.,0.)+s(0.,-2.)+s(0.,2.))*.0625;
  gl_FragColor = vec4(c, 1.);
}`

const UP = `
uniform sampler2D tSrc, tBase; uniform vec2 uTexel; varying vec2 vUv;
vec3 s(float x, float y){ return texture2D(tSrc, vUv + uTexel*vec2(x,y)).rgb; }
void main(){
  vec3 c = s(0.,0.)*4. + (s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2. + s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.);
  gl_FragColor = vec4(texture2D(tBase, vUv).rgb + c/16., 1.);
}`

const FINAL = `
uniform sampler2D tScene, tAO, tDof, tBloom; uniform highp sampler2D tDepth; uniform float uDofOn, uTime, uFlash; uniform vec3 uAOTint; varying vec2 vUv;
vec3 neutral(vec3 c){
  float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25*x*x : .04; c -= off;
  float peak = max(c.r, max(c.g, c.b)); if (peak < .76) return c;
  float d = .24, np = 1. - d*d/(peak + d - .76); c *= np/peak;
  float g = 1. - 1./(.15*(peak - np) + 1.); return mix(c, vec3(np), g);
}
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1./2.4)) - .055, step(.0031308, c)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  vec4 blur = texture2D(tDof, vUv);
  float isBg = step(.99999, texture2D(tDepth, vUv).x);
  c = mix(c, blur.rgb, smoothstep(.02, .45, blur.a) * uDofOn * (1. - isBg));
  float ao = texture2D(tAO, vUv).r;
  c *= mix(uAOTint, vec3(1.), pow(ao, 1.15));
  c += texture2D(tBloom, vUv).rgb * .22;
  c = neutral(c);
  vec2 q = (vUv - .5) * vec2(1.15, 1.);
  c *= 1. - .13 * smoothstep(.42, .95, length(q));
  c += vec3(1., .86, .55) * uFlash * (1. - smoothstep(0., .8, length(q))) * .12;
  c = srgb(clamp(c, 0., 1.));
  c += (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 220.;
  gl_FragColor = vec4(c, 1.);
}`

const rt = (extra = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...extra })

export class Pipeline {
  constructor(renderer) {
    this.r = renderer
    this.scene = rt({ samples: 4, depthBuffer: true })
    this.scene.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType)
    this.aoRaw = rt(); this.ao = rt(); this.dofRT = rt()
    this.down = Array.from({ length: 5 }, () => rt())
    this.up = Array.from({ length: 4 }, () => rt())
    const depth = this.scene.depthTexture
    const u = (v) => ({ value: v })
    this.mAO = pass(AO, { tDepth: u(depth), uProj: u(new THREE.Matrix4()), uProjInv: u(new THREE.Matrix4()), uRes: u(new THREE.Vector2()), uRadius: u(0.7) })
    this.mAOB = pass(AOBLUR, { tSrc: u(this.aoRaw.texture), tDepth: u(depth), uTexel: u(new THREE.Vector2()), uNear: u(1), uFar: u(200) })
    this.mDof = pass(DOF, { tSrc: u(this.scene.texture), tDepth: u(depth), uTexel: u(new THREE.Vector2()), uMax: u(7), uNear: u(1), uFar: u(200), uFocus: u(30), uRange: u(5), uFall: u(14) })
    this.mBright = pass(BRIGHT, { tSrc: u(this.scene.texture), uTexel: u(new THREE.Vector2()) })
    this.mDown = pass(DOWN, { tSrc: u(null), uTexel: u(new THREE.Vector2()) })
    this.mUp = pass(UP, { tSrc: u(null), tBase: u(null), uTexel: u(new THREE.Vector2()) })
    this.mFinal = pass(FINAL, {
      tScene: u(this.scene.texture), tAO: u(this.ao.texture), tDof: u(this.dofRT.texture), tBloom: u(this.up[0].texture), tDepth: u(depth),
      uDofOn: u(1), uTime: u(0), uFlash: u(0), uAOTint: u(new THREE.Color(0.28, 0.17, 0.2)),
    })
    this.quad = new FullScreenQuad(null)
  }

  setSize(w, h) {
    this.scene.setSize(w, h)
    const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1)
    this.aoRaw.setSize(hw, hh); this.ao.setSize(hw, hh); this.dofRT.setSize(hw, hh)
    this.mAO.uniforms.uRes.value.set(w, h)
    this.mAOB.uniforms.uTexel.value.set(1 / hw, 1 / hh)
    this.mDof.uniforms.uTexel.value.set(1 / hw, 1 / hh)
    this.mDof.uniforms.uMax.value = hh * 0.011
    this.mBright.uniforms.uTexel.value.set(1 / w, 1 / h)
    let x = hw, y = hh
    this.down.forEach((t, i) => { t.setSize(x, y); if (i < 4) this.up[i].setSize(x, y); x = Math.max(2, x >> 1); y = Math.max(2, y >> 1) })
  }

  draw(material, target) {
    this.quad.material = material
    this.r.setRenderTarget(target)
    this.quad.render(this.r)
  }

  render(scene, camera, { focus, range, fall, time, flash }) {
    const r = this.r
    r.setRenderTarget(this.scene)
    r.render(scene, camera)
    this.mAO.uniforms.uProj.value.copy(camera.projectionMatrix)
    this.mAO.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse)
    for (const m of [this.mAOB, this.mDof]) { m.uniforms.uNear.value = camera.near; m.uniforms.uFar.value = camera.far }
    this.draw(this.mAO, this.aoRaw)
    this.draw(this.mAOB, this.ao)
    const d = this.mDof.uniforms
    d.uFocus.value = focus; d.uRange.value = range; d.uFall.value = fall
    this.draw(this.mDof, this.dofRT)
    this.draw(this.mBright, this.down[0])
    for (let i = 1; i < 5; i++) {
      this.mDown.uniforms.tSrc.value = this.down[i - 1].texture
      this.mDown.uniforms.uTexel.value.set(1 / this.down[i - 1].width, 1 / this.down[i - 1].height)
      this.draw(this.mDown, this.down[i])
    }
    for (let i = 3; i >= 0; i--) {
      const src = i === 3 ? this.down[4] : this.up[i + 1]
      this.mUp.uniforms.tSrc.value = src.texture
      this.mUp.uniforms.tBase.value = this.down[i].texture
      this.mUp.uniforms.uTexel.value.set(1 / src.width, 1 / src.height)
      this.draw(this.mUp, this.up[i])
    }
    this.mFinal.uniforms.uTime.value = time
    this.mFinal.uniforms.uFlash.value = flash
    this.draw(this.mFinal, null)
  }
}
