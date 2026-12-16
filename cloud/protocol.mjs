const codePattern = /^[A-HJ-NP-Z2-9]{4}$/;
const capacity = 4;
const startDelay = 3000;
const roomRetention = 5 * 60 * 1000;
const expeditionSeed = 620417;
const modes = ['beginner', 'pro'];
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function roomCode(random = globalThis.crypto) {
  const bytes = random.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, value => alphabet[value & 31]).join('');
}

const outfitLimits = { coat: 5, helmet: 5, skis: 5, pack: 5, coatPattern: 4, skiPattern: 4 };
const valueIn = (value, min, max, fallback) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;

function safeOutfit(outfit) {
  return Object.fromEntries(Object.entries(outfitLimits).map(([field, count]) => {
    const index = outfit?.[field];
    return [field, Number.isInteger(index) && index >= 0 && index < count ? index : 0];
  }));
}

function safePose({ time, position, yaw, lean, normal, animation, jet }, id) {
  if (!Number.isSafeInteger(time) || time < 0 || !Array.isArray(position) || position.length !== 3 ||
      !position.every(value => Number.isFinite(value) && Math.abs(value) <= 2e7) ||
      !Number.isFinite(yaw) || !Number.isFinite(lean)) return null;
  const [edge, crouch, tuck, air, fore] = Array.isArray(animation) ? animation : [];
  const unit = Array.isArray(normal) && normal.length === 3 && normal.every(Number.isFinite) && normal[1] > 0.05 && Math.hypot(...normal);
  const safeLean = valueIn(lean, -1.5, 1.5, 0);
  return {
    type: 'pose', id, time, position,
    yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)),
    lean: safeLean,
    normal: unit > 0.5 && unit < 1.5 ? normal.map(value => value / unit) : [0, 1, 0],
    animation: [
      valueIn(edge, -1.5, 1.5, safeLean), valueIn(crouch, 0, 1, 0.26), valueIn(tuck, 0, 1, 0),
      valueIn(air, 0, 1, 0), valueIn(fore, -1, 1, 0),
    ],
    jet: valueIn(jet, 0, 1, 0),
  };
}

export { codePattern, capacity, startDelay, roomRetention, expeditionSeed, modes, roomCode, safeOutfit, safePose };
