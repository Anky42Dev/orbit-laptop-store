import { partIds } from './parts.js';
import type { PartId } from './parts.js';

declare global {
  interface Window {
    orbitPreviewFiles?: Record<string, string>;
  }
}

type Vec3 = [number, number, number];
type Material = { color: Vec3; texture?: string; emissive: boolean };
export type MeshBatch = {
  part: PartId;
  vertices: Float32Array;
  material: Material;
};
export type LaptopMesh = {
  batches: MeshBatch[];
  textures: Map<string, HTMLImageElement>;
};

export function previewImage(name: string) {
  const path = `./assets/${name}`;
  return window.orbitPreviewFiles?.[path] ?? path;
}

async function readModelFile(file: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const path = `./assets/models/${file}`;
  const offline = window.orbitPreviewFiles?.[path];
  if (offline !== undefined) return offline;
  const response = await fetch(path, {signal});
  if (!response.ok) throw new Error(`Failed to load ${path}: ${response.status}`);
  return response.text();
}

async function loadTexture(file: string, signal: AbortSignal) {
  const image = new Image();
  image.src = previewImage(`models/${file}`);
  await image.decode();
  signal.throwIfAborted();
  return image;
}

function parseMaterials(source: string) {
  const materials = new Map<string, Material>();
  let material: Material | undefined;
  for (const line of source.split('\n')) {
    const [key, ...values] = line.trim().split(/\s+/);
    if (key === 'newmtl') {
      const name = values.join(' ');
      material = {color: [.5, .5, .5], emissive: name === 'Screen'};
      materials.set(name, material);
    } else if (key === 'Kd' && material) {
      material.color = [Number(values[0]), Number(values[1]), Number(values[2])];
    } else if (key === 'map_Kd' && material) {
      material.texture = values.join(' ');
    }
  }
  return materials;
}

function parseMesh(source: string, materials: Map<string, Material>): MeshBatch[] {
  const positions: Vec3[] = [];
  const normals: Vec3[] = [];
  const coordinates: [number, number][] = [];
  const batches = new Map<PartId, Map<Material, number[]>>();
  let part: PartId | undefined;
  let material: Material | undefined;
  let vertices: number[] | undefined;
  for (const line of source.split('\n')) {
    const [key, ...values] = line.trim().split(/\s+/);
    if (key === 'v' || key === 'vn') {
      const vectors = key === 'v' ? positions : normals;
      vectors.push([Number(values[0]), Number(values[1]), Number(values[2])]);
    } else if (key === 'vt') {
      coordinates.push([Number(values[0]), Number(values[1])]);
    } else if (key === 'o') {
      const name = values.join(' ').split('__')[0];
      part = partIds.find(candidate => candidate === name);
      vertices = undefined;
    } else if (key === 'usemtl') {
      material = materials.get(values.join(' '));
      vertices = undefined;
    } else if (key === 'f') {
      if (!part || !material || values.length < 3) throw new Error('Expected a face with a named component and material');
      if (!vertices) {
        const group = batches.get(part) ?? new Map<Material, number[]>();
        batches.set(part, group);
        vertices = group.get(material) ?? [];
        group.set(material, vertices);
      }
      const face = values.map(vertex => {
        const [point, uv, normal] = vertex.split('/').map(Number);
        const position = positions[point - 1];
        const direction = normals[normal - 1];
        const coordinate = coordinates[uv - 1] ?? [0, 0];
        if (!position || !direction) throw new Error('Invalid OBJ vertex reference');
        return [...position, ...direction, ...coordinate];
      });
      for (let i = 1; i < face.length - 1; i++) {
        vertices.push(...face[0], ...face[i], ...face[i + 1]);
      }
    }
  }
  if (!partIds.every(id => batches.has(id))) throw new Error('Missing laptop components');
  return [...batches].flatMap(([part, materials]) => [...materials].map(([material, vertices]) => ({
    part, material, vertices: new Float32Array(vertices),
  })));
}

export async function loadLaptop(id: string, signal: AbortSignal): Promise<LaptopMesh> {
  const source = await readModelFile(`${id}.obj`, signal);
  const library = source.match(/^mtllib[ \t]+([^\r\n]+)/m)?.[1]?.trim();
  if (!library) throw new Error('Missing OBJ material library');
  const materials = parseMaterials(await readModelFile(library, signal));
  const batches = parseMesh(source, materials);
  const textures = new Set(batches.flatMap(({material}) => material.texture ? [material.texture] : []));
  const images = await Promise.all([...textures].map(async file => [file, await loadTexture(file, signal)] as const));
  return {batches, textures: new Map(images)};
}
