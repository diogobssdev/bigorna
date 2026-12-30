import * as T from 'three'
import { boca } from './cenario'
import { V, calmo, cena, clamp, rnd } from './pecas'

/* ───────── Faíscas e fuligem ───────── */
const NF = 240
export const fai = new T.InstancedMesh(new T.BoxGeometry(0.014, 0.014, 1), new T.MeshBasicMaterial(), NF),
  fs = Array.from({ length: NF }, () => ({ v: V(), p: V(), t: 0, d: 1 }))
let fi = 0
fai.frustumCulled = false
cena.add(fai)
for (let i = 0; i < NF; i++) fai.setColorAt(i, new T.Color(0, 0, 0))
export function solta(p: T.Vector3, n: number, forca = 1, cima = 1): void {
  if (calmo) return
  for (let i = 0; i < n; i++) {
    const f = fs[(fi = (fi + 1) % NF)],
      a = Math.random() * 6.28,
      e = Math.random()
    f.p.copy(p)
    f.v.set(Math.cos(a) * (1 + e * 2.2), (1 + Math.random() * 2.6) * cima, Math.sin(a) * (1 + e * 2.2)).multiplyScalar(forca)
    f.t = f.d = 0.35 + Math.random() * 0.65
  }
}
const oF = new T.Object3D(),
  cF = new T.Color(),
  olha = V()
export function moveFaiscas(dt: number): void {
  for (let i = 0; i < NF; i++) {
    const f = fs[i]
    if (f.t <= 0) {
      oF.scale.setScalar(0)
      oF.updateMatrix()
      fai.setMatrixAt(i, oF.matrix)
      continue
    }
    f.t -= dt
    f.v.y -= 7.5 * dt
    f.p.addScaledVector(f.v, dt)
    if (f.p.y < 0.02 && f.v.y < 0) {
      f.p.y = 0.02
      f.v.y *= -0.4
      f.v.x *= 0.6
      f.v.z *= 0.6
    }
    const k = Math.max(f.t / f.d, 0)
    oF.position.copy(f.p)
    oF.lookAt(olha.copy(f.p).add(f.v))
    oF.scale.set(k + 0.3, k + 0.3, clamp(f.v.length() * 0.035, 0.02, 0.16))
    oF.updateMatrix()
    fai.setMatrixAt(i, oF.matrix)
    fai.setColorAt(i, cF.setRGB(3.2 * k + 0.6, 1.7 * k * k + 0.15, 0.5 * k * k * k))
  }
  fai.instanceMatrix.needsUpdate = true
  if (fai.instanceColor) fai.instanceColor.needsUpdate = true
}
const NP = 90,
  pg = new T.BufferGeometry(),
  pp = new Float32Array(NP * 3),
  pv: { quente: boolean; f: number; v: number }[] = []
for (let i = 0; i < NP; i++) {
  const quente = i < 36
  pv.push({ quente, f: rnd(0, 9), v: rnd(0.12, 0.5) })
  pp.set(quente ? [boca.x + rnd(-0.4, 0.5), rnd(0.9, 4), boca.z + rnd(-0.3, 0.4)] : [rnd(-5, 5), rnd(0.2, 4.4), rnd(-3, 4)], i * 3)
}
pg.setAttribute('position', new T.BufferAttribute(pp, 3))
{
  const c = new Float32Array(NP * 3)
  pv.forEach((p, i) => c.set(p.quente ? [2.4, 0.8, 0.15] : [0.3, 0.22, 0.15], i * 3))
  pg.setAttribute('color', new T.BufferAttribute(c, 3))
}
const poeira = new T.Points(pg, new T.PointsMaterial({ size: 0.028, vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false }))
poeira.frustumCulled = false
cena.add(poeira)

/** Fuligem no ar e brasas subindo da fornalha. */
export function movePoeira(tempo: number, dt: number, calor: number): void {
  for (let i = 0; i < NP; i++) {
    const p = pv[i],
      j = i * 3
    pp[j] += Math.sin(tempo * 0.8 + p.f) * 0.0015
    pp[j + 1] += p.v * dt * (p.quente ? 1.3 + calor * 1.6 : 0.12)
    if (pp[j + 1] > 4.6) pp[j + 1] = p.quente ? 0.95 : 0.2
  }
  pg.attributes.position.needsUpdate = true
}
