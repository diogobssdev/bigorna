import * as T from 'three'
import { A, YA, fazMartelo } from './cenario'
import { M, V, bola, brilho, cena, cil, clamp, cx, fofo, grupo, lerp, lote, mat, pe, preto, rnd, rolo, type Peca, type Ponto } from './pecas'

/* ───────── Brás, o ferreiro ───────── */
// O grupo é espelhado em x para o braço do martelo ficar do lado da câmera.
export const fag = grupo([A.x, 0, A.z], cena, YA)
fag.scale.x = -1
export const corpo = grupo([0, 0.2, 0], fag),
  cabeca = grupo([0, 0.86, 0.02], corpo)
const raio = (y: number): number => 0.47 * Math.pow(Math.max(Math.sin(Math.PI * Math.pow(clamp(y / 0.9, 0, 1), 0.75)), 0), 0.42)
const pon = (phi: number, y: number, off = 0): T.Vector3 => V((raio(y) + off) * Math.sin(phi), y, (raio(y) + off) * Math.cos(phi))
function cola(o: T.Object3D, phi: number, y: number, off = 0): T.Object3D {
  const d = (raio(y + 0.02) - raio(y - 0.02)) / 0.04
  o.position.copy(pon(phi, y, off))
  o.quaternion.setFromUnitVectors(V(0, 0, 1), V(Math.sin(phi), -d, Math.cos(phi)).normalize())
  corpo.add(o)
  return o
}
const faixa = (y0: number, y1: number, off: number, a = -Math.PI, l = Math.PI * 2, n = 12): T.LatheGeometry =>
  new T.LatheGeometry(
    Array.from({ length: n + 1 }, (_, i) => {
      const y = lerp(y0, y1, i / n)
      return new T.Vector2(raio(y) + off, y)
    }),
    48,
    a,
    l
  )
// Linguagem de massinha: volumes lisos e fofos, sem pontas.
export const olhos: T.Group[] = []
const PELE = mat('#cf8d64', { roughness: 0.62 }),
  PELEE = mat('#bd7350', { roughness: 0.62 }),
  CAMISA = mat('#5f86a3', { roughness: 0.8 }),
  CALCA = mat('#3b4148', { roughness: 0.9 }),
  TRICO = mat('#6b412c', { roughness: 0.9 })
const BARBA = mat('#d3ccc1', { roughness: 0.7 }),
  CABELO = mat('#c2bab0', { roughness: 0.7 })
const caracol = (s: number, x: number, y: number, z: number, r: number, a0: number, voltas: number, n = 14): Ponto[] =>
  Array.from({ length: n }, (_, i) => {
    const k = i / (n - 1),
      a = a0 + k * voltas * Math.PI * 2,
      q = r * (1 - k * 0.78)
    return [s * (x + Math.cos(a) * q), y + Math.sin(a) * q, z + k * 0.018] as Ponto
  })
