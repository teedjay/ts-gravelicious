// Column-major 4x4 matrices with WebGPU clip space (z in 0..1).
// Every function writes to `out`, so that frames allocate nothing.
import type { Camera, Pose } from "../contracts.ts";

export type Mat4 = Float32Array<ArrayBuffer>;

/** `out` must not be `a` or `b`. */
export function multiply(out: Mat4, a: Mat4, b: Mat4): void {
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row]! * b[column * 4 + k]!;
      out[column * 4 + row] = sum;
    }
  }
}

export function perspective(
  out: Mat4,
  fovY: number,
  aspect: number,
  near: number,
  far: number,
): void {
  // Portrait windows keep the horizontal view instead of cropping the sides.
  const f = Math.min(1, aspect) / Math.tan(fovY / 2);
  const depth = far / (near - far);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = depth;
  out[11] = -1;
  out[14] = near * depth;
}

/** World to view space. Positive roll turns the camera counter-clockwise. */
export function view(out: Mat4, c: Camera): void {
  let fx = c.targetX - c.x, fy = c.targetY - c.y, fz = c.targetZ - c.z;
  const length = Math.hypot(fx, fy, fz);
  fx /= length;
  fy /= length;
  fz /= length;
  const flat = Math.hypot(fx, fz);
  // right = forward x up, up = right x forward
  const rx = -fz / flat, rz = fx / flat;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const cos = Math.cos(c.roll), sin = Math.sin(c.roll);
  const sx = rx * cos + ux * sin, sy = uy * sin, sz = rz * cos + uz * sin;
  const tx = ux * cos - rx * sin, ty = uy * cos, tz = uz * cos - rz * sin;
  out[0] = sx;
  out[1] = tx;
  out[2] = -fx;
  out[3] = 0;
  out[4] = sy;
  out[5] = ty;
  out[6] = -fy;
  out[7] = 0;
  out[8] = sz;
  out[9] = tz;
  out[10] = -fz;
  out[11] = 0;
  out[12] = -(sx * c.x + sy * c.y + sz * c.z);
  out[13] = -(tx * c.x + ty * c.y + tz * c.z);
  out[14] = fx * c.x + fy * c.y + fz * c.z;
  out[15] = 1;
}

/** translate * yaw * pitch * roll * offset * turn * spin * tilt * scale */
export function model(out: Mat4, q: Pose): void {
  const cy = Math.cos(q.yaw), sy = Math.sin(q.yaw);
  const cp = Math.cos(q.pitch), sp = Math.sin(q.pitch);
  const cr = Math.cos(q.roll), sr = Math.sin(q.roll);
  const cs = Math.cos(q.spin), ss = Math.sin(q.spin);
  // Columns of yaw * pitch * roll
  const ax = cy * cr + sy * sp * sr, ay = cp * sr, az = -sy * cr + cy * sp * sr;
  const bx = -cy * sr + sy * sp * cr, by = cp * cr;
  const bz = sy * sr + cy * sp * cr;
  const cx = sy * cp, cY = -sp, cz = cy * cp;
  // Columns after the turn, and then after the spin
  const cu = Math.cos(q.turn), su = Math.sin(q.turn);
  const ex = ax * cu - cx * su, ey = ay * cu - cY * su, ez = az * cu - cz * su;
  const fx = cx * cu + ax * su, fy = cY * cu + ay * su, fz = cz * cu + az * su;
  const dx = bx * cs + fx * ss, dy = by * cs + fy * ss, dz = bz * cs + fz * ss;
  const ct = Math.cos(q.tilt) * q.scale, st = Math.sin(q.tilt) * q.scale;
  out[0] = ex * ct + dx * st;
  out[1] = ey * ct + dy * st;
  out[2] = ez * ct + dz * st;
  out[3] = 0;
  out[4] = dx * ct - ex * st;
  out[5] = dy * ct - ey * st;
  out[6] = dz * ct - ez * st;
  out[7] = 0;
  out[8] = (fx * cs - bx * ss) * q.scale;
  out[9] = (fy * cs - by * ss) * q.scale;
  out[10] = (fz * cs - bz * ss) * q.scale;
  out[11] = 0;
  out[12] = q.x + ax * q.offsetX + bx * q.offsetY + cx * q.offsetZ;
  out[13] = q.y + ay * q.offsetX + by * q.offsetY + cY * q.offsetZ;
  out[14] = q.z + az * q.offsetX + bz * q.offsetY + cz * q.offsetZ;
  out[15] = 1;
}
