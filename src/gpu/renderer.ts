import { FLOATS_PER_VERTEX, type Mesh, type Renderer } from "../contracts.ts";
import shader from "../shaders/world.wgsl" with { type: "text" };
import { type Mat4, model, multiply, perspective, view } from "./matrix.ts";

const UNIFORM_FLOATS = 52; // viewProjection and model (16 each), 5 vectors
const UNIFORM_STRIDE = 256; // minimum offset alignment
const SAMPLES = 4;
const DEPTH_FORMAT = "depth24plus";

export async function createRenderer(
  canvas: HTMLCanvasElement,
  meshes: readonly Mesh[],
  onError: (message: string) => void,
  onTop = 0, // the last meshes are drawn over the scene, like titles
): Promise<Renderer> {
  // Typed as always present, but missing in unsupported browsers.
  const gpu = navigator.gpu as GPU | undefined;
  if (!gpu) {
    throw new Error(
      "WebGPU is not available. Please use a current version of Chrome or Safari.",
    );
  }
  const adapter = await gpu.requestAdapter();
  if (!adapter) throw new Error("WebGPU found no compatible graphics adapter.");
  const device = await adapter.requestDevice();
  device.lost.then((info) =>
    onError(`The GPU connection was lost. Please reload. ${info.message}`)
  );
  device.addEventListener("uncapturederror", (event) => {
    onError(
      `WebGPU error: ${(event as GPUUncapturedErrorEvent).error.message}`,
    );
  });

  const context = canvas.getContext("webgpu") as GPUCanvasContext | null;
  if (!context) throw new Error("Could not create a WebGPU canvas.");
  const format = gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "opaque" });

  const module = device.createShaderModule({ code: shader });
  const bindGroupLayout = device.createBindGroupLayout({
    entries: [{
      binding: 0,
      visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
      buffer: {},
    }],
  });
  const layout = device.createPipelineLayout({
    bindGroupLayouts: [bindGroupLayout],
  });
  const skyPipeline = await device.createRenderPipelineAsync({
    layout,
    vertex: { module, entryPoint: "skyVertex" },
    fragment: { module, entryPoint: "skyFragment", targets: [{ format }] },
    depthStencil: {
      format: DEPTH_FORMAT,
      depthWriteEnabled: false,
      depthCompare: "less-equal",
    },
    multisample: { count: SAMPLES },
  });
  const pipeline = await device.createRenderPipelineAsync({
    layout,
    vertex: {
      module,
      entryPoint: "vertexMain",
      buffers: [{
        arrayStride: FLOATS_PER_VERTEX * 4,
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32x3" },
          { shaderLocation: 2, offset: 24, format: "float32x3" },
          { shaderLocation: 3, offset: 36, format: "float32" },
        ],
      }],
    },
    fragment: { module, entryPoint: "fragmentMain", targets: [{ format }] },
    primitive: { topology: "triangle-list", cullMode: "back" },
    depthStencil: {
      format: DEPTH_FORMAT,
      depthWriteEnabled: true,
      depthCompare: "less",
    },
    multisample: { count: SAMPLES },
  });

  const uniforms = new Float32Array(UNIFORM_STRIDE / 4 * meshes.length);
  const uniformBuffer = device.createBuffer({
    size: uniforms.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  function upload(data: Mesh["vertices"] | Mesh["indices"], usage: number) {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  }

  const uploadMesh = (mesh: Mesh) => ({
    vertices: upload(mesh.vertices, GPUBufferUsage.VERTEX),
    indices: upload(mesh.indices, GPUBufferUsage.INDEX),
    count: mesh.indices.length,
  });

  const objects = meshes.map((mesh, i) => {
    const offset = i * UNIFORM_STRIDE;
    return {
      geometry: uploadMesh(mesh),
      uniforms: uniforms.subarray(offset / 4, offset / 4 + UNIFORM_FLOATS),
      model: uniforms.subarray(offset / 4 + 16, offset / 4 + 32),
      bindGroup: device.createBindGroup({
        layout: bindGroupLayout,
        entries: [{
          binding: 0,
          resource: {
            buffer: uniformBuffer,
            offset,
            size: UNIFORM_FLOATS * 4,
          },
        }],
      }),
    };
  });

  const projectionMatrix: Mat4 = new Float32Array(16);
  const viewMatrix: Mat4 = new Float32Array(16);
  const viewProjection: Mat4 = new Float32Array(16);

  let color: GPUTexture | undefined;
  let depth: GPUTexture | undefined;

  function createTarget(textureFormat: GPUTextureFormat): GPUTexture {
    return device.createTexture({
      size: [canvas.width, canvas.height],
      format: textureFormat,
      sampleCount: SAMPLES,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  }

  function resizeTargets(): { color: GPUTexture; depth: GPUTexture } {
    const limit = device.limits.maxTextureDimension2D;
    const pixels = (size: number) =>
      Math.max(1, Math.min(limit, Math.round(size * devicePixelRatio)));
    const width = pixels(canvas.clientWidth);
    const height = pixels(canvas.clientHeight);
    if (
      !color || !depth || canvas.width !== width || canvas.height !== height
    ) {
      canvas.width = width;
      canvas.height = height;
      color?.destroy();
      depth?.destroy();
      color = createTarget(format);
      depth = createTarget(DEPTH_FORMAT);
    }
    return { color, depth };
  }

  return {
    project(x, y, z) {
      const m = viewProjection;
      const w = m[3]! * x + m[7]! * y + m[11]! * z + m[15]!;
      if (w <= 0.01) return undefined; // behind the camera
      const cx = (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!) / w;
      const cy = (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!) / w;
      return [
        (cx + 1) / 2 * canvas.clientWidth,
        (1 - cy) / 2 * canvas.clientHeight,
      ];
    },
    setMesh(index, mesh) {
      const object = objects[index]!;
      object.geometry.vertices.destroy();
      object.geometry.indices.destroy();
      object.geometry = uploadMesh(mesh);
    },
    render(state) {
      const targets = resizeTargets();
      const { camera, poses } = state;
      const aspect = canvas.width / canvas.height;
      perspective(projectionMatrix, camera.fovY, aspect, 0.3, 1500);
      view(viewMatrix, camera);
      multiply(viewProjection, projectionMatrix, viewMatrix);
      const winter = state.theme === "winter" ? 1 : 0;
      const spring = state.theme === "spring" ? 1 : 0;
      const autumn = state.theme === "autumn" ? 1 : 0;
      for (let i = 0; i < objects.length; i++) {
        const object = objects[i]!;
        object.uniforms.set(viewProjection, 0);
        model(object.model, poses[i]!);
        object.uniforms[32] = camera.x;
        object.uniforms[33] = camera.y;
        object.uniforms[34] = camera.z;
        object.uniforms[35] = state.shade;
        object.uniforms[39] = winter; // right.w
        object.uniforms[43] = poses[i]!.glow ?? 0; // up.w
        object.uniforms[47] = state.time; // every mesh animates, not just the world
        object.uniforms[48] = spring; // extra.x
        object.uniforms[49] = autumn; // extra.y
      }
      // The sky draws with the first object's uniforms. The rows of the view
      // matrix are the camera's axes.
      const sky = objects[0]!.uniforms;
      for (let axis = 0; axis < 3; axis++) {
        sky[36 + axis] = viewMatrix[axis * 4]! / projectionMatrix[0]!;
        sky[40 + axis] = viewMatrix[axis * 4 + 1]! / projectionMatrix[5]!;
        sky[44 + axis] = -viewMatrix[axis * 4 + 2]!;
      }
      sky[47] = state.time;
      device.queue.writeBuffer(uniformBuffer, 0, uniforms);

      const encoder = device.createCommandEncoder();
      const scene = objects.length - onTop;
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: targets.color.createView(),
          clearValue: { r: 0.7, g: 0.84, b: 0.93, a: 1 },
          loadOp: "clear",
          storeOp: "store", // kept for the pass on top
        }],
        depthStencilAttachment: {
          view: targets.depth.createView(),
          depthClearValue: 1,
          depthLoadOp: "clear",
          depthStoreOp: "discard",
        },
      });
      const draw = (target: GPURenderPassEncoder, from: number, to: number) => {
        for (let i = from; i < to; i++) {
          const object = objects[i]!;
          target.setBindGroup(0, object.bindGroup);
          target.setVertexBuffer(0, object.geometry.vertices);
          target.setIndexBuffer(object.geometry.indices, "uint32");
          target.drawIndexed(object.geometry.count);
        }
      };
      pass.setPipeline(pipeline);
      draw(pass, 0, scene);
      pass.setPipeline(skyPipeline);
      pass.setBindGroup(0, objects[0]!.bindGroup);
      pass.draw(3);
      pass.end();
      // On top: with a fresh depth buffer, so nothing in the scene hides them.
      const top = encoder.beginRenderPass({
        colorAttachments: [{
          view: targets.color.createView(),
          resolveTarget: context.getCurrentTexture().createView(),
          loadOp: "load",
          storeOp: "discard",
        }],
        depthStencilAttachment: {
          view: targets.depth.createView(),
          depthClearValue: 1,
          depthLoadOp: "clear",
          depthStoreOp: "discard",
        },
      });
      top.setPipeline(pipeline);
      draw(top, scene, objects.length);
      top.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
