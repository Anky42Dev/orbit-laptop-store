import {
  AmbientLight, Color, DirectionalLight, Group, Mesh, MeshPhongMaterial,
  PerspectiveCamera, Raycaster, Scene, Spherical, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { disposeLaptop } from './obj';
import { partIds, parts } from './parts';
import type { PartId } from './parts';

const initialYaw = 0.42;
const initialPitch = 0.32;
const radiusAt = (spread: number) => 7.8 + spread * 4.2;
const targetYAt = (spread: number) => 0.92 + spread * 0.4;

export class LaptopRenderer {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(36, 1, 0.1, 100);
  private readonly renderer: WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly raycaster = new Raycaster();
  private readonly resizeObserver: ResizeObserver;
  private readonly groups = new Map<PartId, Group>();
  private readonly finishes = new Map<PartId, Map<MeshPhongMaterial, Color>>();
  private model?: Group;
  private spread = 0;
  private frame = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.19;
    this.controls.maxPolarAngle = Math.PI - 0.22;
    this.controls.keyPanSpeed = 0;

    const key = new DirectionalLight(0xffffff, 2.1);
    key.position.set(-4, 7, 5);
    const fill = new DirectionalLight(0xe0ebff, 0.7);
    fill.position.set(6, 3, -5);
    this.scene.add(new AmbientLight(0xffffff, 1.65), key, fill);

    this.controls.addEventListener('change', this.requestDraw);
    this.resizeObserver = new ResizeObserver(this.requestDraw);
    this.resizeObserver.observe(canvas);
    this.reset();
  }

  setLaptop(model: Group) {
    this.clearLaptop();
    this.model = model;
    const originals = new Set<MeshPhongMaterial>();
    const copies = new Map<PartId, Map<MeshPhongMaterial, MeshPhongMaterial>>();
    for (const object of [...model.children]) {
      const part = partIds.find(id => object.name.startsWith(id + '__'));
      if (!part || !(object instanceof Mesh)) continue;

      let group = this.groups.get(part);
      if (!group) {
        group = new Group();
        group.userData.part = part;
        this.groups.set(part, group);
        model.add(group);
      }
      group.add(object);

      const copiesForPart = copies.get(part) ?? new Map<MeshPhongMaterial, MeshPhongMaterial>();
      copies.set(part, copiesForPart);
      const copyMaterial = (material: unknown) => {
        if (!(material instanceof MeshPhongMaterial)) return material;
        let copy = copiesForPart.get(material);
        if (!copy) {
          copy = material.clone();
          copiesForPart.set(material, copy);
          originals.add(material);
        }
        return copy;
      };
      object.material = Array.isArray(object.material)
        ? object.material.map(copyMaterial)
        : copyMaterial(object.material);
    }
    for (const [part, materials] of copies) {
      this.finishes.set(part, new Map([...materials.values()].map(material => [material, material.color.clone()])));
    }
    for (const material of originals) material.dispose();

    this.scene.add(model);
    this.setSpread(this.spread);
  }

  clearLaptop() {
    if (!this.model) return;
    this.scene.remove(this.model);
    disposeLaptop(this.model);
    this.model = undefined;
    this.groups.clear();
    this.finishes.clear();
    this.requestDraw();
  }

  setSpread(spread: number) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.multiplyScalar(radiusAt(spread) / radiusAt(this.spread));
    this.spread = spread;
    this.controls.target.y = targetYAt(spread);
    this.controls.minDistance = radiusAt(spread) / 1.48;
    this.controls.maxDistance = radiusAt(spread) / 0.7;
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();

    for (const [part, group] of this.groups) {
      group.position.set(...parts[part].offset).multiplyScalar(spread);
    }
    this.requestDraw();
  }

  highlight(inspected?: PartId) {
    for (const [part, materials] of this.finishes) {
      for (const [material, base] of materials) {
        material.color.copy(base);
        material.emissiveIntensity = 1;
        if (inspected) {
          material.color.multiplyScalar(part === inspected ? 1.55 : 0.25);
          material.emissiveIntensity = part === inspected ? 1.15 : 0.37;
        }
      }
    }
    this.requestDraw();
  }

  reset() {
    this.controls.target.set(0, targetYAt(this.spread), -0.12);
    const angle = new Spherical(
      radiusAt(this.spread), Math.PI / 2 - initialPitch - this.spread * 0.21,
      initialYaw * (1 - this.spread * 0.52),
    );
    this.camera.position.setFromSpherical(angle).add(this.controls.target);
    this.setSpread(this.spread);
  }

  zoom(factor: number) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, offset.length() * factor));
    this.camera.position.copy(this.controls.target).add(offset.setLength(distance));
    this.controls.update();
  }

  rotate(yaw: number, pitch: number) {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const angle = new Spherical().setFromVector3(offset);
    angle.theta += yaw;
    angle.phi += pitch;
    this.camera.position.setFromSpherical(angle.makeSafe()).add(this.controls.target);
    this.controls.update();
  }

  pick(clientX: number, clientY: number): PartId | undefined {
    if (!this.model || this.spread < 0.98) return;
    const bounds = this.canvas.getBoundingClientRect();
    if (clientX < bounds.left || clientX > bounds.right || clientY < bounds.top || clientY > bounds.bottom) return;
    this.raycaster.setFromCamera(new Vector2(
      2 * (clientX - bounds.left) / bounds.width - 1,
      1 - 2 * (clientY - bounds.top) / bounds.height,
    ), this.camera);
    const hit = this.raycaster.intersectObject(this.model, true)[0];
    return hit?.object.parent?.userData.part;
  }

  requestDraw = () => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const { clientWidth: width, clientHeight: height } = this.canvas;
      if (!width || !height || this.renderer.getContext().isContextLost()) return;

      const aspect = width / height;
      const focal = 3.1 * Math.min(1, aspect / 1.22);
      this.camera.aspect = aspect;
      this.camera.fov = (2 * Math.atan(1 / focal) * 180) / Math.PI;
      this.camera.updateProjectionMatrix();

      const ratio = Math.min(devicePixelRatio || 1, 2);
      if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
      if (this.canvas.width !== Math.floor(width * ratio) || this.canvas.height !== Math.floor(height * ratio)) {
        this.renderer.setSize(width, height, false);
      }
      this.renderer.render(this.scene, this.camera);
    });
  };

  dispose() {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.clearLaptop();
    cancelAnimationFrame(this.frame);
    this.renderer.dispose();
  }
}
