import * as THREE from "three";
import { CSS3DRenderer, CSS3DObject } from "three/addons/renderers/CSS3DRenderer.js";

const data = await fetch("data.json").then((r) => r.json());
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

fillPage(data);

const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.setClearColor(0x07080a, 1);

const cssRenderer = new CSS3DRenderer({ element: document.getElementById("css3d") });

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x07080a, 0.028);
const cssScene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);

const core = buildCore();
scene.add(core.group);
const field = buildField();
scene.add(field);
const floor = buildFloor();
scene.add(floor.mesh);
const screens = buildScreens();
screens.forEach((s) => { scene.add(s.frame); cssScene.add(s.css); });

const showdown = document.getElementById("showdown");
const cssLayer = document.getElementById("css3d");
const pointer = new THREE.Vector2();
const look = new THREE.Vector3();
const camPos = new THREE.Vector3(0, 0.6, 9);
let manualFocus = null;
let manualAt = 0;

addEventListener("pointermove", (e) => {
  pointer.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
});
addEventListener("resize", resize);
resize();

document.querySelectorAll(".hud button").forEach((b) => b.addEventListener("click", () => {
  manualFocus = b.dataset.focus;
  manualAt = scrollY;
  markFocus(manualFocus);
}));

const clock = new THREE.Clock();
renderer.setAnimationLoop(frame);

function frame() {
  const t = clock.getElapsedTime();
  const heroP = clamp01(scrollY / innerHeight / 1.6);
  const rect = showdown.getBoundingClientRect();
  const showP = clamp01(-rect.top / (rect.height - innerHeight));
  const inShow = rect.top < innerHeight * 0.4 && rect.bottom > innerHeight * 0.6;

  if (manualFocus && Math.abs(scrollY - manualAt) > innerHeight * 0.5) manualFocus = null;
  const focus = manualFocus ?? scrollFocus(showP, inShow);
  if (!manualFocus) markFocus(focus);
  cssLayer.classList.toggle("live", inShow);

  const rise = ease(clamp01((heroP - 0.35) / 0.65));
  core.update(t, heroP, reduced);
  field.rotation.y = t * 0.012;
  field.position.y = -rise * 2;
  floor.material.uniforms.uTime.value = t;
  floor.material.uniforms.uGlow.value = rise;

  screens.forEach((s, i) => {
    const y = THREE.MathUtils.lerp(-9, 0, rise);
    s.frame.position.y = y;
    s.css.position.y = y;
    s.glow.material.opacity = 0.25 + 0.35 * rise + (focus === s.key ? 0.4 : 0);
  });

  const target = focusTarget(focus, rise);
  const k = reduced ? 1 : 0.06;
  camPos.lerp(target.pos, k);
  look.lerp(target.look, k);
  camera.position.set(camPos.x + pointer.x * 0.6, camPos.y - pointer.y * 0.35, camPos.z);
  camera.lookAt(look);

  renderer.render(scene, camera);
  cssLayer.style.visibility = rise > 0.02 ? "visible" : "hidden";
  if (rise > 0.02) cssRenderer.render(cssScene, camera);
}

function scrollFocus(p, inShow) {
  if (!inShow) return "both";
  if (p < 0.28) return "both";
  if (p < 0.58) return "raw";
  if (p < 0.88) return "hx";
  return "both";
}

function focusTarget(focus, rise) {
  const heroPos = new THREE.Vector3(0, 0.6, 9);
  const heroLook = new THREE.Vector3(0, 0.3, 0);
  const views = {
    both: { pos: new THREE.Vector3(0, 1.4, 31), look: new THREE.Vector3(0, 0, 0) },
    raw: { pos: new THREE.Vector3(-5.2, 0.3, 11.5), look: new THREE.Vector3(-7, 0, 0) },
    hx: { pos: new THREE.Vector3(5.2, 0.3, 11.5), look: new THREE.Vector3(7, 0, 0) },
  };
  const v = views[focus];
  return { pos: heroPos.clone().lerp(v.pos, rise), look: heroLook.clone().lerp(v.look, rise) };
}

