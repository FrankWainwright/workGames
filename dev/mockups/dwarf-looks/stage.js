// Draws the dwarves. One canvas, one look after the other, each in its own rectangle. A look brings its own shaders
// (looks.js); what they share is here: the skeleton in the vertex shader, a shadow map, the ink lines and the glow.
(() => {
  const THREE = window.THREE;
  const { build, Rig, Hoses, MATS } = window.DwarfRig;

  const LIB = `
    ${MATS.map((m, i) => `#define ${m.toUpperCase()} ${i}.0`).join('\n')}
    #define IS(k) (abs(vKind - k) < 0.5)
    uniform float uTime; uniform vec3 uL, uEye; uniform mat4 uSM; uniform sampler2D uShadow, uAtlas; uniform vec2 uSize, uRoll; uniform vec4 uFeet; // uRoll: how far the ground has gone by under a walking dwarf
    float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float noise(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    float fbm(vec3 p) { return (noise(p) * 0.5 + noise(p * 2.03 + 7.1) * 0.25 + noise(p * 4.1 + 3.7) * 0.125 + noise(p * 8.3 + 1.3) * 0.0625) / 0.9375; }
    vec3 lin(vec3 c) { return c * c * (c * 0.305306 + 0.682171) + c * 0.012523; }
    vec3 srgb(vec3 c) { c = max(c, 0.0); return max(1.055 * pow(c + 1e-6, vec3(0.41667)) - 0.055, 0.0); }
    // 1 in the light, 0 in the shade; soft is in metres
    float shadow(vec3 p, vec3 n, float soft) {
      vec4 q = uSM * vec4(p + n * 0.007 + uL * 0.004, 1.0);
      vec3 c = q.xyz / q.w * 0.5 + 0.5;
      if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0) return 1.0;
      float turn = hash(vec3(gl_FragCoord.xy, 3.0)) * 6.283, s = 0.0;
      for (int i = 0; i < 12; i++) {
        float r = sqrt((float(i) + 0.5) / 12.0) * soft / 3.4, a = float(i) * 2.39996 + turn;
        s += step(c.z - 0.0012, textureLod(uShadow, c.xy + vec2(cos(a), sin(a)) * r, 0.0).x);
      }
      return s / 12.0;
    }
    // how much the feet darken the floor
    float under(vec2 p) {
      vec2 a = (p - uFeet.xy) / vec2(0.2, 0.25), b = (p - uFeet.zw) / vec2(0.2, 0.25);
      return (1.0 - 0.75 * exp(-dot(a, a))) * (1.0 - 0.75 * exp(-dot(b, b))) * (1.0 - 0.35 * exp(-dot(p, p) * 5.0));
    }
    float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.14159 * d * d); }
    vec3 fres(vec3 f0, float c, float r) { float k = clamp(1.0 - c, 0.0, 1.0); return f0 + (max(vec3(1.0 - r), f0) - f0) * k * k * k * k * k; }
    vec3 shine(vec3 n, vec3 v, vec3 l, vec3 f0, float r) {
      vec3 h = normalize(l + v); float nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.02), a = max(r * r, 0.003), k = a * 0.5;
      return fres(f0, max(dot(h, v), 0.0), 0.0) * ggx(max(dot(n, h), 0.0), a) * nl / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) * 4.0);
    }`;

  const VARY = `varying vec3 vPos, vObj, vNor, vOn, vEdge, vBary; varying vec4 vCol; varying vec2 vUv; varying float vAo, vBend, vKind, vId, vPart, vFine, vFlat;`;

  const VERT = `
    attribute vec4 aCol, aInfo, aKind, aBones, aWeights, aEdge; attribute vec2 aUv;
    uniform mat4 uBones[20];
    ${VARY}
    void main() {
      mat4 B = uBones[int(aBones.x + 0.5)] * aWeights.x + uBones[int(aBones.y + 0.5)] * aWeights.y + uBones[int(aBones.z + 0.5)] * aWeights.z + uBones[int(aBones.w + 0.5)] * aWeights.w;
      vec4 p = modelMatrix * (B * vec4(position, 1.0));
      vPos = p.xyz; vObj = position; vOn = normal; vNor = mat3(modelMatrix) * (mat3(B) * normal);
      vCol = aCol; vUv = aUv; vAo = aInfo.x; vBend = aInfo.z * 2.0 - 1.0; vKind = aKind.x; vId = aKind.y; vPart = aKind.z; vFine = aKind.w;
      vFlat = step(0.01, aInfo.w); vEdge = aEdge.xyz * 0.001;
      vBary = vec3(1.0 - step(0.25, aInfo.w), step(0.25, aInfo.w) * (1.0 - step(0.6, aInfo.w)), step(0.6, aInfo.w));
      gl_Position = projectionMatrix * viewMatrix * p;
    }`;

  const FACE = `${VARY}
    // a height in metres, turned into a leaning normal
    vec3 bump(vec3 n, float h) {
      vec3 dx = dFdx(vPos), dy = dFdy(vPos), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1);
      return normalize(abs(d) * n - sign(d) * (dFdx(h) * r1 + dFdy(h) * r2) + n * 1e-12);
    }
    // metres to the nearest real edge of a flat-cut plate; far away for everything else
    float rim() {
      if (vFlat < 0.5) return 1.0;
      vec3 d = mix(vec3(1.0), vBary * vEdge, step(0.0005, vEdge));
      return min(d.x, min(d.y, d.z));
    }`;

  const QUAD = `varying vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.999, 1.0); }`;

  const GREY = `
    vec3 back(vec3 ro, vec3 rd, vec2 uv) {
      vec3 c = mix(vec3(0.27, 0.285, 0.31), vec3(0.42, 0.44, 0.465), smoothstep(1.1, 0.0, length((uv - vec2(0.5, 0.45)) * vec2(1.0, 0.8))));
      if (rd.y < -0.001) {
        vec3 p = ro - rd * (ro.y / rd.y);
        float near = smoothstep(1.7, 0.4, length(p.xz)), s = shadow(p, vec3(0, 1, 0), 0.03);
        c *= mix(1.0, (0.62 + 0.38 * s) * under(p.xz), near);
      }
      return c;
    }
    vec4 surface(vec3 n, vec3 v) {
      if (IS(DECAL) || IS(DECAL2) || IS(KNOT)) discard;
      float l = max(dot(n, uL), 0.0) * shadow(vPos, n, 0.02), sky = 0.5 + 0.5 * n.y, r = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 3.0);
      vec3 c = vec3(0.74, 0.73, 0.71) * (l * 0.78 + (0.2 + 0.22 * sky) * vAo * vAo) + r * 0.1 * vAo;
      return vec4(srgb(c), 1.0);
    }`;

  class Stage {
    constructor(canvas) {
      const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }));
      if (!r.capabilities.isWebGL2) throw new Error('WebGL 2');
      r.autoClear = false; r.setPixelRatio(1);
      r.getContext().getExtension('EXT_color_buffer_float'); r.getContext().getExtension('EXT_color_buffer_half_float');
      this.cam = new THREE.PerspectiveCamera(22, 1, 0.5, 30);
      this.sun = new THREE.OrthographicCamera(-1.7, 1.7, 1.7, -1.7, 0.1, 9);
      this.shade = this.depthTarget(1536, 1536);
      this.targets = new Map();
      this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)));
      this.quad.frustumCulled = false;
      this.flat = new THREE.Scene(); this.flat.add(this.quad);
      this.blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); this.blank.needsUpdate = true;
      this.figures = new Map();
      this.blur = this.pass(`uniform sampler2D uFrom; uniform vec2 uStep; uniform float uCut; varying vec2 vAt;
        void main() {
          vec3 c = vec3(0.0); float w = 0.0;
          for (int i = -4; i <= 4; i++) { float g = exp(-float(i * i) / 7.0); vec3 s = min(textureLod(uFrom, vAt + uStep * float(i), 0.0).rgb, 12.0); c += max(s - uCut, 0.0) * g; w += g; }
          gl_FragColor = vec4(c / w, 1.0);
        }`, { uFrom: { value: null }, uStep: { value: new THREE.Vector2() }, uCut: { value: 0 } });
      this.copy = this.pass(`uniform sampler2D uFrom; varying vec2 vAt; void main() { gl_FragColor = vec4(textureLod(uFrom, vAt, 0.0).rgb, 1.0); }`, { uFrom: { value: null } });
    }

    depthTarget(w, h) {
      const t = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
      return t;
    }

    pass(fragmentShader, uniforms) { return new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, depthTest: false, depthWrite: false }); }

    /** The pictures a look is put together from, one set for each size of panel. */
    set(w, h) {
      const key = w + 'x' + h;
      let t = this.targets.get(key);
      if (!t) {
        const old = [...this.targets.keys()];
        if (old.length > 3) { const o = this.targets.get(old[0]); Object.values(o).forEach((x) => { x.depthTexture?.dispose(); x.dispose(); }); this.targets.delete(old[0]); }
        const make = (a, b, samples) => new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { type: THREE.HalfFloatType, samples, depthBuffer: samples > 0 });
        t = { main: make(w, h, 4), id: this.depthTarget(w, h), g1: make(w >> 2, h >> 2, 0), g2: make(w >> 2, h >> 2, 0) };
        this.targets.set(key, t);
      }
      return t;
    }

    async add(look, model) {
      const geo = await build(model), rig = new Rig(model);
      const uni = {
        uBones: { value: rig.mats }, uTime: { value: 0 }, uL: { value: new THREE.Vector3(...look.light).normalize() }, uEye: { value: new THREE.Vector3() }, uSM: { value: new THREE.Matrix4() },
        uShadow: { value: this.shade.depthTexture }, uAtlas: { value: look.atlas ? texture(look.atlas) : this.blank }, uSize: { value: new THREE.Vector2() }, uFeet: { value: new THREE.Vector4() }, uRoll: { value: new THREE.Vector2() },
        uCard: { value: look.card ? texture(look.card) : this.blank }, uInv: { value: new THREE.Matrix4() },
      };
      const paint = (glsl, extra = {}) => new THREE.ShaderMaterial({
        vertexShader: VERT, uniforms: uni, side: THREE.DoubleSide,
        fragmentShader: `${LIB}\n${FACE}\nuniform sampler2D uCard;\n${glsl}\nvoid main() { vec3 n = normalize(vNor), v = normalize(uEye - vPos); if (!gl_FrontFacing) n = -n; gl_FragColor = surface(n, v); }`, ...extra,
      });
      const behind = (glsl) => this.pass(`${LIB}\n#define vKind 99.0\nuniform mat4 uInv; uniform sampler2D uCard; varying vec2 vAt;\n${glsl.replace(/\/\*figure\*\/[\s\S]*$/, '').replace(/vec4 surface[\s\S]*$/, '')}
        void main() { vec4 a = uInv * vec4(vAt * 2.0 - 1.0, 1.0, 1.0); gl_FragColor = vec4(back(uEye, normalize(a.xyz / a.w - uEye), vAt), 1.0); }`, uni);
      const f = {
        look, model, rig, uni, scene: new THREE.Scene(), clear: new THREE.Scene(), extra: new THREE.Scene(), turn: new THREE.Group(), turn2: new THREE.Group(), turn3: new THREE.Group(),
        solid: paint(look.glsl), glass: paint(look.glsl, { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, side: THREE.FrontSide }),
        back: behind(look.glsl), grey: paint(GREY), greyBack: behind(GREY),
        wire: new THREE.ShaderMaterial({ vertexShader: VERT, uniforms: uni, wireframe: true, transparent: true, depthFunc: THREE.LessEqualDepth, fragmentShader: `${VARY} void main() { gl_FragColor = vec4(vec3(0.06, 0.08, 0.12), 0.5); }`, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
        depth: new THREE.ShaderMaterial({ vertexShader: VERT, uniforms: uni, side: THREE.DoubleSide, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }),
      };
      const uv2 = (u) => ({ ...u, uMain: { value: null }, uId: { value: null }, uDepth: { value: null }, uGlow: { value: null }, uUnit: { value: 1 } });
      if (look.ink) f.id = new THREE.ShaderMaterial({ vertexShader: VERT, uniforms: uni, side: THREE.DoubleSide, fragmentShader: `${LIB}\n${VARY}
        void main() {
          if (IS(DECAL) || IS(DECAL2) || IS(KEY) || IS(KNOT) || IS(GLASS)) discard;
          vec3 n = normalize(mat3(viewMatrix) * vNor); if (!gl_FrontFacing) n = -n;
          gl_FragColor = vec4(vId / 255.0, n.xy * 0.5 + 0.5, vFine > 0.5 ? 0.5 : 1.0);
        }` });
      f.finish = this.pass(`${LIB}\n#define vKind 99.0\nuniform sampler2D uMain, uId, uDepth, uGlow; uniform float uUnit; varying vec2 vAt;\n${look.ink ? INK : ''}\n${look.finish}\nvoid main() { gl_FragColor = vec4(finish(), 1.0); }`, uv2(uni));
      const mesh = (g) => { const m = new THREE.Mesh(g); m.frustumCulled = false; return m; };
      f.turn.add(mesh(geo.solid)); if (geo.glass) f.turn2.add(mesh(geo.glass));
      if (model.hoses) { f.hoses = new Hoses(rig, model.hoses, look.bows); f.turn.add(mesh(f.hoses.geometry)); }
      f.scene.add(f.turn); f.clear.add(f.turn2); f.extra.add(f.turn3);
      f.clear.overrideMaterial = f.glass;
      if (look.motes) f.turn3.add(...look.motes.map((m) => motes(m, model, uni)));
      this.figures.set(look.id, f);
      return f;
    }

    fill(material, target, x, y, w, h) {
      const r = this.renderer;
      this.quad.material = material;
      r.setRenderTarget(target);
      if (!target) { r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(true); }
      r.render(this.flat, this.cam);
      if (!target) r.setScissorTest(false);
    }

    /** One look in one rectangle of the canvas (in its pixels, from the bottom left). */
    draw(f, { x, y, w, h, time, turn = 0, pitch = 0.06, view = 'look', near = 1, dpr = 1, aim = null, wide = 1.82 }) {
      const r = this.renderer, { look, uni, cam = this.cam } = f, T = this.set(w, h);
      const tall = look.frame?.tall || 1.86, k = Math.tan((cam.fov / 2) * (Math.PI / 180));
      cam.aspect = w / h;
      const dist = Math.max(tall / (2 * k), Math.max(wide, look.frame?.wide || 0) / (2 * k * cam.aspect)) / near + 0.35, look_ = aim || new THREE.Vector3(0, look.frame?.y || 0.76, 0);
      cam.position.set(0, look_.y + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
      cam.lookAt(look_); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      for (const g of [f.turn, f.turn2, f.turn3]) { g.rotation.y = turn; g.updateMatrixWorld(true); }
      const L = uni.uL.value;
      this.sun.position.copy(L).multiplyScalar(4.5).add(new THREE.Vector3(0, 0.7, 0)); this.sun.lookAt(0, 0.7, 0); this.sun.updateMatrixWorld();
      uni.uSM.value.multiplyMatrices(this.sun.projectionMatrix, this.sun.matrixWorldInverse);
      uni.uEye.value.copy(cam.position); uni.uTime.value = time; uni.uSize.value.set(w, h);
      uni.uInv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
      const foot = (n) => new THREE.Vector3(0, -0.1, 0.06).add(f.rig.p[n]).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn), a = foot('footL'), b = foot('footR');
      uni.uFeet.value.set(a.x, a.z, b.x, b.z);
      r.setClearColor(0x000000, 0);
      f.scene.overrideMaterial = f.depth;
      r.setRenderTarget(this.shade); r.clear(); r.render(f.scene, this.sun);
      const plain = view !== 'look';
      if (look.ink && !plain) { f.scene.overrideMaterial = f.id; r.setRenderTarget(T.id); r.clear(); r.render(f.scene, cam); }
      this.quad.material = plain ? f.greyBack : f.back;
      r.setRenderTarget(T.main); r.clear(); r.render(this.flat, cam);
      f.scene.overrideMaterial = plain ? f.grey : f.solid; r.render(f.scene, cam);
      if (view === 'mesh') { f.scene.overrideMaterial = f.wire; r.render(f.scene, cam); }
      if (!plain) { r.render(f.clear, cam); r.render(f.extra, cam); }
      if (plain) { this.copy.uniforms.uFrom.value = T.main.texture; this.fill(this.copy, null, x, y, w, h); return; }
      const u = f.finish.uniforms;
      if (look.glow) {
        const b_ = this.blur.uniforms, go = (from, to, sx, sy, cut) => { b_.uFrom.value = from.texture; b_.uStep.value.set(sx, sy); b_.uCut.value = cut; this.fill(this.blur, to); };
        go(T.main, T.g1, 3 / w, 0, look.glow); go(T.g1, T.g2, 0, 4 / h, 0); go(T.g2, T.g1, 10 / w, 0, 0); go(T.g1, T.g2, 0, 10 / h, 0);
        u.uGlow.value = T.g2.texture;
      }
      u.uMain.value = T.main.texture; u.uId.value = T.id.texture; u.uDepth.value = T.id.depthTexture;
      u.uUnit.value = Math.max(0.34 * dpr, (h / dist) * 0.0047); // how wide a pen is here, in pixels
      this.fill(f.finish, null, x, y, w, h);
    }
  }

  // the brush: a line wherever two pieces meet, thick between big ones, thin round small ones and in folds
  const INK = `
    float far(vec2 p) { float z = textureLod(uDepth, p, 0.0).x * 2.0 - 1.0; return 2.0 * 0.5 * 30.0 / (30.5 - z * 29.5); }
    float ink(vec2 p, float wide, float fold) {
      vec2 px = 1.0 / uSize; vec4 c = textureLod(uId, p, 0.0); float d = far(p), fat = 0.0, thin = 0.0, crease = 0.0;
      for (int i = 0; i < 18; i++) {
        float r = sqrt((float(i) + 0.5) / 18.0), a = float(i) * 2.39996; vec2 o = vec2(cos(a), sin(a)) * r, q = p + o * px * wide;
        vec4 s = textureLod(uId, q, 0.0); float gap = abs(far(q) - d);
        float differ = max(step(0.002, abs(s.r - c.r)), max(step(0.05, gap), step(0.4, abs(sign(s.a) - sign(c.a)))));
        fat += differ * step(0.75, s.a < 0.1 ? 1.0 : s.a) * step(0.75, c.a < 0.1 ? 1.0 : c.a);
        q = p + o * px * wide * 0.42; s = textureLod(uId, q, 0.0);
        thin += max(step(0.002, abs(s.r - c.r)), max(step(0.03, abs(far(q) - d)), step(0.4, abs(sign(s.a) - sign(c.a)))));
        crease += step(0.1, c.a) * smoothstep(0.09, 0.3, length(s.gb - c.gb)) * step(abs(s.r - c.r), 0.002);
      }
      return clamp(max(smoothstep(0.08, 0.24, fat / 18.0), max(smoothstep(0.08, 0.26, thin / 18.0), smoothstep(0.12, 0.34, crease / 18.0) * fold)), 0.0, 1.0);
    }`;

  function texture(paint) {
    const c = document.createElement('canvas');
    const [w, h] = paint.size || [1024, 1024];
    c.width = w; c.height = h;
    const t = new THREE.CanvasTexture(c);
    const go = () => { const g = c.getContext('2d'); g.clearRect(0, 0, w, h); paint(g, w, h); t.needsUpdate = true; };
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
    go();
    document.fonts?.ready.then(go);
    return t;
  }

  // sparks, smoke and dust: every speck's path is worked out in the shader from its own dice
  function motes({ n, size, from, glsl, add }, model, uni) {
    const g = new THREE.BufferGeometry(), seed = new Float32Array(n * 4), pos = new Float32Array(n * 3);
    let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const starts = (from && model[from]) || [[0, 0, 0]];
    for (let i = 0; i < n; i++) { seed.set([rnd(), rnd(), rnd(), rnd()], i * 4); pos.set(starts[i % starts.length], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: uni, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec2 uSize; uniform mat4 uBones[20]; varying vec4 vTint; varying float vSpin;
        ${glsl.path}
        void main() { float size = 1.0; vec3 p = path(position, aSeed, size); vSpin = aSeed.w * 6.28; vec4 q = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = max(1.0, ${size.toFixed(4)} * size * projectionMatrix[1][1] * uSize.y * 0.5 / -q.z); }`,
      fragmentShader: `varying vec4 vTint; varying float vSpin; void main() { ${glsl.dot} }`,
    }));
    m.frustumCulled = false;
    return m;
  }

  Stage.shared = { LIB, VARY, VERT, FACE, QUAD, GREY }; // the kit (dwarf-kit/world.js) draws with these too
  window.DwarfStage = Stage;
})();
