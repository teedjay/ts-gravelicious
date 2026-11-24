import { FLOATS_PER_VERTEX, type Mesh, type Renderer } from "../contracts.ts";
import shader from "../shaders/cube.wgsl" with { type: "text" };
import {
  multiply,
  perspective,
  rotationX,
  rotationY,
  translation,
} from "./matrix.ts";

const UNIFORM_FLOATS = 36; // mvp (16) + model (16) + time, pulse, padding (4)
const SAMPLES = 4;
const DEPTH_FORMAT = "depth24plus";

export async function createRenderer(
  canvas: HTMLCanvasElement,
  mesh: Mesh,
  onError: (message: string) => void,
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
  const pipeline = await device.createRenderPipelineAsync({
    layout: "auto",
    vertex: {
      module,
      entryPoint: "vertexMain",
      buffers: [{
        arrayStride: FLOATS_PER_VERTEX * 4,
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32x3" },
          { shaderLocation: 2, offset: 24, format: "float32x3" },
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

  const vertexBuffer = device.createBuffer({
    size: mesh.vertices.byteLength,
    usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(vertexBuffer, 0, mesh.vertices);
  const indexBuffer = device.createBuffer({
    size: mesh.indices.byteLength,
    usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(indexBuffer, 0, mesh.indices);

  const uniforms = new Float32Array(UNIFORM_FLOATS);
  const uniformBuffer = device.createBuffer({
    size: uniforms.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
  });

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
    render(state) {
      const targets = resizeTargets();
      const model = multiply(rotationY(state.angleY), rotationX(state.angleX));
      const view = translation(0, 0, -5);
      const projection = perspective(
        Math.PI / 4,
        canvas.width / canvas.height,
        0.1,
        100,
      );
      uniforms.set(multiply(projection, multiply(view, model)), 0);
      uniforms.set(model, 16);
      uniforms[32] = state.time;
      uniforms[33] = state.pulse;
      device.queue.writeBuffer(uniformBuffer, 0, uniforms);

      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [{
          view: targets.color.createView(),
          resolveTarget: context.getCurrentTexture().createView(),
          clearValue: { r: 0.02, g: 0.02, b: 0.06, a: 1 },
          loadOp: "clear",
          storeOp: "discard",
        }],
        depthStencilAttachment: {
          view: targets.depth.createView(),
          depthClearValue: 1,
          depthLoadOp: "clear",
          depthStoreOp: "discard",
        },
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.setVertexBuffer(0, vertexBuffer);
      pass.setIndexBuffer(indexBuffer, "uint16");
      pass.drawIndexed(mesh.indices.length);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