function markFocus(f) {
  document.querySelector(".labels").dataset.focus = f;
  document.querySelectorAll(".hud button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.focus === f)));
}

function buildCore() {
  const group = new THREE.Group();
  const coreMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uTime;
      void main(){ vec3 p = position; p += normal * sin(p.y*6. + uTime*1.6) * .025;
        vec4 mv = modelViewMatrix * vec4(p,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uTime;
      void main(){ float f = pow(1. - max(dot(vN, vV), 0.), 2.2);
        vec3 a = vec3(.04,.07,.09), b = vec3(.49,.95,.77), c = vec3(.42,.66,1.), d = vec3(.77,.55,1.);
        float band = .5 + .5*sin(vP.y*5. + vP.x*3. + uTime*.8);
        vec3 rim = mix(b, mix(c, d, band), smoothstep(.2,.9,f));
        vec3 col = a + rim * f * 1.6 + b * .05;
        gl_FragColor = vec4(col, 1.); }`,
  });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 6), coreMat);
  group.add(orb);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("124,242,196"), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  halo.scale.setScalar(4.2);
  halo.material.opacity = 0.55;
  group.add(halo);

  const cage = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.1, 1)),
    new THREE.LineBasicMaterial({ color: 0x7cf2c4, transparent: true, opacity: 0.55 })
  );
  group.add(cage);

  const nodes = new THREE.Points(
    new THREE.IcosahedronGeometry(2.1, 1),
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.075, sizeAttenuation: true })
  );
  group.add(nodes);

  const ringColors = [0x7cf2c4, 0x6aa8ff, 0xc48bff];
  const rings = ringColors.map((c, i) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.9 + i * 0.42, 0.008, 8, 240),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8 })
    );
    ring.rotation.set(Math.PI / 2 + i * 0.5, i * 0.7, 0);
    group.add(ring);
    const bead = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture("255,255,255"), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    bead.scale.setScalar(0.5);
    ring.add(bead);
    return { ring, bead, r: 2.9 + i * 0.42, speed: 0.5 + i * 0.27 };
  });

  const update = (t, p, still) => {
    const s = still ? 0 : t;
    cage.rotation.set(s * 0.11, s * 0.17, 0);
    nodes.rotation.copy(cage.rotation);
    rings.forEach(({ ring, bead, r, speed }, i) => {
      ring.rotation.z = s * 0.2 * (i % 2 ? -1 : 1);
      const a = s * speed + i * 2;
      bead.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    });
    coreMat.uniforms.uTime.value = s;
    orb.rotation.y = s * 0.2;
    const wide = innerWidth > 860;
    group.position.set((wide ? 3.9 : 0) * (1 - p), (wide ? 0 : -1.6) + p * 6, -1.5 - p * 8);
    group.scale.setScalar((wide ? 0.82 : 0.6) * (1 - p * 0.4));
  };
  return { group, update };
}

function buildField() {
  const n = 2600;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = 14 + Math.random() * 46;
    const th = Math.random() * Math.PI * 2;
    pos[i * 3] = Math.cos(th) * r;
    pos[i * 3 + 1] = (Math.random() - 0.35) * 26;
    pos[i * 3 + 2] = Math.sin(th) * r - 10;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fb4c8, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false }));
}

function buildFloor() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uGlow: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vW; uniform float uTime; uniform float uGlow;
      float grid(vec2 p, float s){ vec2 g = abs(fract(p/s - .5) - .5) / fwidth(p/s); return 1. - min(min(g.x,g.y), 1.); }
      void main(){
        float d = length(vW.xz) / 46.;
        float g = grid(vW.xz, 1.) * .35 + grid(vW.xz, 5.) * .6;
        vec3 red = vec3(1., .35, .27) * smoothstep(9., 0., length(vW.xz - vec2(-7., 0.))) * .5;
        vec3 grn = vec3(.49, .95, .77) * smoothstep(9., 0., length(vW.xz - vec2(7., 0.))) * .65;
        vec3 col = vec3(.5,.55,.62) * g * .22 + (red + grn) * uGlow;
        float a = (1. - smoothstep(.0, 1., d)) * (g * .5 + .35 * uGlow);
        gl_FragColor = vec4(col, a);
      }`,
    extensions: { derivatives: true },
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -4.6;
  return { mesh, material };
}

function buildScreens() {
  const W = 1280, H = 800, S = 0.0092;
  const specs = [
    { key: "raw", url: data.raw.url, x: -7, ry: 0.32, color: "255,90,69", hex: 0xff5a45 },
    { key: "hx", url: data.hx.url, x: 7, ry: -0.32, color: "124,242,196", hex: 0x7cf2c4 },
  ];
  return specs.map((s) => {
    const el = document.createElement("iframe");
    el.src = s.url;
    el.title = s.key === "raw" ? "The build without Harnessify" : "The build with Harnessify";
    el.style.width = W + "px";
    el.style.height = H + "px";
    el.loading = "lazy";
    el.allow = "fullscreen";
    const css = new CSS3DObject(el);
    css.scale.setScalar(S);
    css.position.set(s.x, -9, 0);
    css.rotation.y = s.ry;

    const frame = new THREE.Group();
    const w = W * S, h = H * S;
    const bezel = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 0.36, h + 0.36),
      new THREE.MeshBasicMaterial({ color: 0x0d0e11 })
    );
    bezel.position.z = -0.02;
    frame.add(bezel);
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(w + 0.36, h + 0.36)),
      new THREE.LineBasicMaterial({ color: s.hex, transparent: true, opacity: 0.6 })
    );
    frame.add(edge);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(s.color), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.4 }));
    glow.scale.set(w * 1.9, h * 2.2, 1);
    glow.position.z = -0.6;
    frame.add(glow);
    const reflection = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: fadeTexture(s.color), transparent: true, opacity: 0.35, depthWrite: false })
    );
    reflection.position.y = -h - 0.05;
    reflection.scale.y = -0.6;
    reflection.position.y = -h * 0.8 - 0.2;
    frame.add(reflection);
    frame.position.set(s.x, -9, 0);
    frame.rotation.y = s.ry;
    return { key: s.key, css, frame, glow };
  });
}

