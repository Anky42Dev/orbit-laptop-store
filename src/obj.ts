import { LoadingManager, Mesh, MeshPhongMaterial, Texture } from 'three';
import type { Group, Material } from 'three';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

declare global {
  interface Window {
    orbitPreviewFiles?: Record<string, string>;
  }
}

const base = import.meta.env.BASE_URL;
const modelPath = `${base}models/`;

export function previewImage(name: string) {
  return window.orbitPreviewFiles?.[`./${name}`] ?? `${base}${name}`;
}

async function readModelFile(file: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const embedded = window.orbitPreviewFiles?.[`./models/${file}`];
  if (embedded !== undefined) return embedded;

  const response = await fetch(modelPath + file, { signal });
  if (!response.ok) throw new Error(`Failed to load ${file}: ${response.status}`);
  return response.text();
}

export async function loadLaptop(id: string, signal: AbortSignal): Promise<Group> {
  const source = await readModelFile(`${id}.obj`, signal);
  const library = source.match(/^mtllib[ \t]+([^\r\n]+)/m)?.[1]?.trim();
  const loader = new OBJLoader();
  if (!library) return loader.parse(source);

  const materialSource = await readModelFile(library, signal);
  signal.throwIfAborted();

  const manager = new LoadingManager();
  manager.setURLModifier(url => window.orbitPreviewFiles?.[url] ?? url);
  let failedTexture: string | undefined;
  manager.onError = url => { failedTexture = url; };
  const texturesReady = new Promise<void>(resolve => { manager.onLoad = resolve; });
  const materials = new MTLLoader(manager).parse(materialSource, modelPath);
  manager.itemStart(id);
  let model: Group;
  try {
    model = loader.setMaterials(materials).parse(source);
  } finally {
    manager.itemEnd(id);
  }
  await texturesReady;

  if (signal.aborted || failedTexture) {
    disposeLaptop(model);
    signal.throwIfAborted();
    throw new Error(`Failed to load texture: ${failedTexture}`);
  }

  const screen = materials.materials.Screen;
  if (screen instanceof MeshPhongMaterial && screen.map) {
    screen.emissive.set(0xffffff);
    if (screen.emissiveMap && screen.emissiveMap !== screen.map) screen.map.dispose();
    screen.emissiveMap ??= screen.map;
    screen.map = null;
    screen.color.set(0x000000);
  }
  return model;
}

export function disposeLaptop(model: Group) {
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  model.traverse(object => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}