export let boquinha: T.Group
export let bocao: T.Group
export const topete = grupo([0, 0, 0], cabeca),
  barba = grupo([0, 0, 0], cabeca),
  sobr: T.Group[] = []
{
  pe(faixa(0, 0.88, 0, -Math.PI, Math.PI * 2, 40), CAMISA, [0, 0, 0], corpo)
  // Barra de tricô, avental com alças e bolso
  const tr: Peca[] = []
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2,
      q = raio(0.09) + 0.006
    tr.push({ p: [Math.sin(a) * q, 0.09, Math.cos(a) * q], r: [0, a, 0] })
  }
  lote(fofo(0.082, 0.13, 0.05, 0.022), mat('#fff', { roughness: 0.9 }), tr, ['#6b412c', '#734731'], corpo)
  pe(faixa(0.13, 0.66, 0.028, -1, 2), M.couro, [0, 0, 0], corpo)
  cola(pe(fofo(0.24, 0.13, 0.04, 0.018), mat('#744a2b')), 0, 0.27, 0.035)
  for (const s of [-1, 1])
    (rolo(
      corpo,
      M.couro,
      [
        [s * 0.2, 0.6, 0.375],
        [s * 0.28, 0.75, 0.24],
        [s * 0.27, 0.83, 0.03],
        [s * 0.23, 0.74, -0.25],
        [s * 0.13, 0.5, -0.46]
      ],
      () => 0.03,
      24
    ),
      bola(corpo, mat('#d9a441', { metalness: 0.85, roughness: 0.35 }), [s * 0.2, 0.6, 0.395], [0.036, 0.036, 0.022]))
  // Debrum: arremata as bordas do avental
  rolo(
    corpo,
    TRICO,
    Array.from({ length: 25 }, (_, i) => {
      const a = lerp(-1, 1, i / 24),
        q = raio(0.66) + 0.028
      return [Math.sin(a) * q, 0.66, Math.cos(a) * q] as Ponto
    }),
    () => 0.016,
    40
  )
  for (const s of [-1, 1])
    rolo(
      corpo,
      TRICO,
      Array.from({ length: 14 }, (_, i) => {
        const y = lerp(0.13, 0.66, i / 13),
          q = raio(y) + 0.028
        return [s * Math.sin(1) * q, y, Math.cos(1) * q] as Ponto
      }),
      () => 0.016,
      30
    )
  // Cabeça lisa e careca
  bola(cabeca, PELE, [0, 0.31, 0], [0.33, 0.345, 0.3])
  bola(cabeca, PELEE, [0, 0.305, 0.318], [0.076, 0.066, 0.066])
  for (const [y, l] of [
    [0.535, 0.1],
    [0.572, 0.075]
  ])
    rolo(
      cabeca,
      PELEE,
      [-1, -0.5, 0, 0.5, 1].map(
        (k) => [k * l, y + (1 - k * k) * 0.008, 0.3 * Math.sqrt(1 - ((k * l) / 0.33) ** 2 - ((y - 0.31) / 0.345) ** 2) + 0.0005] as Ponto
      ),
      (u) => 0.0045 * Math.sin(Math.PI * u) + 0.001,
      16
    )
  for (const s of [-1, 1]) {
    bola(cabeca, PELE, [s * 0.33, 0.29, 0.01], [0.05, 0.09, 0.07])
    bola(cabeca, PELEE, [s * 0.355, 0.29, 0.03], [0.03, 0.055, 0.042])
    const o = grupo([s * 0.112, 0.375, 0.276], cabeca, s * 0.3)
    bola(o, preto, [0, 0, 0], [0.029, 0.042, 0.018]).castShadow = false
    bola(o, brilho('#fff', 1), [-0.008, 0.016, 0.016], [0.008, 0.009, 0.005]).castShadow = false
    olhos.push(o)
    const b = grupo([s * 0.125, 0.452, 0.262], cabeca, s * 0.38)
    rolo(
      b,
      BARBA,
      [
        [-s * 0.075, -0.012, 0.004],
        [-s * 0.01, 0.022, 0.012],
        [s * 0.08, -0.016, 0.002]
      ],
      (u) => 0.014 + 0.024 * Math.sin(Math.PI * Math.pow(u, 0.85)),
      20
    )
    sobr.push(b)
    // Cabelo só dos lados: nuvens com um cachinho solto
    for (const [x, y, z, q] of [
      [0.3, 0.4, -0.08, 0.105],
      [0.355, 0.3, -0.11, 0.11],
      [0.32, 0.19, -0.1, 0.115],
      [0.25, 0.47, -0.15, 0.09]
    ])
      bola(topete, CABELO, [s * x, y, z], [q, q, q * 1.05])
    rolo(
      topete,
      CABELO,
      [[s * 0.27, 0.43, -0.05], [s * 0.335, 0.45, -0.02], ...caracol(s, 0.33, 0.515, -0.02, 0.058, -1.2, 1.35)],
      (u) => lerp(0.034, 0.013, u),
      60
    )
  }
  bola(topete, CABELO, [0, 0.3, -0.18], [0.3, 0.21, 0.15])
  // Boca pequena sorrindo, no vão entre o bigode e a barba
  boquinha = grupo([0, 0.172, 0.283], cabeca)
  bola(boquinha, mat('#5a1d16'), [0, 0, 0], [0.05, 0.03, 0.028]).castShadow = false
  bola(boquinha, mat('#c9604e'), [0, -0.014, 0.012], [0.03, 0.014, 0.018]).castShadow = false
  bocao = grupo([0, 0.158, 0.285], cabeca)
  bola(bocao, mat('#5a1d16'), [0, 0, 0], [0.066, 0.052, 0.034]).castShadow = false
  bola(bocao, mat('#c9604e'), [0, -0.025, 0.016], [0.04, 0.02, 0.02]).castShadow = false
  // Barba em nuvem: gomos grandes que se encostam
  bola(barba, BARBA, [0, -0.055, 0.2], [0.2, 0.195, 0.17])
  bola(barba, BARBA, [0, 0.03, 0.05], [0.3, 0.17, 0.2])
  for (const s of [-1, 1]) {
    bola(barba, BARBA, [s * 0.2, 0.0, 0.15], [0.165, 0.175, 0.155])
    bola(barba, BARBA, [s * 0.3, 0.11, 0.05], [0.125, 0.14, 0.14])
    rolo(barba, BARBA, caracol(s, 0.185, -0.075, 0.305, 0.05, 2.2, 1.35), (u) => lerp(0.021, 0.011, u) * Math.min(1, 0.4 + u * 6), 44)
    // Bigode de pontas enroladas
    rolo(
      cabeca,
      BARBA,
      [
        [s * 0.012, 0.222, 0.338],
        [s * 0.075, 0.222, 0.362],
        [s * 0.15, 0.18, 0.352],
        [s * 0.225, 0.155, 0.315],
        [s * 0.29, 0.175, 0.275],
        ...caracol(s, 0.285, 0.218, 0.262, 0.042, -0.5, 1.25, 12)
      ],
      (u) => (u < 0.2 ? lerp(0.036, 0.056, u / 0.2) : lerp(0.056, 0.012, Math.pow((u - 0.2) / 0.8, 0.75))),
      80
    )
  }
}
export const pernas = [-1, 1].map((s) => {
  const g = grupo([s * 0.19, 0.3, 0], fag)
  pe(cil(0.13, 0.115, 0.22, 18), CALCA, [0, -0.08, 0], g)
  pe(fofo(0.23, 0.17, 0.33, 0.08), M.madeiraE, [0, -0.215, 0.05], g)
  return g
})
const bracos = [-1, 1].map((s) => {
  const m = (a: number, b: number): T.Mesh => pe(cil(b, a, 1, 20), CAMISA, [0, 0, 0], fag),
    b = {
      s,
      sup: m(0.135, 0.118),
      inf: m(0.118, 0.084),
      omb: bola(fag, CAMISA, [0, 0, 0], [0.137, 0.137, 0.137]),
      cot: bola(fag, CAMISA, [0, 0, 0], [0.121, 0.121, 0.121]),
      punho: pe(new T.TorusGeometry(0.074, 0.036, 14, 28), TRICO, [0, 0, 0], fag),
      mao: grupo([0, 0, 0], fag)
    }
  bola(b.mao, PELE, [0, 0, 0], [0.098, 0.105, 0.102])
  bola(b.mao, PELE, [-s * 0.062, 0.03, 0.05], [0.042, 0.045, 0.06])
  b.mao.rotation.order = 'YXZ'
  return b
})
export const [dir, esq] = bracos
export const martelo = fazMartelo(dir.mao)
export const tenaz = grupo([0, 0, 0], esq.mao)
for (const s of [-1, 1]) pe(cil(0.013, 0.013, 0.56, 8), M.ferroE, [s * 0.02, 0, 0.24], tenaz, [Math.PI / 2, 0, s * 0.05])
export const mBarra = new T.MeshBasicMaterial()
pe(cx(0.09, 0.045, 0.42, 0.015), mBarra, [0, 0, 0.66], tenaz)
export const pa = grupo([0, 0, 0], fag)
pa.rotation.order = 'YXZ'
pe(cil(0.022, 0.022, 0.85, 10), M.madeiraC, [0, 0, 0.28], pa, [Math.PI / 2, 0, 0])
pe(cx(0.3, 0.03, 0.34, 0.012), M.ferro, [0, -0.01, 0.82], pa, [0.08, 0, 0])
for (const s of [-1, 1]) pe(cx(0.02, 0.08, 0.32, 0.008), M.ferro, [s * 0.145, 0.03, 0.82], pa)
export const carga = grupo([0, 0.05, 0.82], pa)
for (let i = 0; i < 8; i++) pe(new T.IcosahedronGeometry(rnd(0.05, 0.085), 0), M.carvao, [rnd(-0.09, 0.09), rnd(0, 0.06), rnd(-0.1, 0.1)], carga)
export const trofeu = grupo([0, 0.1, 0], dir.mao)
export function lamina(pai: T.Object3D, m: T.Material = M.lamina, e = 1): T.Group {
  const g = grupo([0, 0, 0], pai),
    s = new T.Shape()
  s.moveTo(-0.05, 0)
  s.lineTo(0.05, 0)
  s.lineTo(0.045, 0.62)
  s.lineTo(0, 0.76)
  s.lineTo(-0.045, 0.62)
  s.closePath()
  const x = new T.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.012, bevelSegments: 1 })
  x.translate(0, 0, -0.006)
  pe(x, m, [0, 0.05, 0], g)
  pe(cx(0.24, 0.045, 0.06, 0.015), mat('#c8992e', { metalness: 0.9, roughness: 0.35 }), [0, 0.03, 0], g)
  pe(cil(0.022, 0.025, 0.17, 10), M.couro, [0, -0.07, 0], g)
  pe(new T.SphereGeometry(0.035, 10, 8), mat('#c8992e', { metalness: 0.9, roughness: 0.35 }), [0, -0.17, 0], g)
  g.scale.setScalar(e)
  return g
}
lamina(trofeu, brilho('#ffb64a', 1.6))
fag.traverse((m) => {
  m.userData.alvo = 'mascote'
})

