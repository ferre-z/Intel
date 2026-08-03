import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { latLonToVec3, clusterColor, mergeDense } from "../src/globe-helpers.js";

export interface GlobePin {
  id: string;
  lat: number;
  lon: number;
  rank: number;
  title: string;
}

export interface GlobeHandle {
  update(pins: GlobePin[]): void;
  dispose(): void;
}

export function initGlobe(canvas: HTMLCanvasElement, onPinClick: (pin: GlobePin) => void): GlobeHandle {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, canvas.clientWidth / canvas.clientHeight, 0.1, 1000);
  camera.position.z = 3.2;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(canvas.clientWidth, canvas.clientHeight);
  const R = 1.35;
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(R, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0x1a1a1f, wireframe: true }),
  );
  scene.add(globe);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  const pins: { mesh: THREE.Mesh; pin: GlobePin }[] = [];

  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(pins.map((p) => p.mesh));
    if (hit[0]) {
      const p = pins.find((x) => x.mesh === hit[0]?.object);
      if (p) onPinClick(p.pin);
    }
  });

  function update(pinList: GlobePin[]): void {
    for (const p of pins) scene.remove(p.mesh);
    pins.length = 0;
    const merged = mergeDense(
      pinList.map((p) => ({ id: p.id, lat: p.lat, lon: p.lon })),
      0.5,
    );
    for (const m of merged) {
      const { x, y, z } = latLonToVec3(m.lat, m.lon, R);
      const maxRank = Math.max(...m.ids.map((id) => pinList.find((p) => p.id === id)?.rank ?? 1));
      const col = clusterColor(maxRank);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(col.r / 255, col.g / 255, col.b / 255) });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.012 + Math.min(0.03, m.ids.length * 0.004), 8, 8), mat);
      mesh.position.set(x, y, z);
      scene.add(mesh);
      pins.push({
        mesh,
        pin: {
          id: m.ids[0] ?? "",
          lat: m.lat,
          lon: m.lon,
          rank: m.ids.length,
          title: `${m.ids.length} source(s)`,
        },
      });
    }
  }

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
  const onResize = () => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener("resize", onResize);
  return {
    update,
    dispose: () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", onResize);
    },
  };
}