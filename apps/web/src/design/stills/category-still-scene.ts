import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Renders one studio still per product category (development tool; the output is a static image).
 * Same set, lighting and materials as the Collective Engine so the fallback imagery and the hero share
 * one visual language: lacquered aubergine, chrome, iridescent glass, one citrus accent.
 */
export type StillCategory = "workshop" | "digital_product" | "licence_seat" | "service" | "physical_goods" | "other";

const RIM: Record<StillCategory, string> = {
  workshop: "#9a82ff",
  digital_product: "#5d78ff",
  licence_seat: "#ff9a7a",
  service: "#7fd6a8",
  physical_goods: "#e6f58a",
  other: "#c9b8ff",
};

export function renderStill(host: HTMLElement, category: StillCategory) {
  const w = host.clientWidth, h = host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(w, h);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const bg = new THREE.Color("#120d17");
  scene.background = bg;
  scene.fog = new THREE.Fog(bg, 10, 24);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.28;

  const camera = new THREE.PerspectiveCamera(28, w / h, 0.1, 60);
  camera.position.set(1.45, 1.75, 6.3);
  camera.lookAt(0, 0.85, 0);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: "#140e19", roughness: 0.72, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const panelMat = new THREE.MeshStandardMaterial({ color: "#1d1524", roughness: 0.9 });
  for (const [x, pw] of [[-3.6, 2.2], [-0.9, 0.25], [3.2, 2.4]] as const) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(pw, 9, 0.3), panelMat);
    p.position.set(x, 4.5, -4.2);
    scene.add(p);
  }

  const lacquer = new THREE.MeshPhysicalMaterial({ color: "#2e1a3a", roughness: 0.34, metalness: 0.12, clearcoat: 0.45, clearcoatRoughness: 0.22, envMapIntensity: 0.85, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color("#8f78c9") });
  const lacquerDark = new THREE.MeshPhysicalMaterial({ color: "#120b16", roughness: 0.42, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.6 });
  const chrome = new THREE.MeshPhysicalMaterial({ color: "#ded8e8", metalness: 1, roughness: 0.22, envMapIntensity: 1.25 });
  const glass = new THREE.MeshPhysicalMaterial({ color: "#e4dcf5", roughness: 0.26, transmission: 0.6, thickness: 0.4, ior: 1.5, transparent: true, opacity: 0.88, iridescence: 0.55, iridescenceIOR: 1.3, iridescenceThicknessRange: [180, 520], envMapIntensity: 1.5 });
  const citrus = new THREE.MeshPhysicalMaterial({ color: "#10120a", emissive: new THREE.Color("#d8f36a"), emissiveIntensity: 1.2, roughness: 0.3, clearcoat: 0.4 });

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.78, 0.2, 96), lacquerDark);
  pedestal.position.y = 0.1;
  pedestal.castShadow = pedestal.receiveShadow = true;
  scene.add(pedestal);

  const g = new THREE.Group();
  g.position.y = 0.2;
  scene.add(g);
  const add = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  switch (category) {
    case "workshop": {
      // Amphitheatre: two curved rows of seats facing a lit stage; some seats still glass (empty).
      const seat = new RoundedBoxGeometry(0.2, 0.24, 0.2, 4, 0.05);
      const rows: [number, number, number][] = [[0.82, 8, 0.0], [1.22, 11, 0.16], [1.6, 14, 0.32]];
      rows.forEach(([r, n, y], ri) => {
        for (let i = 0; i < n; i++) {
          const a = Math.PI * (0.15 + (0.7 * i) / (n - 1));
          const m = add(new THREE.Mesh(seat, ri === 2 && i % 3 === 1 ? glass : ri === 1 && i === 5 ? glass : lacquer));
          m.position.set(-Math.cos(a) * r, y + 0.12, -Math.sin(a) * r * 0.85 + 0.45);
          m.lookAt(0, m.position.y, 0.6);
        }
      });
      const stage = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 64), citrus));
      stage.position.set(0, 0.03, 0.85);
      break;
    }
    case "digital_product": {
      // Glass tiles sliding into one frame, the last one chrome-edged.
      for (let i = 0; i < 5; i++) {
        const t = add(new THREE.Mesh(new RoundedBoxGeometry(1.5, 1.9, 0.08, 6, 0.12), i === 4 ? lacquer : glass));
        t.position.set(-0.75 + i * 0.36, 1.25 + i * 0.05, -0.5 + i * 0.32);
        t.rotation.y = -0.35;
      }
      const edge = add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 16, 48), chrome));
      edge.position.set(0.95, 2.05, 0.95);
      const dot = add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 32), citrus));
      dot.position.set(0.95, 2.05, 0.95);
      break;
    }
    case "licence_seat": {
      // Fanned tickets, each with a punched hole, joined by one chrome rod.
      for (let i = 0; i < 5; i++) {
        const t = add(new THREE.Mesh(new RoundedBoxGeometry(1.0, 1.7, 0.06, 6, 0.1), i % 2 ? glass : lacquer));
        t.position.set(0, 1.25, -0.2 + i * 0.12);
        t.rotation.z = (i - 2) * 0.22;
      }
      const rod = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 24), chrome));
      rod.rotation.x = Math.PI / 2;
      rod.position.set(0, 1.85, 0.2);
      const bead = add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 32), citrus));
      bead.position.set(0, 1.85, 0.82);
      break;
    }
    case "service": {
      // Three interlocking rings: two parties and a provider meeting in the middle.
      const ring = new THREE.TorusGeometry(0.72, 0.1, 32, 96);
      const a = add(new THREE.Mesh(ring, lacquer));
      a.position.set(-0.55, 1.35, 0);
      a.rotation.y = 0.5;
      const b = add(new THREE.Mesh(ring, chrome));
      b.position.set(0.55, 1.35, 0);
      b.rotation.y = -0.5;
      const c = add(new THREE.Mesh(ring, glass));
      c.position.set(0, 0.85, 0.2);
      c.rotation.x = Math.PI / 2.4;
      const core = add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 32, 32), citrus));
      core.position.set(0, 1.2, 0.05);
      break;
    }
    case "physical_goods": {
      // Small boxes stacking into one pallet load.
      const box = new RoundedBoxGeometry(0.5, 0.5, 0.5, 4, 0.05);
      let k = 0;
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 3 - row; col++)
          for (let d = 0; d < 2; d++) {
            const m = add(new THREE.Mesh(box, k++ % 5 === 2 ? glass : lacquer));
            m.position.set(-0.55 + col * 0.55 + row * 0.27, 0.3 + row * 0.55, -0.3 + d * 0.55);
          }
      const pallet = add(new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.1, 1.3, 2, 0.03), chrome));
      pallet.position.set(0, 0.05, 0);
      const tag = add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 32), citrus));
      tag.position.set(0.0, 1.76, 0.0); // resting on the top box
      break;
    }
    default: {
      // Constellation: beads joined by chrome rods into one shape.
      const pts = [new THREE.Vector3(-1.1, 0.7, 0), new THREE.Vector3(-0.5, 1.6, -0.3), new THREE.Vector3(0.1, 1.0, 0.3), new THREE.Vector3(0.6, 2.0, 0), new THREE.Vector3(1.1, 1.1, -0.2), new THREE.Vector3(0.4, 0.5, 0.4)];
      pts.forEach((p, i) => {
        const m = add(new THREE.Mesh(new THREE.SphereGeometry(i === 3 ? 0.2 : 0.13, 48, 48), i === 3 ? citrus : i % 2 ? glass : lacquer));
        m.position.copy(p);
        if (i) {
          const a = pts[i - 1]!;
          const len = a.distanceTo(p);
          const rod = add(new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 12), chrome));
          rod.position.copy(a).add(p).multiplyScalar(0.5);
          rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().sub(a).normalize());
        }
      });
    }
  }

  const key = new THREE.SpotLight("#ffd2ad", 300, 22, Math.PI / 7, 0.85, 1.6);
  key.position.set(3.6, 6.8, 4.6);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  scene.add(key, key.target);
  // Category colour as a rim on the object only: tight cone aimed above the pedestal, from behind.
  const rim = new THREE.SpotLight(RIM[category], 200, 16, Math.PI / 14, 0.5, 1.3);
  rim.position.set(-2.4, 4.2, -4.2);
  rim.target.position.set(0.2, 1.5, 0.4);
  scene.add(rim, rim.target);
  scene.add(new THREE.HemisphereLight("#d9cfff", "#120d17", 0.16));
  const bounce = new THREE.PointLight("#ffcfa1", 4, 2.6, 2);
  bounce.position.set(1.0, 0.35, 1.6);
  scene.add(bounce);

  // Frame the object like a product shot: low three-quarter angle, object fills ~70% of the height,
  // pedestal lip cropped by the bottom edge.
  const box = new THREE.Box3().setFromObject(g);
  const centre = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const span = Math.max(size.y * 1.45, size.x * 0.95, 1.8);
  const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dir = new THREE.Vector3(0.24, 0.2, 1).normalize();
  camera.position.copy(centre).addScaledVector(dir, dist);
  camera.lookAt(centre.x, centre.y - size.y * 0.06, centre.z);
  renderer.render(scene, camera);
  host.dataset.ready = "1";
}
