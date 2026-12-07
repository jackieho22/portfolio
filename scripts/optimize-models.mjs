// Optimizes the 3D models into new files (the originals are kept):
//   carafe → public/models/carafe.opt.glb  simplified to ~40k triangles, meshopt-compressed
//   mug    → public/models/mug.opt.glb     baked texture 1024×1024 WebP, meshopt-compressed
//
//   node scripts/optimize-models.mjs [path/to/original/carafe.glb]
//
// The carafe source defaults to the full-detail export kept outside the repo
// (../portfolio-originals/public/models/carafe.glb), falling back to public/models/carafe-web.glb.
// Texture resizing uses ffmpeg (set FFMPEG=path/to/ffmpeg if it isn't on PATH).
//
// Geometry isn't quantized on purpose: the carafe's coffee and the mug's measurements are written in each
// mesh's own units, and quantization would move those into a different space.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions'
import { dedup, prune, reorder, simplify, weld } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..')
const MODELS = path.join(ROOT, 'public/models')
const CARAFE_TRIS = 40000

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })

const stats = (doc) => {
  let tris = 0
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3
  return tris
}
const mb = (f) => (fs.statSync(f).size / 1048576).toFixed(2) + ' MB'

// Lossless meshopt compression of the buffers (no quantization; see above).
async function compress(doc) {
  await doc.transform(reorder({ encoder: MeshoptEncoder }))
  doc
    .createExtension(EXTMeshoptCompression)
    .setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE })
}

// ── carafe ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const original = process.argv[2] || path.join(ROOT, '../portfolio-originals/public/models/carafe.glb')
  const src = fs.existsSync(original) ? original : path.join(MODELS, 'carafe-web.glb')
  const out = path.join(MODELS, 'carafe.opt.glb')
  console.log(`carafe: reading ${src} (${mb(src)})…`)
  const doc = await io.read(src)
  const before = stats(doc)
  // Only the shape matters: the scene recomputes normals and the glass shader uses no UVs.
  for (const m of doc.getRoot().listMeshes())
    for (const p of m.listPrimitives()) for (const s of p.listSemantics()) if (s !== 'POSITION') p.setAttribute(s, null)
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: CARAFE_TRIS / before, error: 0.004 }), dedup(), prune({ keepLeaves: true })) // keepLeaves: the empty "spout" node marks where the coffee pours from
  await compress(doc)
  await io.write(out, doc)
  console.log(`carafe: ${before.toLocaleString()} → ${stats(doc).toLocaleString()} triangles; ${mb(src)} → ${mb(out)}`)
}

// ── mug ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const src = path.join(MODELS, 'mug.glb')
  const out = path.join(MODELS, 'mug.opt.glb')
  const doc = await io.read(src)
  const ffmpeg = process.env.FFMPEG || 'ffmpeg'
  for (const tex of doc.getRoot().listTextures()) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mugtex-'))
    const inFile = path.join(tmp, 'in.' + (tex.getMimeType() === 'image/png' ? 'png' : 'jpg'))
    const outFile = path.join(tmp, 'out.webp')
    fs.writeFileSync(inFile, tex.getImage())
    execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', inFile, '-vf', 'scale=1024:1024:flags=lanczos', '-c:v', 'libwebp', '-quality', '90', outFile])
    const before = tex.getSize()?.join('×')
    tex.setImage(new Uint8Array(fs.readFileSync(outFile))).setMimeType('image/webp')
    if (tex.getURI()) tex.setURI(tex.getURI().replace(/\.\w+$/, '.webp'))
    console.log(`mug: texture "${tex.getName()}" ${before} → 1024×1024 WebP`)
    fs.rmSync(tmp, { recursive: true, force: true })
  }
  doc.createExtension(EXTTextureWebP).setRequired(true)
  await compress(doc)
  await io.write(out, doc)
  console.log(`mug: ${stats(doc).toLocaleString()} triangles (geometry kept); ${mb(src)} → ${mb(out)}`)
}
