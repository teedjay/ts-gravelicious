struct Uniforms {
  viewProjection: mat4x4f,
  model: mat4x4f,
  eye: vec4f, // xyz: camera position, w: forest shade 0..1
  right: vec4f, // xyz: screen right, scaled by the half width of the view; w: winter 0..1
  up: vec4f, // xyz: screen up, scaled by the half height of the view; w: warning glow 0..1
  forward: vec4f, // xyz: view direction, w: time in seconds
  extra: vec4f, // x: spring 0..1, y: autumn 0..1, zw: unused
}

@group(0) @binding(0) var<uniform> u: Uniforms;

const HORIZON = vec3f(0.74, 0.9, 1.0);
const ZENITH = vec3f(0.1, 0.5, 0.96);
// Winter: a pale, hazy horizon under a cold, washed-out blue.
const WINTER_HORIZON = vec3f(0.88, 0.93, 1.0);
const WINTER_ZENITH = vec3f(0.36, 0.58, 0.86);
// Spring: a creamy pink horizon under a soft, pale blue.
const SPRING_HORIZON = vec3f(1.0, 0.87, 0.85);
const SPRING_ZENITH = vec3f(0.5, 0.72, 0.94);
// Autumn: a golden horizon under a warm, soft blue.
const AUTUMN_HORIZON = vec3f(1.0, 0.85, 0.6);
const AUTUMN_ZENITH = vec3f(0.48, 0.66, 0.88);

const WARNING = vec3f(1.0, 0.1, 0.05);

fn winter() -> f32 { return u.right.w; }
fn spring() -> f32 { return u.extra.x; }
fn autumn() -> f32 { return u.extra.y; }
fn horizon() -> vec3f {
  return mix(mix(mix(HORIZON, WINTER_HORIZON, winter()), SPRING_HORIZON, spring()), AUTUMN_HORIZON, autumn());
}

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) normal: vec3f,
  @location(1) color: vec3f,
  @location(2) local: vec3f,
  @location(3) world: vec3f,
}

fn hash(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(12.9898, 78.233))) * 43758.5453);
}

fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2f(1.0, 0.0)), s.x),
    mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), s.x),
    s.y,
  );
}

// Moves one vertex; packMotion in contracts.ts defines the number.
fn offset(motion: f32) -> vec3f {
  if (motion < 64.0) { return vec3f(0.0); }
  let kind = floor(motion / 64.0);
  let size = (floor(motion) - kind * 64.0) / 63.0;
  let phase = fract(motion) * 6.28318;
  let t = u.forward.w;
  let jump = 0.28 * abs(sin(t * 5.5 + phase));
  if (kind == 1.0) { return vec3f(0.0, jump, 0.0); }
  if (kind == 2.0) {
    // The wave runs outward, as the size grows away from the pole.
    let wave = sin(t * 8.0 + phase - size * 9.0);
    return vec3f(0.0, 0.25 * size * wave, size * wave);
  }
  if (kind == 3.0) { return vec3f(0.0, jump, size * sin(t * 11.0 + phase)); }
  if (kind == 5.0) { return vec3f(0.0, size * sin(t * 14.0 + phase), 0.0); }
  return vec3f(0.0, 0.0, size * sin(t * 13.0 + phase));
}

@vertex
fn vertexMain(
  @location(0) position: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) motion: f32,
) -> Varyings {
  let world = u.model * vec4f(position + offset(motion), 1.0);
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
  let shade = u.eye.w;
  let light = dot(normalize(in.normal), normalize(vec3f(0.5, 0.8, 0.2)));
  // Cool shadows and warm light keep the shadows colorful.
  let dark = mix(vec3f(0.5, 0.58, 0.8), vec3f(0.56, 0.66, 0.92), winter());
  let half = vec3f(0.8, 0.84, 0.92);
  // Low winter sun: the light turns colder, the shadows bluer.
  // Autumn: a low golden sun.
  let bright = mix(mix(vec3f(1.1, 1.06, 0.96), vec3f(1.06, 1.06, 1.08), winter()), vec3f(1.16, 1.02, 0.84), autumn());
  let band = select(select(dark, half, light > 0.15), bright, light > 0.55);

  // Blocky patches on the ground make speed visible; they fade before they shimmer.
  let near = 1.0 - smoothstep(15.0, 70.0, distance);
  let patches = (hash(floor(in.local.xz * 1.6)) - 0.5) * 0.14 * near;

  // Deep forest: dim and bluish, with sunny flecks on what faces up.
  let fleck = step(0.66, noise(in.world.xz * 0.45)) * step(0.5, light);
  let forest = mix(vec3f(1.0), mix(vec3f(0.46, 0.58, 0.62), vec3f(1.15, 1.08, 0.8), fleck), shade);

  let fog = 1.0 - exp(-distance * (0.0022 + 0.006 * shade));
  let deep = mix(mix(mix(vec3f(0.2, 0.42, 0.42), vec3f(0.6, 0.7, 0.8), winter()), vec3f(0.42, 0.55, 0.46), spring()),
    vec3f(0.4, 0.36, 0.22), autumn());
  // Spring haze: the pink horizon with a touch of young green. Autumn haze: amber.
  let haze = mix(mix(horizon(), vec3f(0.84, 0.9, 0.78), 0.3 * spring()), vec3f(0.96, 0.7, 0.42), 0.3 * autumn());
  let fogColor = mix(haze, deep, shade * 0.8);
  // A part in danger flashes a hot warning red that ignores the shade.
  let color = mix(in.color * (band + patches) * forest, WARNING, u.up.w);
  return vec4f(mix(color, fogColor, fog), 1.0);
}

