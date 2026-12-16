// Exercise the real clipmap update logic and record the heights sent to the GPU.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HREF_SLOPE = 0.36;
const Course = {
  height: (x, z) => 0.001 * x + 0.05 * z,
  treeDensity: () => 0,
  mountain: () => 0,
};
const globals = {
  Course, HREF_SLOPE, Par: { jobs: {} }, SL: {},
  SnowLook: { uniformNames: () => ({}) }, SNOW_VS_SSL: '', SNOW_SSL: '',
  toHalf: () => 0, clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
};
const source = fs.readFileSync(path.join(__dirname, '../src/04_terrain.js'), 'utf8');
const Terrain = vm.compileFunction(source + '\nreturn Terrain;', Object.keys(globals))(...Object.values(globals));
const N = Terrain.N;
Terrain.init({
  texture: ({ w, h, format }) => format === 'r32f' ? new Float32Array(w * h) : null,
  buffer() {},
  pipeline() {},
  updateTexture(texture, x, y, w, h, data) {
    if (!texture) return;
    for (let row = 0; row < h; row++) {
      texture.set(data.subarray(row * w, (row + 1) * w), (y + row) * N + x);
    }
  },
});

function checkHeights(level, min, max) {
  for (let dz = min; dz <= max; dz++) for (let dx = min; dx <= max; dx++) {
    const gx = level.cx + dx, gz = level.cz + dz;
    const x = gx * level.cell, z = gz * level.cell;
    const index = (gz & (N - 1)) * N + (gx & (N - 1));
    const height = Math.fround(Course.height(x, z) - HREF_SLOPE * z);
    const cpu = level.H[index], gpu = level.hTex[index];
    if (cpu !== height || gpu !== height) {
      assert.fail(`stale height at level ${level.l}, (${x}, ${z}): expected ${height}, CPU ${cpu}, GPU ${gpu}`);
    }
  }
}
function scroll(trajectory) {
  Terrain.update(...trajectory(0), true);
  let queued = false;
  for (let frame = 1; frame <= 225; frame++) {
    Terrain.update(...trajectory(frame));
    queued ||= Terrain.queue.length > 0;
    for (const level of Terrain.levels) checkHeights(level, -Terrain.G / 2, Terrain.G / 2);
  }
  assert(queued, 'ordinary scrolling still spreads work across frames');
  while (Terrain.queue.length) Terrain.update(...trajectory(225));
  for (const level of Terrain.levels) checkHeights(level, -N / 2, N / 2 - 1);
}

// Downhill, with occasional brief uphill movements while edge rows are pending.
scroll(i => [Math.asin(Math.sin(i / 10)) * 18, -2 * i + (i % 57 === 1 ? 3.5 : 0)]);
// Keep moving downhill while reversing across the slope.
scroll(i => [Math.asin(Math.sin(i / 2.1)) * 3, -2 * i]);
console.log('terrain clipmap: visible and queued heights match the course after camera reversals');
