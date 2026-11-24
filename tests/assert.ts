export function assert(
  condition: boolean,
  message = "Assertion failed",
): asserts condition {
  if (!condition) throw new Error(message);
}

export function assertNear(
  actual: number,
  expected: number,
  epsilon = 1e-5,
): void {
  assert(
    Math.abs(actual - expected) <= epsilon,
    `Expected ${expected}, got ${actual}`,
  );
}
