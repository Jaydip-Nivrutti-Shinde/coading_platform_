const COOLDOWN_MS = 72 * 60 * 60 * 1000;

function cooldownFrom(rejectedAt, now = Date.now()) {
  if (!rejectedAt) return null;
  const availableAt = new Date(rejectedAt).getTime() + COOLDOWN_MS;
  if (!Number.isFinite(availableAt)) return null;
  const remainingMs = Math.max(0, availableAt - now);
  return { availableAt: new Date(availableAt), remainingMs };
}

module.exports = { COOLDOWN_MS, cooldownFrom };
