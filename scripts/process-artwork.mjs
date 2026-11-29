// Turns ink scans on white paper into transparent PNGs for the engine.
//
//   node scripts/process-artwork.mjs [id ...]
//
// Reads art/raw/<id>.(jpg|png|tif) and settings from art/artwork.json, writes
// public/artwork/<id>.png plus public/artwork/<id>.json (size + ink bounds).
//
// Transparency comes from darkness, not a hard threshold: each pixel's alpha is
// how far it sits between the detected paper level and ink level, so faint
// hatching and stippling survive and edges stay clean.
//
// fill: "silhouette" closes small gaps in the ink, flood-fills the paper that is
// reachable from the image border, and treats everything else as the subject's
// interior, painted with paper colour. That keeps bare white areas (like sails)
// solid instead of see-through.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const root = path.resolve(import.meta.dirname, '..')
const settings = JSON.parse(fs.readFileSync(path.join(root, 'art/artwork.json'), 'utf8'))
const rawDir = path.join(root, 'art/raw')
const outDir = path.join(root, 'public/artwork')
fs.mkdirSync(outDir, { recursive: true })

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const PAPER = hex(settings.paperColor)
const INK = hex(settings.inkColor)

const wanted = process.argv.slice(2)
const files = fs.readdirSync(rawDir).filter((f) => /\.(jpe?g|png|tiff?)$/i.test(f))

