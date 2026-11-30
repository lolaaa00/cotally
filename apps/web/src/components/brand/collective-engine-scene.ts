import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { EngineProps } from "./collective-engine";

const PLUM = new THREE.Color("#120d17");
const LACQUER = new THREE.Color("#2b1736");
const LILAC = new THREE.Color("#b8a4f7");
const CITRUS = new THREE.Color("#d8f36a");

/** Vertical light shaft texture (soft-edged, brighter at the top), like a beam from a high window. */
function shaftTexture() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d")!;
  const v = g.createLinearGradient(0, 0, 0, 256);
  v.addColorStop(0, "rgba(255,236,214,0.55)");
  v.addColorStop(1, "rgba(255,236,214,0)");
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = "destination-in";
  const h = g.createLinearGradient(0, 0, 64, 0);
  h.addColorStop(0, "rgba(0,0,0,0)");
  h.addColorStop(0.5, "rgba(0,0,0,1)");
  h.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = h;
  g.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function mountEngine(host: HTMLElement, initial: EngineProps & { framing?: "right" | "center" }) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const small = host.clientWidth < 520;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.75 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r187 removed PCFSoft; PCF is what it fell back to anyway
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  renderer.domElement.style.display = "block";
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = PLUM;
  scene.fog = new THREE.Fog(PLUM, 9, 22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.22;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const camBase = new THREE.Vector3(1.2, 1.85, 12.6);
  // "right" framing pushes the sculpture into the right third so editorial type can sit on the left.
  const framed = initial.framing === "right" && !small;
  const look = new THREE.Vector3(framed ? -2.9 : 0, framed ? 1.2 : 1.45, 0);
  if (!framed && small) camBase.set(0.6, 1.7, 9.4);

  // Set: floor, back panels, light shaft.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: "#1a1220", roughness: 0.55, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const panelMat = new THREE.MeshStandardMaterial({ color: "#1d1524", roughness: 0.9 });
  for (const [x, w] of [[-4.2, 2.4], [-1.2, 0.3], [3.4, 2.2]] as const) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 9, 0.3), panelMat);
    p.position.set(x, 4.5, -4.5);
    scene.add(p);
  }
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 9), new THREE.MeshBasicMaterial({ map: shaftTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  shaft.position.set(-2.6, 4.4, -4.2);
  scene.add(shaft);

  // Pedestal: lacquered disc with a bright lip.
  const lacquer = new THREE.MeshPhysicalMaterial({ color: "#1b1121", roughness: 0.32, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 });
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.95, 0.18, 96), lacquer);
  pedestal.position.y = 0.09;
  pedestal.castShadow = pedestal.receiveShadow = true;
  scene.add(pedestal);

  // The ring: one segment per unit, standing on the pedestal.
  const RING_Y = 1.82; // outer edge clears the pedestal top with air beneath it, even at the bottom of its float
  const group = new THREE.Group();
  group.position.y = RING_Y;
  scene.add(group);
  const n = Math.max(2, Math.min(initial.maxUnits, 40));
  const R = 1.25;
  const tube = n > 16 ? 0.11 : 0.17;
  const seg = (Math.PI * 2) / n;
  const gap = Math.min(0.11, seg * 0.2);
  const segGeo = new THREE.TorusGeometry(R, tube, 28, 48, seg - gap);
  // Empty seats: smoked iridescent glass that still catches the rim light.
  const glass = new THREE.MeshPhysicalMaterial({ color: "#8d84a6", roughness: 0.2, metalness: 0, transmission: 0.85, thickness: 0.5, ior: 1.5, attenuationColor: new THREE.Color("#b8a4f7"), attenuationDistance: 1.4, transparent: true, opacity: 0.5, iridescence: 0.55, iridescenceIOR: 1.3, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520, envMapIntensity: 1.5, specularIntensity: 0.8 });
  // Funded seats: deep aubergine lacquer; colour comes from the lights, as in a studio shot.
  const funded = new THREE.MeshPhysicalMaterial({ color: LACQUER, roughness: 0.32, metalness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.2, sheen: 0.25, sheenRoughness: 0.6, sheenColor: LILAC, envMapIntensity: 0.85 });
  type Seg = { mesh: THREE.Mesh; slotAngle: number; t: number; target: number };
  const segs: Seg[] = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(segGeo, glass);
    const a = Math.PI / 2 - (i + 1) * seg + gap / 2; // fill clockwise from the top
    m.rotation.z = a;
    m.castShadow = true;
    group.add(m);
    segs.push({ mesh: m, slotAngle: a, t: 0, target: 0 });
  }

  // Core: glass-and-light sphere with its own point light.
  // Core: a dark glass bead lit from inside, so its colour reads instead of clipping to white.
  const coreMat = new THREE.MeshPhysicalMaterial({ color: "#0c0a0e", emissive: LILAC.clone(), emissiveIntensity: 0.45, roughness: 0.22, clearcoat: 0.5, clearcoatRoughness: 0.15, metalness: 0.05, envMapIntensity: 1.1 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 64, 64), coreMat);
  group.add(core);
  const coreLight = new THREE.PointLight(LILAC.clone(), 6, 6, 2);
  group.add(coreLight);
  const glowPool = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshBasicMaterial({ color: LILAC.clone(), transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending }));
  glowPool.rotation.x = -Math.PI / 2;
  glowPool.position.y = 0.19;
  scene.add(glowPool);

  // Studio light: warm key with shadow, cool rim behind, low fill.
  const key = new THREE.SpotLight("#ffd2ad", 290, 22, Math.PI / 8, 0.85, 1.6);
  key.position.set(3.8, 6.5, 4.2);
  key.target.position.set(0, 1.2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  const rim = new THREE.SpotLight("#c9b8ff", 260, 18, Math.PI / 7, 0.6, 1.3);
  rim.position.set(-3.5, 4.5, -3.2);
  rim.target.position.set(0, 1.4, 0);
  scene.add(rim, rim.target);
  const fill = new THREE.HemisphereLight("#d9cfff", "#120d17", 0.18);
  // Warm floor bounce under the pedestal lip, the CAVEAT signature highlight.
  const bounce = new THREE.PointLight("#ffcfa1", 9, 3.2, 2);
  bounce.position.set(0.9, 0.35, 1.6);
  scene.add(bounce);
  scene.add(fill);

  // State
  let units = initial.units;
  let tierIndex = initial.tierIndex;
  const coreTarget = { color: LILAC.clone(), intensity: 0.9 };
  const applyTargets = () => {
    segs.forEach((s, i) => (s.target = i < units ? 1 : 0));
    const unlocked = tierIndex > 0;
    coreTarget.color = unlocked ? CITRUS.clone() : LILAC.clone();
    coreTarget.intensity = unlocked ? 1.25 + 0.3 * (tierIndex - 1) : 0.75;
  };
  applyTargets();
  if (reduceMotion) segs.forEach((s) => (s.t = s.target));

  const pointer = { x: 0, y: 0 };
  const onPointer = (e: PointerEvent) => {
    const r = host.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  if (!reduceMotion) host.addEventListener("pointermove", onPointer);

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = Boolean(e?.isIntersecting)), { threshold: 0.01 });
  io.observe(host);

  const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
  const timer = new THREE.Timer();
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (!visible) return;
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    const time = timer.getElapsed();
    for (const s of segs) {
      const speed = s.target > s.t ? 1.6 : 2.4;
      s.t += Math.sign(s.target - s.t) * Math.min(Math.abs(s.target - s.t), dt * speed);
      const k = easeOut(s.t);
      // Funded units arrive from outside the ring and lock into their slot.
      const out = (1 - k) * (s.target > 0 ? 1.4 : 0);
      const mid = s.slotAngle + (seg - gap) / 2;
      s.mesh.position.set(Math.cos(mid) * out, Math.sin(mid) * out, (1 - k) * (s.target > 0 ? 1.2 : 0));
      s.mesh.material = k > 0.5 ? funded : glass;
    }
    coreMat.emissive.lerp(coreTarget.color, Math.min(1, dt * 3));
    coreMat.emissiveIntensity += (coreTarget.intensity - coreMat.emissiveIntensity) * Math.min(1, dt * 3);
    coreLight.color.copy(coreMat.emissive);
    coreLight.intensity = 2 + coreMat.emissiveIntensity * 7;
    (glowPool.material as THREE.MeshBasicMaterial).color.copy(coreMat.emissive);
    group.rotation.y = Math.sin(time * 0.35) * 0.18 + pointer.x * 0.12;
    group.position.y = RING_Y + Math.sin(time * 0.8) * 0.03;
    camera.position.set(camBase.x + look.x - pointer.x * 0.35, camBase.y + pointer.y * 0.2, camBase.z);
    camera.lookAt(look);
    renderer.render(scene, camera);
  };
  if (reduceMotion) {
    camera.position.set(camBase.x + look.x, camBase.y, camBase.z);
    camera.lookAt(look);
    for (const s of segs) {
      s.mesh.material = s.t > 0.5 ? funded : glass;
    }
    coreMat.emissive.copy(coreTarget.color);
    coreMat.emissiveIntensity = coreTarget.intensity;
    coreLight.color.copy(coreTarget.color);
    renderer.render(scene, camera);
  } else frame();

  return {
    update(u: number, t: number) {
      units = u;
      tierIndex = t;
      applyTargets();
      if (reduceMotion) {
        segs.forEach((s) => {
          s.t = s.target;
          s.mesh.material = s.t > 0.5 ? funded : glass;
          s.mesh.position.set(0, 0, 0);
        });
        coreMat.emissive.copy(coreTarget.color);
        coreMat.emissiveIntensity = coreTarget.intensity;
        coreLight.color.copy(coreTarget.color);
        renderer.render(scene, camera);
      }
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      host.removeEventListener("pointermove", onPointer);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
