struct Uniforms {
  viewProjection: mat4x4f,
  model: mat4x4f,
  eye: vec4f, // xyz: camera position
}

@group(0) @binding(0) var<uniform> u: Uniforms;

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f,
  @location(1) color: vec3f,
  @location(2) local: vec3f,
  @location(3) world: vec3f,
}

@vertex
fn vertexMain(
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
) -> Varyings {
  let world = u.model * vec4f(position, 1.0);
  var out: Varyings;
  out.position = u.viewProjection * world;
  out.normal = (u.model * vec4f(normal, 0.0)).xyz;
  out.color = color;
  out.local = position;
  out.world = world.xyz;
  return out;
}

@fragment
fn fragmentMain(in: Varyings) -> @location(0) vec4f {
  let distance = length(in.world - u.eye.xyz);
  let light = dot(normalize(in.normal), normalize(vec3f(0.5, 0.75, 0.35)));
  let band = select(select(0.62, 0.82, light > 0.15), 1.0, light > 0.55);

  // Blocky patches on the ground make speed visible; they fade before they shimmer.
  let cell = floor(in.local.xz * 1.6);
  let noise = fract(sin(dot(cell, vec2f(12.9898, 78.233))) * 43758.5453);
  let patches = (noise - 0.5) * 0.14 * (1.0 - smoothstep(15.0, 70.0, distance));

  let fog = 1.0 - exp(-distance * 0.0035);
  let color = in.color * (band + patches);
  return vec4f(mix(color, vec3f(0.7, 0.84, 0.93), fog), 1.0);
}