for (const file of files) {
  const id = file.replace(/\.[^.]+$/, '')
  if (wanted.length && !wanted.includes(id)) continue
  const cfg = settings.drawings[id] ?? {}
  const t0 = Date.now()

  // 1. Greyscale, scaled so the GPU can hold it.
  const img = sharp(path.join(rawDir, file), { limitInputPixels: false })
    .greyscale()
    .resize({ height: settings.maxHeight, withoutEnlargement: true })
  const { data: grey, info } = await img.raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height, N = W * H

  // 2. Paper level per region (scans are rarely lit evenly): brightest value in
  //    each 32px block, smoothed. Ink level from the darkest 1% of the sheet.
  const B = 32, bw = Math.ceil(W / B), bh = Math.ceil(H / B)
  const blockMax = new Uint8Array(bw * bh)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = ((y / B) | 0) * bw + ((x / B) | 0)
    if (grey[y * W + x] > blockMax[k]) blockMax[k] = grey[y * W + x]
  }
  // a block that is solid ink has a low max; take the max of neighbours too
  const paperMap = blur(maxFilter(blockMax, bw, bh, 2), bw, bh, 3)
  const hist = new Uint32Array(256)
  for (let i = 0; i < N; i++) hist[grey[i]]++
  let acc = 0, ink = 0
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= 0.01 * N) { ink = v + 10; break } }

  // 3. Alpha from darkness relative to the local paper, with a small noise floor.
  const alpha = new Float32Array(N)
  const margin = Math.round(0.006 * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    if (x < margin || y < margin || x >= W - margin || y >= H - margin) continue
    const paper = sample(paperMap, bw, bh, x / B, y / B) - 14
    const a = ((paper - grey[i]) / Math.max(30, paper - ink) - 0.06) / 0.94
    alpha[i] = a <= 0 ? 0 : a >= 1 ? 1 : Math.pow(a, 0.85)
  }
  const paper = Math.round(paperMap.reduce((s, v) => s + v, 0) / paperMap.length)

  // 4. Erase rectangles (signature etc.), given as fractions [x0, y0, x1, y1].
  for (const [x0, y0, x1, y1] of cfg.erase ?? []) {
    for (let y = Math.floor(y0 * H); y < Math.ceil(y1 * H); y++)
      for (let x = Math.floor(x0 * W); x < Math.ceil(x1 * W); x++) alpha[y * W + x] = 0
  }

  // 5. Optional silhouette fill, computed on a quarter-size mask for speed.
  const S = 4
  let inside = null
  const mw = Math.ceil(W / S), mh = Math.ceil(H / S)
  if (cfg.fill === 'silhouette') {
    const solid = new Uint8Array(mw * mh)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (alpha[y * W + x] > 0.3) solid[((y / S) | 0) * mw + ((x / S) | 0)] = 1
    removeSmall(solid, mw, mh, Math.round(0.0004 * mw * mh)) // dust and stray dots
    const r = Math.max(1, Math.round((cfg.closeRadius ?? 0.01) * H / S))
    const grown = morph(solid, mw, mh, r, 1) // dilate: closes gaps between lines
    // flood-fill outside paper from the border
    const outside = new Uint8Array(mw * mh)
    const stack = []
    const push = (x, y) => { const k = y * mw + x; if (!grown[k] && !outside[k]) { outside[k] = 1; stack.push(k) } }
    for (let x = 0; x < mw; x++) { push(x, 0); push(x, mh - 1) }
    for (let y = 0; y < mh; y++) { push(0, y); push(mw - 1, y) }
    while (stack.length) {
      const k = stack.pop(), x = k % mw, y = (k / mw) | 0
      if (x > 0) push(x - 1, y); if (x < mw - 1) push(x + 1, y)
      if (y > 0) push(x, y - 1); if (y < mh - 1) push(x, y + 1)
    }
    const filled = new Uint8Array(mw * mh)
    for (let k = 0; k < filled.length; k++) filled[k] = outside[k] ? 0 : 1
    // erode a little past the closing radius so the paper stays inside the ink outline
    inside = blur(blur(morph(filled, mw, mh, r + 3, 0), mw, mh, 2), mw, mh, 1) // erode back, soften edge
  }

  // 6. Compose RGBA: ink over (optional) paper fill.
  const out = Buffer.alloc(N * 4)
  let minX = W, minY = H, maxX = 0, maxY = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    const a = alpha[i]
    const f = inside ? sample(inside, mw, mh, x / S, y / S) : 0
    const A = a + f * (1 - a)
    const o = i * 4
    if (A > 0.001) {
      for (let c = 0; c < 3; c++) out[o + c] = Math.round((INK[c] * a + PAPER[c] * f * (1 - a)) / A)
      out[o + 3] = Math.round(A * 255)
    }
    if (A > 0.2) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y }
  }

  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(outDir, `${id}.png`))
  // 7. Depth map (nearness, 1 = closest), from simple cues weighted per drawing:
  //    bulge   - distance from the silhouette edge: the middle of a shape sits forward
  //    tilt    - lower in the picture is nearer, as on a ground plane
  //    density - areas of heavy ink sit forward (negative: light areas forward)
  //    Saved small; the engine splits the drawing into layers from it.
  const w8 = { bulge: 0.6, tilt: 0.5, density: 0.4, ...(cfg.depth ?? {}) }
  const dmask = new Uint8Array(mw * mh)
  const dens = new Float32Array(mw * mh)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = ((y / S) | 0) * mw + ((x / S) | 0)
    const a = alpha[y * W + x]
    dens[k] += a / (S * S)
    if (inside ? inside[k] > 0.5 : a > 0.3) dmask[k] = 1
  }
  if (!inside) { const g = morph(dmask, mw, mh, 6, 1); dmask.set(g) }
  const dist = distanceTransform(dmask, mw, mh)
  let dmax = 0
  for (const v of dist) if (v > dmax) dmax = v
  const densB = blur(blur(dens, mw, mh, 12), mw, mh, 12)
  let dnMax = 0
  for (const v of densB) if (v > dnMax) dnMax = v
  const near = new Float32Array(mw * mh)
  let lo = Infinity, hi = -Infinity
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const k = y * mw + x
    if (!dmask[k]) continue
    const v = w8.bulge * Math.sqrt(dist[k] / dmax) + w8.tilt * (y / mh) + w8.density * (densB[k] / dnMax)
    near[k] = v
    if (v < lo) lo = v
    if (v > hi) hi = v
  }
  for (let k = 0; k < near.length; k++) near[k] = dmask[k] ? (near[k] - lo) / (hi - lo) : 0
  const nearS = blur(blur(near, mw, mh, 6), mw, mh, 6)
  const depthPng = Buffer.alloc(mw * mh)
  for (let k = 0; k < near.length; k++) depthPng[k] = Math.round(Math.min(1, Math.max(0, nearS[k])) * 255)
  await sharp(depthPng, { raw: { width: mw, height: mh, channels: 1 } }).png().toFile(path.join(outDir, `${id}.depth.png`))

  const meta = {
    id, width: W, height: H, aspect: W / H,
    // ink bounds as fractions of the image, top-left origin
    bounds: { x0: minX / W, y0: minY / H, x1: maxX / W, y1: maxY / H },
    levels: { paper, ink },
  }
  fs.writeFileSync(path.join(outDir, `${id}.json`), JSON.stringify(meta, null, 2) + '\n')
  console.log(`${id}: ${W}x${H}, paper ${paper}, ink ${ink}, ${Date.now() - t0} ms`)
}