struct Sky {
  @builtin(position) position: vec4f,
  @location(0) ray: vec3f,
}

// One triangle that covers the screen at the far plane.
@vertex
fn skyVertex(@builtin(vertex_index) index: u32) -> Sky {
  let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u)) * 2.0 - 1.0;
  var out: Sky;
  out.position = vec4f(corner, 1.0, 1.0);
  out.ray = u.forward.xyz + corner.x * u.right.xyz + corner.y * u.up.xyz;
  return out;
}

// Mountain skyline: height at an azimuth.
fn ridge(azimuth: f32, scale: f32, seed: f32) -> f32 {
  let a = azimuth * scale;
  return noise(vec2f(a, seed)) + 0.5 * noise(vec2f(a * 2.7, seed + 5.0))
    + 0.2 * noise(vec2f(a * 7.0, seed + 9.0));
}

@fragment
fn skyFragment(in: Sky) -> @location(0) vec4f {
  let ray = normalize(in.ray);
  let zenith = mix(mix(mix(ZENITH, WINTER_ZENITH, winter()), SPRING_ZENITH, spring()), AUTUMN_ZENITH, autumn());
  var color = mix(horizon(), zenith, smoothstep(0.0, 0.55, ray.y));

  // Sun with a flat glow
  let sun = dot(ray, normalize(vec3f(0.4, 0.42, -0.85)));
  color += vec3f(0.2, 0.16, 0.04) * step(0.975, sun);
  color = mix(color, vec3f(1.0, 0.93, 0.45), step(0.992, sun));

  // Puffy clouds in two flat tones
  if (ray.y > 0.02) {
    let p = ray.xz / (ray.y + 0.22) * 1.7 + vec2f(u.forward.w * 0.012, 0.0);
    let puff = noise(p * 1.3) + 0.5 * noise(p * 3.1) + 0.25 * noise(p * 6.7);
    let cover = smoothstep(0.02, 0.08, ray.y);
    color = mix(color, vec3f(0.86, 0.92, 1.0), cover * smoothstep(1.02, 1.04, puff));
    color = mix(color, vec3f(1.0), cover * smoothstep(1.12, 1.14, puff));
  }

  // Two layers of blue mountains; the far one has snow. The azimuth wraps behind the rider.
  let azimuth = atan2(ray.x, -ray.z);
  // Spring: a lone volcano far behind the ridges, concave flanks under a flat top,
  // lit and shaded halves and a ragged snow cap, all faded into the haze.
  if (spring() > 0.0) {
    let d = azimuth - 0.45;
    let cone = min(0.24 * pow(max(1.0 - abs(d) / 0.9, 0.0), 2.0), 0.2) - 0.03;
    if (ray.y < cone) {
      let rock = select(vec3f(0.56, 0.58, 0.8), vec3f(0.66, 0.68, 0.88), d > 0.0);
      let ice = select(vec3f(0.86, 0.88, 1.0), vec3f(1.0, 0.98, 1.0), d > 0.0);
      let cap = step(0.1 + 0.025 * noise(vec2f(azimuth * 60.0, 4.0)), ray.y);
      color = mix(color, mix(mix(rock, ice, cap), SPRING_HORIZON, 0.35), spring());
    }
  }
  // In spring the far ridges sink so the volcano stands clear; in autumn, the hills of Provence.
  let far = ridge(azimuth, 4.0, 3.0) * mix(mix(0.13, 0.08, spring()), 0.06, autumn()) - 0.03;
  if (ray.y < far) {
    let snow = step(0.075 + 0.03 * noise(vec2f(azimuth * 30.0, 1.0)), ray.y);
    color = mix(vec3f(0.5, 0.68, 0.9), vec3f(0.97, 0.99, 1.0), snow);
  }
  // Autumn: soft rolling hills of Provence, faded into the haze, dotted with dark cypress spikes.
  if (autumn() > 0.0) {
    let hill = 0.06 * noise(vec2f(azimuth * 5.0, 21.0)) + 0.02 * noise(vec2f(azimuth * 11.0, 23.0)) - 0.01;
    let cell = floor(azimuth * 60.0);
    let x = abs(fract(azimuth * 60.0) - 0.5) * 4.0;
    let tall = select(0.0, 0.015 + 0.025 * hash(vec2f(cell, 7.0)), hash(vec2f(cell, 3.0)) > 0.62);
    if (ray.y < hill) {
      let slope = mix(vec3f(0.78, 0.66, 0.38), vec3f(0.62, 0.56, 0.32), smoothstep(hill - 0.04, hill, ray.y));
      color = mix(color, mix(slope, AUTUMN_HORIZON, 0.35), autumn());
    } else if (ray.y < hill + tall * (1.0 - x)) {
      color = mix(color, mix(vec3f(0.18, 0.24, 0.14), AUTUMN_HORIZON, 0.25), autumn());
    }
  }
  // In autumn the near ridges sink and turn olive.
  let near = ridge(azimuth, 6.0, 17.0) * mix(0.075, 0.045, autumn()) - 0.03;
  if (ray.y < near) {
    // In winter the near hills are white too, with blue shadows low down.
    let frost = mix(vec3f(0.62, 0.74, 0.9), vec3f(0.93, 0.96, 1.0), smoothstep(near - 0.04, near, ray.y));
    color = mix(mix(vec3f(0.42, 0.66, 0.78), frost, winter()), vec3f(0.5, 0.5, 0.3), autumn());
  }
  let haze = 1.0 - smoothstep(-0.3, 0.02, ray.y);
  color = mix(color, horizon(), haze);
  return vec4f(mix(color, color * vec3f(0.72, 0.86, 0.9), u.eye.w * 0.6), 1.0);
}
