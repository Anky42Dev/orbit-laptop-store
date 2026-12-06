import { partIds, parts } from './parts.js';
import type { PartId } from './parts.js';
import type { LaptopMesh, MeshBatch } from './obj.js';

type Vector = [number, number, number];
type Matrix = number[];

const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const sub = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function unit(v: Vector): Vector {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
}

function cameraMatrix(yaw: number, pitch: number, zoom: number, aspect: number, spread: number): Matrix {
  const target: Vector = [0, 0.92 + spread * 0.40, -0.12];
  const radius = (7.8 + spread * 4.2) / zoom;
  const offset: Vector = [
    Math.sin(yaw) * Math.cos(pitch) * radius,
    Math.sin(pitch) * radius,
    Math.cos(yaw) * Math.cos(pitch) * radius,
  ];
  const eye: Vector = [target[0] + offset[0], target[1] + offset[1], target[2] + offset[2]];
  const back = unit(offset);
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const focal = 3.1 * Math.min(1, aspect / 1.22);
  const depth = -100.1 / 99.9;
  const translate = dot(back, eye);
  return [
    right[0] * focal / aspect, up[0] * focal, back[0] * depth, -back[0],
    right[1] * focal / aspect, up[1] * focal, back[1] * depth, -back[1],
    right[2] * focal / aspect, up[2] * focal, back[2] * depth, -back[2],
    -dot(right, eye) * focal / aspect, -dot(up, eye) * focal, -translate * depth - 20 / 99.9, translate,
  ];
}

type DrawBatch = Pick<MeshBatch, 'part' | 'material'> & {first: number; count: number};
type Frame = {matrix: Matrix; spread: number; inspected?: PartId};

export class LaptopRenderer {
  private gl: WebGLRenderingContext;
  private uniforms: Record<'camera' | 'offset' | 'textured' | 'emissive' | 'baseColor' | 'highlight' | 'partCode', WebGLUniformLocation | null>;
  private textures = new Map<string, WebGLTexture>();
  private batches: DrawBatch[] = [];
  private frame?: Frame;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', {antialias: true, alpha: true, depth: true})
      ?? canvas.getContext('experimental-webgl', {antialias: true, alpha: true, depth: true}) as WebGLRenderingContext | null;
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    const compile = (kind: number, code: string) => {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? '');
      return shader;
    };
    const vertex = compile(gl.VERTEX_SHADER, `
      attribute vec3 position;
      attribute vec3 normal;
      attribute vec2 uv;
      uniform mat4 camera;
      uniform vec3 offset;
      varying mediump vec3 surfaceNormal;
      varying mediump vec2 coordinate;
      void main() {
        gl_Position = camera * vec4(position + offset, 1.0);
        surfaceNormal = normal;
        coordinate = uv;
      }
    `);
    const fragment = compile(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform bool textured;
      uniform bool emissive;
      uniform sampler2D paint;
      uniform vec3 baseColor;
      uniform float highlight;
      uniform float partCode;
      varying mediump vec3 surfaceNormal;
      varying mediump vec2 coordinate;
      void main() {
        if (partCode > 0.0) {
          gl_FragColor = vec4(partCode, 0.0, 0.0, 1.0);
          return;
        }
        vec3 normal = normalize(surfaceNormal);
        vec3 color = textured ? texture2D(paint, coordinate).rgb : pow(baseColor, vec3(1.0 / 2.2));
        float key = max(0.0, dot(normal, vec3(-0.42, 0.77, 0.48)));
        float fill = max(0.0, dot(normal, vec3(0.76, 0.29, -0.58)));
        float light = emissive ? 1.0 : 0.55 + 0.44 * key + 0.20 * fill;
        vec3 shade = color * light;
        shade = highlight > 0.0 ? shade * 1.12 + vec3(0.06, 0.08, 0.03) : shade * (1.0 + highlight);
        gl_FragColor = vec4(shade, 1.0);
      }
    `);
    const program = gl.createProgram()!;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? '');
    gl.useProgram(program);
    this.uniforms = {
      camera: gl.getUniformLocation(program, 'camera'),
      offset: gl.getUniformLocation(program, 'offset'),
      textured: gl.getUniformLocation(program, 'textured'),
      emissive: gl.getUniformLocation(program, 'emissive'),
      baseColor: gl.getUniformLocation(program, 'baseColor'),
      highlight: gl.getUniformLocation(program, 'highlight'),
      partCode: gl.getUniformLocation(program, 'partCode'),
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    for (const [name, size, offset] of [['position', 3, 0], ['normal', 3, 12], ['uv', 2, 24]] as const) {
      const attribute = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(attribute);
      gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 32, offset);
    }
    gl.uniform1i(gl.getUniformLocation(program, 'paint'), 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.enable(gl.DEPTH_TEST);
  }

  setLaptop({batches, textures}: LaptopMesh) {
    this.clearLaptop();
    const gl = this.gl;
    for (const [file, image] of textures) {
      const texture = gl.createTexture();
      if (!texture) throw new Error('Unable to create texture');
      this.textures.set(file, texture);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    }

    const size = batches.reduce((bytes, batch) => bytes + batch.vertices.byteLength, 0);
    gl.bufferData(gl.ARRAY_BUFFER, size, gl.STATIC_DRAW);
    let first = 0;
    this.batches = batches.map(({part, material, vertices}) => {
      const count = vertices.length / 8;
      gl.bufferSubData(gl.ARRAY_BUFFER, first * 32, vertices);
      const batch = {part, material, first, count};
      first += count;
      return batch;
    });
  }

  clearLaptop() {
    for (const texture of this.textures.values()) this.gl.deleteTexture(texture);
    this.textures.clear();
    this.batches = [];
    this.frame = undefined;
  }

  draw(yaw: number, pitch: number, zoom: number, spread: number, inspected?: PartId) {
    if (!this.canvas.width || !this.canvas.height) return;
    this.frame = {matrix: cameraMatrix(yaw, pitch, zoom, this.canvas.width / this.canvas.height, spread), spread, inspected};
    this.render(this.frame);
  }

  pick(x: number, y: number): PartId | undefined {
    if (!this.frame || this.frame.spread < .98 || !this.batches.length) return;
    const gl = this.gl;
    const {width, height} = this.canvas;
    const pixel = new Uint8Array(4);
    this.render(this.frame, true);
    gl.readPixels(Math.floor(x * width), height - 1 - Math.floor(y * height), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    this.render(this.frame);
    const code = Math.round(pixel[0] / 32);
    if (Math.abs(code * 32 - pixel[0]) < 6) return partIds[code - 1];
  }

  private render({matrix, spread, inspected}: Frame, picking = false) {
    const gl = this.gl;
    const {camera, offset, textured, emissive, baseColor, highlight, partCode} = this.uniforms;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(camera, false, matrix);

    for (const batch of this.batches) {
      const [x, y, z] = parts[batch.part].offset;
      const material = batch.material;
      gl.uniform3f(offset, x * spread, y * spread, z * spread);
      gl.uniform1f(partCode, picking ? (partIds.indexOf(batch.part) + 1) * 32 / 255 : 0);
      gl.uniform1f(highlight, !inspected ? 0 : batch.part === inspected ? 1 : -0.57);
      gl.uniform1i(emissive, Number(material.emissive));
      gl.uniform1i(textured, Number(Boolean(material.texture)));
      gl.uniform3fv(baseColor, material.color);
      if (material.texture) gl.bindTexture(gl.TEXTURE_2D, this.textures.get(material.texture) ?? null);
      gl.drawArrays(gl.TRIANGLES, batch.first, batch.count);
    }
  }
}