// Binary dilate (value 1) or erode (value 0) with a square of radius r, separable.
function morph(src, w, h, r, value) {
  const pass = (a, horizontal) => {
    const b = new Uint8Array(a.length)
    const len = horizontal ? w : h, lines = horizontal ? h : w
    for (let l = 0; l < lines; l++) {
      let count = 0
      const at = (p) => (horizontal ? l * w + p : p * w + l)
      for (let p = 0; p < Math.min(r, len); p++) if (a[at(p)] === value) count++
      for (let p = 0; p < len; p++) {
        if (p + r < len && a[at(p + r)] === value) count++
        if (p - r - 1 >= 0 && a[at(p - r - 1)] === value) count--
        b[at(p)] = count > 0 ? value : 1 - value
      }
    }
    return b
  }
  return pass(pass(src, true), false)
}

// Box blur to float, separable.
function blur(src, w, h, r) {
  const a = Float32Array.from(src), b = new Float32Array(a.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0
    for (let d = -r; d <= r; d++) { const xx = x + d; if (xx >= 0 && xx < w) { s += a[y * w + xx]; n++ } }
    b[y * w + x] = s / n
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0
    for (let d = -r; d <= r; d++) { const yy = y + d; if (yy >= 0 && yy < h) { s += b[yy * w + x]; n++ } }
    a[y * w + x] = s / n
  }
  return a
}

function sample(m, w, h, x, y) {
  const x0 = Math.min(w - 1, Math.max(0, Math.floor(x - 0.5))), y0 = Math.min(h - 1, Math.max(0, Math.floor(y - 0.5)))
  const x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1)
  const fx = Math.min(1, Math.max(0, x - 0.5 - x0)), fy = Math.min(1, Math.max(0, y - 0.5 - y0))
  const top = m[y0 * w + x0] * (1 - fx) + m[y0 * w + x1] * fx
  const bot = m[y1 * w + x0] * (1 - fx) + m[y1 * w + x1] * fx
  return top * (1 - fy) + bot * fy
}

function maxFilter(src, w, h, r) {
  const out = new Float32Array(src.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 0
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && src[yy * w + xx] > m) m = src[yy * w + xx]
    }
    out[y * w + x] = m
  }
  return out
}

// Clears connected components (4-neighbour) smaller than minArea, in place.
function removeSmall(mask, w, h, minArea) {
  const seen = new Uint8Array(mask.length)
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue
    const comp = [s], stack = [s]
    seen[s] = 1
    while (stack.length) {
      const k = stack.pop(), x = k % w, y = (k / w) | 0
      for (const n of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1])
        if (n >= 0 && mask[n] && !seen[n]) { seen[n] = 1; stack.push(n); comp.push(n) }
    }
    if (comp.length < minArea) for (const k of comp) mask[k] = 0
  }
}

// Two-pass chamfer distance (in mask pixels) from the outside of a binary mask.
function distanceTransform(mask, w, h) {
  const d = new Float32Array(w * h)
  const INF = 1e9
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? INF : 0
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x])
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    if (!d[i]) continue
    d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414)
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x
    if (!d[i]) continue
    d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414)
  }
  return d
}