// Cotovelo por triângulo: ombro e mão mandam, o braço se vira.
export type Braco = (typeof bracos)[number]
const L = 0.43,
  tA = V(),
  tB = V(),
  tC = V(),
  CIMA = V(0, 1, 0)
function osso(m: T.Mesh, a: T.Vector3, b: T.Vector3): void {
  m.position.copy(a).add(b).multiplyScalar(0.5)
  tC.copy(b).sub(a)
  const l = tC.length()
  m.scale.set(1, l, 1)
  m.quaternion.setFromUnitVectors(CIMA, tC.divideScalar(l || 1))
}
/** `comPa`: com a pá na mão os cotovelos abrem para a frente. */
export function braco(b: Braco, mao: T.Vector3, comPa: boolean): void {
  const o = tA
      .set(b.s * 0.36, 0.6, 0.03)
      .applyMatrix4(corpo.matrix)
      .clone(),
    d = tB.copy(mao).sub(o)
  const n = Math.min(d.length(), L * 2 - 0.01)
  d.normalize()
  const m = o.clone().addScaledVector(d, n),
    h = Math.sqrt(L * L - (n * n) / 4),
    polo = V(b.s, -0.55, comPa ? 0.7 : -0.35)
  polo.addScaledVector(d, -polo.dot(d)).normalize()
  const c = o
    .clone()
    .addScaledVector(d, n / 2)
    .addScaledVector(polo, h)
  osso(b.sup, o, c)
  osso(b.inf, c, m)
  b.cot.position.copy(c)
  b.omb.position.copy(o)
  b.punho.position.lerpVectors(c, m, 0.83)
  b.punho.quaternion.setFromUnitVectors(V(0, 0, 1), m.clone().sub(c).normalize())
  b.mao.position.copy(m)
}
