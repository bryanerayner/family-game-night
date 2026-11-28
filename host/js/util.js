/** Small helpers with no DOM and no catalog knowledge. */

export function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

/** Python 3 round-half-to-even. game_duration_s depends on this. */
export function pyRound(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const sign = n < 0 ? -1 : 1;
  const abs = Math.abs(n);
  const floor = Math.floor(abs);
  const frac = abs - floor;
  if (Math.abs(frac - 0.5) < 1e-8) {
    return sign * (floor % 2 === 0 ? floor : floor + 1);
  }
  return sign * Math.round(abs);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function formatClock(ms) {
  const sign = ms < 0 ? "−" : "";
  const abs = Math.abs(ms);
  const total = ms < 0 ? Math.floor(abs / 1000) : Math.ceil(abs / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const body = hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
  return sign + body;
}

export function formatMinutes(seconds) {
  const minutes = Math.max(0, Math.round(Number(seconds) / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function formatQty(measure) {
  if (!measure || !Number.isFinite(Number(measure.value))) return "";
  const n = Number(measure.value);
  const text = Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
  if (!measure.unit || measure.unit === "count") return text;
  return `${text} ${measure.unit}`;
}

export function timerSnapshot(timer, now = Date.now()) {
  const extra = timer.running && timer.startedAt ? Math.max(0, now - timer.startedAt) : 0;
  const elapsed = timer.accumulatedMs + extra;
  return { elapsed, remaining: timer.durationMs - elapsed };
}

export function freshTimer(playSeconds) {
  const seconds = Number(playSeconds) > 0 ? Number(playSeconds) : 180;
  return {
    mode: "countdown",
    running: false,
    startedAt: null,
    accumulatedMs: 0,
    durationMs: Math.round(seconds * 1000),
  };
}
