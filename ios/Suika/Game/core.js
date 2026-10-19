export const FRUITS = {
  watermelon: { name: '西瓜', radius: .69, scale: [1.12, 1, 1], juice: '#f94b62', color: 0xf94b62, points: 10, mass: 1.25 },
  orange: { name: '橙子', radius: .49, scale: [1, 1, 1], juice: '#ffb235', color: 0xffb235, points: 10, mass: .85 },
  kiwi: { name: '猕猴桃', radius: .46, scale: [1, 1.13, 1], juice: '#b9dc53', color: 0xb9dc53, points: 10, mass: .75 },
};
export function segmentDistanceSquared(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return (p.x - a.x - dx * t) ** 2 + (p.y - a.y - dy * t) ** 2;
}
// Relative motion catches both a fast blade and a fast moving fruit between samples.
export function sweptHit(a, b, oldCenter, center, radius) {
  return segmentDistanceSquared({ x: a.x - oldCenter.x, y: a.y - oldCenter.y }, { x: b.x - center.x, y: b.y - center.y }, { x: 0, y: 0 }) <= radius * radius;
}
export function difficulty(seconds) {
  const level = Math.min(9, Math.floor(seconds / 20) + 1);
  return { level, interval: Math.max(.82, 1.9 - (level - 1) * .145), count: Math.min(5, 2 + Math.floor(level / 2)), bombChance: seconds < 15 ? 0 : Math.min(.3, .08 + level * .023), speed: Math.min(1.18, 1 + (level - 1) * .023) };
}
// Uses survival time, so pausing also freezes every party deadline.
export function fruitParty(seconds) {
  const time=Math.max(0,seconds),cycle=Math.floor(time/40),offset=time-cycle*40;
  if(cycle>0&&offset<7)return {phase:'active',cycle,remaining:7-offset,start:cycle*40};
  if(offset>=37)return {phase:'warning',cycle:cycle+1,remaining:40-offset,start:(cycle+1)*40};
  return {phase:'idle',cycle,remaining:40-offset,start:(cycle+1)*40};
}
export class Run {
  constructor() { this.reset(); }
  reset() { this.time = 0; this.score = 0; this.lives = 3; this.sliced = 0; this.missed = 0; this.bombs = 0; this.bestCombo = 0; this.streak = 0; this.maxStreak = 0; this.lastSlice = -Infinity; this.perfects = 0; this.swipeHits = 0; this.swipeId = -1; this.finished = false; }
  tick(dt) { if (!this.finished) { this.time += dt; if (this.time - this.lastSlice > 1.2) this.streak = 0; } }
  slice(type, swipeId, perfect = false) {
    if (this.finished) return null;
    if (this.time - this.lastSlice > 1.2) this.streak = 0;
    this.streak++; this.maxStreak = Math.max(this.maxStreak,this.streak); this.lastSlice = this.time;
    if (swipeId !== this.swipeId) { this.swipeId = swipeId; this.swipeHits = 0; }
    this.swipeHits++;
    const multiplier = Math.min(4, 1 + Math.floor(this.streak / 5));
    const gain = FRUITS[type].points * multiplier + (perfect ? 15 : 0) + (this.swipeHits >= 3 ? 10 : 0);
    this.score += gain; this.sliced++; if (perfect) this.perfects++;
    this.bestCombo = Math.max(this.bestCombo, this.swipeHits);
    return { gain, multiplier, combo: this.swipeHits, streak: this.streak, perfect };
  }
  damage(bomb = false) {
    if (this.finished) return false;
    if (bomb) this.bombs++; else this.missed++;
    this.streak = 0; this.swipeHits = 0; this.lives = Math.max(0, this.lives - 1); this.finished = this.lives === 0;
    return this.finished;
  }
}
export function seededRandom(seed = 9187) {
  return () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
