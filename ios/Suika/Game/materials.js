import * as THREE from './vendor/three.module.min.js';
import { seededRandom } from './core.js';

function canvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; }
function texture(c, color = true) { const t = new THREE.CanvasTexture(c); if (color) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function grainImage(ctx, size, pixel) {
  const img = ctx.createImageData(size, size), data = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4, rgb = pixel(x, y); data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255; }
  ctx.putImageData(img, 0, 0);
}
function skin(type) {
  const size = 768, [c, ctx] = canvas(size), [b, bump] = canvas(size), rng = seededRandom(type === 'watermelon' ? 12 : type === 'orange' ? 29 : 75);
  grainImage(ctx, size, (x, y) => {
    const n = rng() - .5;
    if (type === 'watermelon') {
      const u = x / size * Math.PI * 2, v = y / size * Math.PI;
      const stripe = Math.sin(u * 10 + Math.sin(v * 6 + u * 3) * .28 + Math.sin(v * 19 + u * 14) * .065 + Math.sin(v*79+u*63)*.045 + n*.13);
      const t = Math.max(0, Math.min(1, (stripe + .1) * 2));
      const fleck = rng() > .982 ? 20 : 0;
      return [24 + 44 * t + n * 18 + fleck, 53 + 52 * t + n * 21 + fleck, 22 + 18 * t + n * 12];
    }
    if (type === 'orange') { const pore = rng() > .88 ? -24 : 0; return [242 + n * 24 + pore, 125 + n * 31 + pore, 10 + n * 13]; }
    return [108 + n * 55, 73 + n * 39, 34 + n * 26];
  });
  grainImage(bump, size, () => { const v = type === 'orange' ? (rng() > .86 ? 48 : 155 + rng() * 65) : 90 + rng() * 130; return [v, v, v]; });
  if (type === 'kiwi') {
    ctx.strokeStyle = '#d2b77666'; ctx.lineWidth = .7;
    for (let i = 0; i < 20000; i++) { const x = rng() * size, y = rng() * size; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + rng() * 5 - 2.5, y + 2 + rng() * 6); ctx.stroke(); }
  }
  const map = texture(c), bm = texture(b, false); map.wrapS = bm.wrapS = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, bumpMap: bm, bumpScale: type === 'orange' ? .018 : .009, roughness: type === 'watermelon' ? .33 : type === 'orange' ? .52 : .92, metalness: 0 });
}
function flesh(type) {
  const s = 768, [c, ctx] = canvas(s), rng = seededRandom(501 + type.length), mid = s / 2;
  grainImage(ctx, s, (x, y) => {
    const dx = (x - mid) / mid, dy = (y - mid) / mid, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), n = rng() - .5;
    if (type === 'watermelon') {
      if (r > .967) return [30 + n * 18, 83 + n * 28, 33 + n * 14];
      if (r > .875) { const t = (r - .875) / .092; return [228 - t * 70 + n * 11, 238 - t * 46 + n * 10, 183 - t * 72 + n * 10]; }
      const fiber = Math.sin(a * 80 + r * 120) * Math.sin(r * 280) * 3;
      const pulp = Math.sin(x*.033+Math.sin(y*.045)*1.5)*Math.cos(y*.021)*8 + Math.sin(a*7+r*13)*5;
      return [204 + n * 22 + fiber+pulp, 23 + r * 19 + n * 20 + fiber+pulp*.4, 43 + n * 20 + fiber+pulp*.5];
    }
    if (type === 'orange') {
      if (r > .96) return [241 + n * 20, 137 + n * 20, 16];
      if (r > .88 || r < .10) return [255, 225 + n * 16, 166 + n * 17];
      const seg = Math.abs(Math.sin(a * 5.5 + .15));
      if (seg < .045) return [255, 223 + n * 13, 164 + n * 12];
      const fiber = Math.sin(r * 330 + a * 28) * 8 + Math.cos(a * 200) * 4;
      return [250 + n * 15, 151 + fiber + n * 26, 28 + fiber * .6 + n * 20];
    }
    if (r > .955) return [101 + n * 24, 72 + n * 16, 31 + n * 16];
    const coreEdge=.20+Math.sin(a*7)*.012+Math.cos(a*15)*.009;
    if (r < coreEdge) return [231 + n * 12, 235 + n * 10, 172 + n * 19];
    const fiber = Math.sin(a * 150 + r * 10) * 12;
    const vein=Math.max(0,Math.cos(a*58+Math.sin(r*15)))*Math.max(0,1-r)*18;
    return [108 + r * 26 + n * 23 + fiber+vein, 162 + r * 22 + n * 20 + fiber+vein, 31 + n * 17+vein];
  });
  if (type === 'watermelon') {
    for (let i = 0; i < 40; i++) { const a = rng() * Math.PI * 2, r = (.32 + rng() * .45) * mid; const x = mid + Math.cos(a) * r, y = mid + Math.sin(a) * r;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = '#ffb0a744'; ctx.beginPath(); ctx.ellipse(0, 1, 6.5, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#301312'; ctx.beginPath(); ctx.ellipse(0, 0, 4.2, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#885246'; ctx.beginPath(); ctx.ellipse(-1.2, -1, 1, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  } else if (type === 'kiwi') {
    for (let i = 0; i < 68; i++) { const a = i * Math.PI * 2 / 68 + rng() * .04, r = (.37 + rng() * .17) * mid;
      ctx.save(); ctx.translate(mid + Math.cos(a) * r, mid + Math.sin(a) * r); ctx.rotate(a + Math.PI / 2); ctx.fillStyle = '#152313'; ctx.beginPath(); ctx.ellipse(0, 0, 4 + rng() * 1.8, 9 + rng() * 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
  } else {
    ctx.globalAlpha = .12; ctx.fillStyle = '#fffad8';
    for (let i = 0; i < 3400; i++) { const a = rng() * Math.PI * 2, r = (.12 + rng() * .74) * mid; ctx.save(); ctx.translate(mid + Math.cos(a) * r, mid + Math.sin(a) * r); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, 3 + rng() * 4, 1, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    ctx.globalAlpha = 1;
  }
  const [b,bump]=canvas(256),noise=seededRandom(725);grainImage(bump,256,()=>{const v=100+noise()*90;return [v,v,v];});
  return new THREE.MeshPhysicalMaterial({ map: texture(c), bumpMap:texture(b,false),bumpScale:.0035,roughness:.4, clearcoat:.32,clearcoatRoughness:.25,metalness:0,side:THREE.DoubleSide });
}
function stem(type) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: type === 'orange' ? 0x506022 : 0x57632e, roughness: .95 });
  const nub = new THREE.Mesh(new THREE.CylinderGeometry(.035, .052, .14, 7), mat); nub.position.y = .99; nub.rotation.z = -.22; group.add(nub);
  if (type !== 'kiwi') { const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: 0x497835, roughness: .65 })); leaf.scale.set(.18, .022, .07); leaf.position.set(.12, 1.01, 0); leaf.rotation.z = .3; group.add(leaf); }
  return group;
}
export function createFruitLibrary() {
  const library = {};
  for (const type of ['watermelon', 'orange', 'kiwi']) {
    const outer = skin(type), inner = flesh(type);
    const whole = new THREE.SphereGeometry(1, 56, 40);
    // Front and back hemispheres: both retain the fruit's UVs and have an actual flesh disc.
    const front = new THREE.SphereGeometry(1, 48, 28, 0, Math.PI); front.rotateY(Math.PI);
    const back = new THREE.SphereGeometry(1, 48, 28, 0, Math.PI);
    const disc = new THREE.CircleGeometry(1, 64), stalk = stem(type);
    library[type] = {
      whole() { const g = new THREE.Group(); const m = new THREE.Mesh(whole, outer); m.castShadow = true; g.add(m); g.add(stalk.clone()); return g; },
      half(side) { const g = new THREE.Group(); const shell = new THREE.Mesh(side === 0 ? front : back, outer); shell.castShadow = true; g.add(shell); const face = new THREE.Mesh(disc, inner); face.position.z = side === 0 ? .001 : -.001; g.add(face); return g; },
      outer, inner,
    };
  }
  return library;
}