function glowTexture(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `rgba(${rgb},.9)`);
  grad.addColorStop(0.25, `rgba(${rgb},.35)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function fadeTexture(rgb) {
  const c = document.createElement("canvas");
  c.width = 4; c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, `rgba(${rgb},0)`);
  grad.addColorStop(1, `rgba(${rgb},.35)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  cssRenderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = innerWidth < 860 ? 58 : 38;
  camera.updateProjectionMatrix();
}

function clamp01(x) { return Math.max(0, Math.min(1, x)); }
function ease(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

function fillPage(d) {
  document.getElementById("prompt").textContent = d.prompt;
  document.getElementById("rawMeta").textContent = d.raw.meta;
  document.getElementById("hxMeta").textContent = d.hx.meta;
  document.getElementById("openRaw").href = d.raw.url;
  document.getElementById("openHx").href = d.hx.url;

  const mark = (v) => v === true ? ["mark-yes", "✓"] : v === false ? ["mark-no", "✕"] : v === "guard" ? ["mark-yes", "◆"] : ["mark-part", "~"];
  const cell = (v, note) => {
    const [cls, sym] = mark(v);
    return `<div class="cell"><span class="${cls}">${sym}</span><span>${note ?? ""}</span></div>`;
  };
  const rows = d.scores.map((s) => `<div class="row" role="row"><div class="cell" role="cell">${s.item}</div>${cell(s.raw, s.rawNote)}${cell(s.hx, s.hxNote)}</div>`).join("");
  const count = (side) => d.scores.filter((s) => s[side] === true).length;
  document.getElementById("scoreTable").innerHTML =
    `<div class="row head" role="row"><div>Requirement</div><div>Without</div><div>What Harnessify enforces</div></div>${rows}` +
    `<div class="row" role="row"><div class="cell">Requirements met</div><div class="total raw">${count("raw")} / ${d.scores.length}</div><div class="total hx">${d.scores.length} / ${d.scores.length} <small style="font-size:.4em;letter-spacing:0">checked by a second model</small></div></div>`;

  document.getElementById("stages").innerHTML = d.stages.map((s) =>
    `<li class="${s.gate ? "gate" : ""}"><span class="who">${s.who}</span><h3>${s.name}</h3><p>${s.text}</p></li>`).join("");
}
