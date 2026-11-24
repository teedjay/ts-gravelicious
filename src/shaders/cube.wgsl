struct Uniforms {
  mvp: mat4x4f,
  model: mat4x4f,
  params: vec4f, // x: time, y: pulse
}

@group(0) @binding(0) var<uniform> u: Uniforms;

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f,
  @location(1) color: vec3f,
}

@vertex
fn vertexMain(
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
) -> Varyings {
  let scale = 1.0 + 0.15 * u.params.y;
  var out: Varyings;
  out.position = u.mvp * vec4f(position * scale, 1.0);
  out.normal = (u.model * vec4f(normal, 0.0)).xyz;
  out.color = color;
  return out;
}

@fragment
fn fragmentMain(in: Varyings) -> @location(0) vec4f {
  let phase = in.color + u.params.x * 0.1 + vec3f(0.0, 0.33, 0.67);
  let base = 0.5 + 0.5 * cos(6.28318 * phase);
  let light = max(dot(normalize(in.normal), normalize(vec3f(0.4, 0.7, 0.8))), 0.0);
  return vec4f(base * (0.35 + 0.65 * light) + 0.3 * u.params.y, 1.0);
}
