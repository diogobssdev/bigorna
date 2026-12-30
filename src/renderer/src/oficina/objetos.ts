import * as T from 'three'
import { RANKS, type IdRank } from '../../../shared/ranks'
import { lamina } from './bras'
import { BANCO, CARV, METAIS, fazMartelo, gBig, hBig } from './cenario'
import {
  M,
  V,
  bola,
  brilho,
  cena,
  cil,
  cx,
  fofo,
  grupo,
  iguais,
  junta,
  lerp,
  lote,
  mat,
  pe,
  perfil,
  preto,
  rnd,
  rolo,
  vivo,
  type Peca,
  type Ponto
} from './pecas'

/* ───────── Carvão, banco, barril e outros objetos ───────── */
{
  const cv: Peca[] = []
  for (let i = 0; i < 90; i++) {
    const a = rnd(0, 7),
      d = Math.sqrt(rnd()) * 0.52
    cv.push({
      p: [CARV.x + Math.cos(a) * d, 0.04 + (1 - d / 0.52) * rnd(0.05, 0.3), CARV.z + Math.sin(a) * d * 0.8],
      r: [rnd(0, 3), rnd(0, 3), 0],
      s: iguais(rnd(0.7, 1.5))
    })
  }
  lote(new T.IcosahedronGeometry(0.085, 0), mat('#fff', { flatShading: true, roughness: 0.6 }), cv, ['#1d1917', '#26211e', '#151210'])
  pe(cil(0.3, 0.33, 0.36, 14), M.madeira, [BANCO.x, 0.18, BANCO.z])
  pe(cil(0.29, 0.295, 0.02, 20), M.madeiraC, [BANCO.x, 0.365, BANCO.z])
  const barril = (x: number, z: number, e = 1, agua = false): T.Group => {
    const g = grupo([x, 0, z])
    g.scale.setScalar(e)
    pe(
      new T.LatheGeometry(
        [
          [0, 0],
          [0.31, 0],
          [0.38, 0.22],
          [0.4, 0.42],
          [0.37, 0.64],
          [0.32, 0.84],
          [0.28, 0.84],
          [0.28, 0.74]
        ].map(([x, y]) => new T.Vector2(x, y)),
        18
      ),
      mat('#6b4427', { side: T.DoubleSide, flatShading: true }),
      [0, 0, 0],
      g
    )
    for (const [y, q] of [
      [0.14, 0.365],
      [0.62, 0.385]
    ])
      pe(new T.TorusGeometry(q, 0.018, 8, 36), M.ferro, [0, y, 0], g, [Math.PI / 2, 0, 0])
    pe(new T.CircleGeometry(0.3, 24), agua ? mat('#1d4a5a', { roughness: 0.06, metalness: 0.4, envMapIntensity: 4 }) : M.madeiraC, [0, 0.76, 0], g, [
      -Math.PI / 2,
      0,
      0
    ])
    return g
  }
  barril(3.75, 0.15, 1, true)
  const cxa = (x: number, z: number, e: number, ry: number, y = 0): void => {
    const g = grupo([x, y, z], cena, ry)
    pe(cx(0.8 * e, 0.7 * e, 0.8 * e, 0.02), M.madeira, [0, 0.35 * e, 0], g)
    for (const s of [-1, 1]) for (const t of [0.05, 0.65]) pe(cx(0.86 * e, 0.1 * e, 0.06, 0.01), M.madeiraE, [0, t * e, s * 0.41 * e], g)
    for (const s of [-1, 1]) pe(cx(0.1 * e, 0.7 * e, 0.06, 0.01), M.madeiraE, [s * 0.36 * e, 0.35 * e, 0.41 * e], g)
  }
  cxa(4.95, 0.5, 1, 0.3)
  cxa(5.1, 0.45, 0.6, 0.8, 0.7)
  cxa(-4.7, -2.7, 1, 0.3)
  cxa(-4.6, -2.75, 0.65, 0.9, 0.7)
}

/* ───────── Painel de ferramentas: cada card forjado preenche uma silhueta ───────── */
const painel = grupo([0.3, 3, -3.5])
export const ferramentas: T.Group[] = []
{
  const tb: Peca[] = []
  for (let i = 0; i < 9; i++) tb.push({ p: [-1.68 + i * 0.42, 0, -0.06] })
  lote(cx(0.41, 1.95, 0.07, 0.015), mat('#fff'), tb, ['#8a5f3a', '#7d5533', '#94683f'], painel)
  for (const y of [-1, 1]) pe(cx(3.98, 0.13, 0.15), M.madeiraE, [0, y * 1.0, -0.02], painel)
  for (const x of [-1, 1]) pe(cx(0.13, 2.1, 0.15), M.madeiraE, [x * 1.94, 0, -0.02], painel)
  const verm = mat('#b5342a', { roughness: 0.45 }),
    amb = mat('#f0a020', { roughness: 0.35 }),
    azul = mat('#2f6f86', { roughness: 0.45 }),
    lat = mat('#c8992e', { metalness: 0.9, roughness: 0.35 }),
    Pi = Math.PI
  const ext = (pts: number[][], d: number, m: T.Material, g: T.Object3D, p: Ponto = [0, 0, 0], rot?: Ponto): T.Mesh => {
    const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y))),
      x = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 1 })
    x.translate(0, 0, -d / 2)
    return pe(x, m, p, g, rot)
  }
  const tubo = (pts: number[][], q: number, m: T.Material, g: T.Object3D): T.Mesh =>
    pe(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(([x, y]) => V(x, y, 0))), 18, q, 8), m, [0, 0, 0], g)
  const chave = (g: T.Object3D, cabo: T.Material): void => {
    pe(cil(0.055, 0.045, 0.27, 8), cabo, [0, 0.2, 0], g)
    pe(cil(0.03, 0.05, 0.05, 8), cabo, [0, 0.05, 0], g)
    pe(cil(0.017, 0.017, 0.36, 10), M.lamina, [0, -0.14, 0], g)
  }
  const F: ((g: T.Group) => void)[] = [
    (g) => {
      const m = fazMartelo(g)
      m.position.y = -0.24
      m.rotation.y = Pi / 2
    },
    (g) => {
      for (const s of [-1, 1]) {
        tubo(
          [
            [s * 0.02, 0.08],
            [s * 0.1, -0.02],
            [s * 0.12, -0.18],
            [s * 0.07, -0.34]
          ],
          0.027,
          verm,
          g
        )
        ext(
          [
            [0, 0.04],
            [s * 0.055, 0.1],
            [s * 0.045, 0.2],
            [s * 0.006, 0.3],
            [s * 0.006, 0.1]
          ].slice(0, 5),
          0.03,
          M.lamina,
          g
        )
      }
      pe(cil(0.04, 0.04, 0.06, 14), M.ferroE, [0, 0.08, 0], g, [Pi / 2, 0, 0])
    },
    (g) => {
      chave(g, amb)
      pe(cx(0.045, 0.05, 0.012, 0.003), M.lamina, [0, -0.33, 0], g)
    },
    (g) => {
      lamina(g).position.y = -0.28
    },
    (g) => {
      const d = [
          [-0.07, 0.3],
          [0.07, 0.3],
          [0.035, -0.38],
          [-0.035, -0.38]
        ],
        e: number[][] = []
      for (let i = 0; i < 14; i++) e.push([-0.035 - (0.035 * i) / 14 - (i % 2 ? 0 : 0.018), -0.38 + i * 0.048])
      ext([d[0], d[1], d[2], d[3], ...e], 0.008, M.lamina, g)
      ext(
        [
          [-0.09, 0.28],
          [0.1, 0.28],
          [0.1, 0.42],
          [0.03, 0.44],
          [-0.07, 0.4]
        ],
        0.045,
        M.madeiraC,
        g
      )
    },
    (g) => {
      pe(cx(0.055, 0.46, 0.03, 0.012), M.lamina, [0, -0.03, 0], g)
      pe(new T.TorusGeometry(0.072, 0.027, 8, 20, Pi * 1.5), M.lamina, [0, 0.27, 0], g, [0, 0, Pi * 0.75 + Pi / 2])
      pe(new T.TorusGeometry(0.055, 0.025, 8, 20), M.lamina, [0, -0.3, 0], g)
    },
    (g) => {
      pe(cil(0.024, 0.03, 0.74, 10), M.madeiraC, [0, -0.02, 0], g)
      ext(
        [
          [-0.03, 0.32],
          [-0.03, 0.17],
          [-0.11, 0.13],
          [-0.25, 0.05],
          [-0.27, 0.24],
          [-0.25, 0.42],
          [-0.11, 0.36]
        ],
        0.04,
        M.lamina,
        g
      )
      pe(cx(0.1, 0.13, 0.07), M.ferroE, [0.01, 0.25, 0], g)
    },
    (g) => {
      pe(cil(0.29, 0.29, 0.05, 30), M.madeira, [0, 0, 0], g, [Pi / 2, 0, 0])
      pe(new T.TorusGeometry(0.285, 0.03, 8, 36), M.ferro, [0, 0, 0.02], g)
      pe(new T.SphereGeometry(0.09, 18, 12), lat, [0, 0, 0.03], g).scale.z = 0.6
      for (let i = 0; i < 8; i++) pe(new T.SphereGeometry(0.018, 8, 6), lat, [Math.cos((i * Pi) / 4) * 0.2, Math.sin((i * Pi) / 4) * 0.2, 0.035], g)
    },
    (g) => {
      for (const s of [-1, 1])
        (tubo(
          [
            [s * 0.012, 0.12],
            [s * 0.06, 0.22],
            [s * 0.03, 0.36]
          ],
          0.018,
          M.ferro,
          g
        ),
          tubo(
            [
              [-s * 0.012, 0.12],
              [s * 0.05, -0.1],
              [s * 0.075, -0.38]
            ],
            0.016,
            M.ferro,
            g
          ))
      pe(cil(0.028, 0.028, 0.05, 12), lat, [0, 0.13, 0], g, [Pi / 2, 0, 0])
    },
    (g) => {
      pe(cil(0.024, 0.028, 0.7, 10), M.madeiraC, [0, -0.04, 0], g)
      tubo(
        [
          [-0.29, 0.2],
          [-0.14, 0.29],
          [0, 0.31],
          [0.14, 0.29],
          [0.29, 0.2]
        ],
        0.03,
        M.ferro,
        g
      )
      pe(cx(0.09, 0.1, 0.09), M.ferroE, [0, 0.3, 0], g)
    },
    (g) => {
      pe(cil(0.045, 0.036, 0.26, 12), M.madeiraC, [0, 0.2, 0], g)
      pe(cil(0.047, 0.047, 0.03, 12), lat, [0, 0.33, 0], g)
      pe(cil(0.036, 0.036, 0.03, 12), lat, [0, 0.07, 0], g)
      ext(
        [
          [-0.04, 0.05],
          [0.04, 0.05],
          [0.05, -0.3],
          [-0.05, -0.24]
        ],
        0.018,
        M.lamina,
        g
      )
    },
    (g) => {
      pe(new T.TorusGeometry(0.15, 0.036, 8, 30, Pi * 1.45), M.ferro, [0, 0.02, 0], g, [0, 0, -Pi * 0.225]).scale.set(1, 1.2, 0.6)
      for (const s of [-1, 1]) for (const y of [-0.06, 0.08]) pe(new T.SphereGeometry(0.012, 6, 5), M.ferroE, [s * 0.148, y + 0.02, 0.022], g)
    },
    (g) => {
      chave(g, azul)
      pe(new T.ConeGeometry(0.018, 0.05, 4), M.lamina, [0, -0.34, 0], g, [Pi, 0, 0])
    },
    (g) => {
      ext(
        [
          [-0.19, -0.3],
          [-0.11, -0.3],
          [-0.11, 0.22],
          [0.21, 0.22],
          [0.21, 0.3],
          [-0.19, 0.3]
        ],
        0.014,
        M.lamina,
        g
      )
      pe(cx(0.1, 0.56, 0.04), M.madeiraC, [-0.15, 0, 0], g)
    },
    (g) => {
      const m = grupo([0, -0.02, 0], g)
      lamina(m).position.y = -0.1
      m.scale.set(0.95, 0.62, 1)
    },
    (g) => {
      pe(cil(0.027, 0.032, 0.68, 10), M.madeiraC, [0, -0.08, 0], g)
      pe(cx(0.34, 0.19, 0.17, 0.03), M.ferro, [0, 0.25, 0], g)
      for (const s of [-1, 1]) pe(cx(0.03, 0.21, 0.19, 0.01), M.ferroE, [s * 0.16, 0.25, 0], g)
    }
  ]
  const sil = new T.MeshBasicMaterial({ color: '#2a190e', transparent: true, opacity: 0.75 })
  F.forEach((f, i) => {
    const g = grupo([-1.6 + (i % 8) * 0.457, i < 8 ? 0.46 : -0.47, 0.09], painel)
    f(g)
    const c = g.clone(true)
    c.scale.set(1.06, 1.03, 0.01)
    c.position.z = -0.018
    c.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.material = sil
        o.castShadow = o.receiveShadow = false
      }
    })
    g.traverse((o) => {
      o.receiveShadow = false
    })
    painel.add(c)
    junta(g)
    junta(c)
    ferramentas.push(g)
    pe(cil(0.014, 0.014, 0.1, 8), M.ferroE, [g.position.x, g.position.y + 0.41, 0], painel, [Pi / 2, 0, 0])
  })
}
/** Ordem em que as silhuetas são preenchidas, uma por card forjado. */
export const ORDEM = [0, 1, 2, 7, 4, 5, 8, 10, 12, 15, 9, 3, 13, 6, 11, 14]

/* ───────── Bancada, terminal e quadro da sprint ───────── */
const mesa3 = grupo([0.07, 0, -2.95])
pe(cx(3.3, 0.12, 1), M.madeiraC, [0, 0.95, 0], mesa3)
pe(cx(3.1, 0.1, 0.8), M.madeiraE, [0, 0.28, 0], mesa3)
for (const x of [-1.52, 1.52]) for (const z of [-0.38, 0.38]) pe(cx(0.14, 0.92, 0.14), M.madeiraE, [x, 0.46, z], mesa3)
export const tCan = document.createElement('canvas')
tCan.width = 512
tCan.height = 340
export const tTex = new T.CanvasTexture(tCan)
tTex.colorSpace = T.SRGBColorSpace
export const pc = grupo([-1.02, 1.01, 0.05], mesa3, 0.14)
{
  pe(cx(1.02, 0.7, 0.4, 0.06), mat('#8d7a62', { roughness: 0.6 }), [0, 0.43, -0.08], pc)
  pe(cx(0.88, 0.57, 0.06, 0.04), mat('#1a1613'), [0, 0.45, 0.12], pc)
  pe(new T.PlaneGeometry(0.79, 0.5), new T.MeshBasicMaterial({ map: tTex, color: new T.Color(1.35, 1.35, 1.35) }), [0, 0.45, 0.155], pc).castShadow = false
  pe(cx(0.6, 0.08, 0.4), mat('#6f604d'), [0, 0.04, -0.05], pc)
  pe(cx(0.92, 0.045, 0.3, 0.02), mat('#8d7a62', { roughness: 0.6 }), [0, 0.02, 0.36], pc)
  const tc: Peca[] = []
  for (let l = 0; l < 3; l++) for (let i = 0; i < 11; i++) tc.push({ p: [-0.38 + i * 0.076, 0.05, 0.27 + l * 0.08] })
  lote(cx(0.062, 0.025, 0.062, 0.008), mat('#fff'), tc, ['#3a3129', '#443a30'], pc)
  pc.traverse((o) => {
    o.userData.alvo = 'workspace'
  })
  // Lampião e caneca
  const g = grupo([1.4, 1.01, 0.05], mesa3)
  pe(cil(0.13, 0.15, 0.05), M.ferroE, [0, 0.03, 0], g)
  pe(cil(0.1, 0.1, 0.24, 16), brilho('#ffb35c', 1.7), [0, 0.18, 0], g).castShadow = false
  pe(cil(0.05, 0.14, 0.09), M.ferroE, [0, 0.34, 0], g)
  for (let i = 0; i < 4; i++) pe(cil(0.008, 0.008, 0.26, 6), M.ferroE, [Math.cos(i * 1.57) * 0.115, 0.18, Math.sin(i * 1.57) * 0.115], g)
  pe(cil(0.07, 0.06, 0.14, 16), mat('#b5472a', { roughness: 0.4 }), [0.62, 1.08, 0.24], mesa3)
  pe(new T.TorusGeometry(0.045, 0.012, 8, 16), mat('#b5472a', { roughness: 0.4 }), [0.7, 1.08, 0.24], mesa3)
}
// Lousa de chão: o cavalete com rodinhas fica; o quadro é que voa para a tela.
export const QW = 2.7,
  QH = 1.636,
  cavalete = grupo([-2.75, 0, -0.9], cena, Math.PI / 4),
  quadro = grupo(),
  qCasa = V(),
  q0 = new T.Quaternion().setFromEuler(new T.Euler(-0.05, Math.PI / 4, 0, 'YXZ'))
export function encaixa(): void {
  qCasa.copy(cavalete.position).y = 1.56
  quadro.position.copy(qCasa)
  quadro.quaternion.copy(q0)
}
encaixa()
for (const s of [-1, 1]) {
  const x = s * (QW / 2 + 0.2)
  pe(cx(0.09, 1.75, 0.1, 0.02), M.madeiraC, [x, 1, 0], cavalete)
  pe(cx(0.12, 0.1, 1, 0.03), M.madeiraC, [x, 0.2, 0], cavalete)
  pe(cil(0.055, 0.055, 0.1, 16), mat('#c8992e', { metalness: 0.9, roughness: 0.35 }), [x + s * 0.07, 1.56, 0], cavalete, [0, 0, Math.PI / 2])
  for (const z of [-0.43, 0.43]) {
    pe(cil(0.075, 0.075, 0.05, 18), M.ferroE, [x, 0.075, z], cavalete, [0, 0, Math.PI / 2])
    pe(cx(0.08, 0.07, 0.05, 0.01), M.ferro, [x, 0.14, z], cavalete)
  }
}
pe(cx(QW + 0.36, 0.08, 0.07), M.madeiraC, [0, 0.36, 0], cavalete)
pe(cx(QW + 0.36, 0.04, 0.2, 0.01), M.madeiraC, [0, 0.56, 0.1], cavalete)
const gizes: [number, string][] = [
  [-0.5, '#fff4e0'],
  [-0.38, '#ffb35c'],
  [-0.25, '#fff4e0']
]
for (const [x, c] of gizes)
  pe(cil(0.016, 0.016, 0.1, 8), mat(c), [x, 0.6, 0.13], cavalete, [0, 0.3, Math.PI / 2])
pe(cx(0.24, 0.07, 0.1, 0.02), M.madeiraE, [0.45, 0.615, 0.12], cavalete)
cavalete.traverse((o) => {
  o.userData.alvo = 'sprint'
})
export const qCan = document.createElement('canvas')
qCan.width = 1360
qCan.height = 824
export const qTex = new T.CanvasTexture(qCan)
qTex.colorSpace = T.SRGBColorSpace
qTex.anisotropy = 8
const mMoldura = mat('#7a4d2b'),
  moldura = grupo([0, 0, 0], quadro)
pe(new T.PlaneGeometry(QW, QH), new T.MeshBasicMaterial({ map: qTex, color: '#dcdcdc' }), [0, 0, 0.045], quadro).castShadow = false
pe(cx(QW, QH, 0.06), M.madeiraE, [0, 0, 0], quadro)
for (const [w, h, x, y] of [
  [QW + 0.24, 0.13, 0, QH / 2 + 0.05],
  [QW + 0.24, 0.13, 0, -QH / 2 - 0.05],
  [0.13, QH + 0.1, -QW / 2 - 0.05, 0],
  [0.13, QH + 0.1, QW / 2 + 0.05, 0]
])
  pe(cx(w, h, 0.13, 0.03), mMoldura, [x, y, 0.03], moldura)
for (const x of [-1, 1]) for (const y of [-1, 1]) pe(cx(0.24, 0.24, 0.15, 0.03), M.ferro, [x * (QW / 2 + 0.05), y * (QH / 2 + 0.05), 0.035], moldura)
quadro.traverse((o) => {
  o.userData.alvo = 'sprint'
})

/* ───────── Um objeto para cada tela ───────── */
export const LAT = mat('#c8992e', { metalness: 0.9, roughness: 0.35 })
const PAPEL = mat('#a8946f', { side: T.DoubleSide, roughness: 1 }),
  TINTA = mat('#5a4632')
export const VINHO = mat('#8e3327', { roughness: 0.6 })
/** O objeto de cada tela que nasce na oficina (Sprint e Terminal têm a lousa e o monitor). */
export type IdObjeto = 'diario' | 'contexto' | 'evolucao' | 'automacoes' | 'seguranca' | 'config'
export const obj: Record<IdObjeto, T.Group> = {
  diario: grupo([-0.05, 1.01, -2.84], cena, -0.04),
  contexto: grupo([-0.67, 0.33, -2.82]),
  evolucao: grupo([0.42, 4.19, -3.4]),
  automacoes: grupo([-0.4, 0, 1.62]),
  seguranca: grupo([-1.15, 0.36, -2.74]),
  config: grupo([-1.98, 3.2, -3.4])
}
/** Tamanho de repouso de cada objeto. */
export const ESCALA: Record<IdObjeto, number> = { diario: 0.84, contexto: 1, evolucao: 1, automacoes: 1, seguranca: 0.64, config: 1 }

interface Dente {
  k: T.Group
  n: number
  p: [number, number]
}
/* Partes que se mexem, preenchidas logo abaixo por cada bloco. */
export let pagina: T.Group
export let pergaminho: { f: T.Group; varas: T.Group[]; pano: T.Mesh }
export let robo: { c: T.Group; h: T.Group; ck: T.Group; bs: T.Group[]; ps: T.Group[]; x: number; s: number; anda: number }
export let bau: { l: T.Group; brl: T.Group }
export let engrenagens: { es: Dente[]; a: T.Group }

// Diário: livro aberto num apoio inclinado, em cima da bancada, com pena e tinteiro
{
  const g = obj.diario
  for (const s of [-1, 1]) {
    pe(cx(0.045, 0.44, 0.045, 0.015), M.madeiraE, [s * 0.26, 0.2, -0.17], g, [-0.2, 0, 0])
    pe(cx(0.045, 0.04, 0.5, 0.015), M.madeiraE, [s * 0.26, 0.02, -0.02], g)
  }
  const t = grupo([0, 0.255, 0], g)
  t.rotation.x = 0.88
  pe(cx(0.78, 0.055, 0.56, 0.025), M.madeira, [0, 0, 0], t)
  pe(cx(0.78, 0.08, 0.045, 0.02), M.madeiraC, [0, 0.035, 0.275], t)
  pe(cx(0.66, 0.03, 0.46, 0.014), VINHO, [0, 0.042, -0.01], t)
  const folha = (s: number): T.Mesh => {
    const a = [
      [0, 0],
      [s * 0.31, 0],
      [s * 0.31, 0.018],
      [s * 0.2, 0.042],
      [s * 0.09, 0.05],
      [0, 0.026]
    ]
    const f = perfil(a, 0.4, PAPEL, t, [0, 0.056, -0.01], undefined, [], 0.003)
    return f
  }
  folha(1)
  folha(-1)
  // As linhas acompanham a curva da folha
  const alto = (x: number): number => {
    const a = Math.abs(x)
    return a < 0.09 ? lerp(0.026, 0.05, a / 0.09) : a < 0.2 ? lerp(0.05, 0.042, (a - 0.09) / 0.11) : lerp(0.042, 0.018, (a - 0.2) / 0.11)
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const w = [0.17, 0.2, 0.14, 0.2, 0.18, 0.1][(i + (s > 0 ? 2 : 0)) % 6],
        q = new T.BoxGeometry(w, 0.002, 0.011, 16),
        a = q.attributes.position,
        x0 = s * 0.165 - (0.2 - w) / 2
      for (let k = 0; k < a.count; k++) a.setY(k, a.getY(k) + alto(a.getX(k) + x0))
      pe(q, i ? TINTA : VINHO, [x0, 0.061, -0.15 + i * 0.052], t).castShadow = false
    }
  pe(cx(0.03, 0.004, 0.2, 0.001), VINHO, [0.03, 0.09, 0.27], t)
  pe(cil(0.045, 0.06, 0.09, 18), mat('#27394a', { roughness: 0.2 }), [0.5, 0.045, 0.1], g)
  pe(new T.TorusGeometry(0.043, 0.012, 8, 20), LAT, [0.5, 0.09, 0.1], g, [Math.PI / 2, 0, 0])
  const pena = grupo([0.5, 0.075, 0.1], g)
  pena.rotation.set(-0.12, 0, -0.32)
  perfil(
    [
      [0, 0.08],
      [0.045, 0.15],
      [0.06, 0.28],
      [0.03, 0.4],
      [0, 0.47],
      [-0.025, 0.38],
      [-0.045, 0.26],
      [-0.035, 0.14]
    ],
    0.006,
    mat('#efe6d6'),
    pena
  )
  pe(cil(0.005, 0.005, 0.42, 6), M.madeiraC, [0, 0.2, 0.008], pena)
  const v = vivo(grupo([0, 0.107, -0.01], t)),
    pl = pe(new T.PlaneGeometry(0.29, 0.38, 8, 1), PAPEL, [0.15, 0, 0], v, [-Math.PI / 2, 0, 0])
  pl.castShadow = false
  v.visible = false
  junta(g)
  pagina = v
}

// Contexto da IA: pergaminhos empilhados; o CLAUDE.md fica enrolado por cima e abre na frente
export const pCan = document.createElement('canvas')
pCan.width = 384
pCan.height = 512
export const pTex = new T.CanvasTexture(pCan)
pTex.colorSpace = T.SRGBColorSpace
pTex.anisotropy = 8
{
  const g = obj.contexto,
    v1 = mat('#a87a45'),
    azul = mat('#3f6a78'),
    R = 0.076
  // Nicho estreito, três fileiras de dois: assim a mão do Brás não tapa a pilha
  for (const s of [-1, 1]) pe(cx(0.024, 0.5, 0.6, 0.01), M.madeiraC, [s * (R * 2 + 0.022), 0.25, 0], g)
  const rolos: [number, number, number, T.Material][] = [
    [-R, R, 0.62, VINHO],
    [R, R, 0.68, azul],
    [-R, R * 3, 0.66, azul],
    [R, R * 3, 0.6, VINHO],
    [-R, R * 5, 0.62, VINHO],
    [R, R * 5, 0.66, azul]
  ]
  const aneis: [number, T.Material][] = [
    [0.066, v1],
    [0.05, PAPEL],
    [0.03, v1],
    [0.014, TINTA]
  ]
  for (const [x, y, l, m] of rolos) {
    const k = grupo([x, y, 0.02], g)
    k.rotation.x = Math.PI / 2
    pe(cil(R, R, l, 24), PAPEL, [0, 0, 0], k)
    aneis.forEach(([q, c], i) => pe(cil(q, q, 0.006, 20), c, [0, l / 2 + 0.003 * (1 + i), 0], k))
    pe(cil(R + 0.004, R + 0.004, 0.06, 24), m, [0, l * 0.24, 0], k)
  }
  const f = vivo(grupo([0, 0.6, 0.3], g)),
    varas = [1, -1].map(() => {
      const k = grupo([0, 0, 0], f)
      pe(cil(0.032, 0.032, 0.44, 16), PAPEL, [0, 0, 0], k, [0, 0, Math.PI / 2])
      for (const s of [-1, 1]) bola(k, M.madeiraC, [s * 0.245, 0, 0], [0.035, 0.035, 0.035])
      return junta(vivo(k))
    })
  const pano = pe(new T.PlaneGeometry(0.4, 1), new T.MeshStandardMaterial({ map: pTex, roughness: 0.85, side: T.DoubleSide }), [0, 0, 0], f)
  junta(g)
  pergaminho = { f, varas, pano }
}

// Evolução: uma bigorna por rank; as que faltam ficam apagadas
export const minis: { k: T.Group; mt: T.MeshStandardMaterial; id: IdRank; desde: number; y: number; on: boolean }[] = []
{
  const g = obj.evolucao
  pe(cx(2.86, 0.08, 0.36, 0.03), M.madeiraC, [0, 0, 0], g)
  for (const x of [-1.15, 1.15]) {
    pe(cx(0.07, 0.2, 0.07, 0.02), M.ferroE, [x, -0.12, -0.12], g)
    pe(cx(0.07, 0.05, 0.3, 0.02), M.ferroE, [x, -0.06, 0], g)
  }
  RANKS.forEach((rank, i) => {
    const x = -1.1 + i * 0.55
    pe(fofo(0.4, 0.05 + i * 0.012, 0.26, 0.02), M.madeiraE, [x, 0.065 + i * 0.006, 0.02], g)
    const k = vivo(grupo([x, 0.09 + i * 0.012, 0.02], g)),
      mt = mat('#2b221b', { envMapIntensity: 3 })
    pe(gBig, mt, [0, 0, 0], k)
    const h = pe(hBig, mt, [-0.5, 0.315, 0], k, [0, 0, -0.13])
    h.scale.y = 0.8
    k.scale.setScalar(0.43)
    junta(k)
    minis.push({ k, mt, id: rank.id, desde: rank.desde, y: k.position.y, on: false })
  })
  junta(g)
}
export function poeRanks(xp: number): void {
  minis.forEach((n) => {
    const on = xp >= n.desde,
      c = METAIS[n.id]
    n.on = on
    n.mt.color.set(on ? (n.id === 'ferro' ? '#8d8780' : c.cor) : '#1d1712')
    n.mt.emissive.set(on ? c.cor : '#000')
    n.mt.emissiveIntensity = 0.22
    n.mt.metalness = on ? 0.8 : 0
    n.mt.roughness = on ? c.aspero + 0.1 : 0.95
  })
}

// Automações: um robozinho de corda que faz a ronda enquanto houver bot ligado
export const mOlhoR = brilho('#ffc36b', 1.5)
{
  const g = obj.automacoes,
    LA = mat('#4d8f88', { roughness: 0.45, metalness: 0.25 }),
    LB = mat('#e2d2b4', { roughness: 0.6 })
  const c = vivo(grupo([0, 0.13, 0], g))
  pe(fofo(0.34, 0.29, 0.27, 0.09), LA, [0, 0.15, 0], c)
  pe(fofo(0.21, 0.14, 0.03, 0.014), LB, [0, 0.16, 0.135], c)
  for (let i = 0; i < 3; i++) bola(c, i === 1 ? VINHO : LAT, [-0.06 + i * 0.06, 0.17, 0.152], [0.017, 0.017, 0.012])
  const h = vivo(grupo([0, 0.31, 0], c))
  pe(cil(0.05, 0.05, 0.05, 14), M.ferro, [0, 0, 0], h)
  pe(fofo(0.31, 0.22, 0.25, 0.09), LA, [0, 0.125, 0], h)
  pe(fofo(0.25, 0.13, 0.03, 0.014), mat('#1b1512', { roughness: 0.25 }), [0, 0.13, 0.118], h)
  for (const s of [-1, 1]) {
    bola(h, mOlhoR, [s * 0.06, 0.135, 0.134], [0.026, 0.032, 0.012]).castShadow = false
    bola(h, LAT, [s * 0.165, 0.125, 0], [0.025, 0.045, 0.045])
  }
  pe(cil(0.008, 0.008, 0.1, 8), M.ferro, [0, 0.275, 0], h)
  bola(h, mOlhoR, [0, 0.335, 0], [0.028, 0.028, 0.028]).castShadow = false
  junta(h)
  const ck = vivo(grupo([0, 0.17, -0.14], c))
  pe(cil(0.013, 0.013, 0.09, 8), LAT, [0, 0, -0.03], ck, [Math.PI / 2, 0, 0])
  for (const s of [-1, 1]) pe(new T.TorusGeometry(0.038, 0.013, 8, 20), LAT, [s * 0.045, 0, -0.08], ck)
  junta(ck)
  const bs = [-1, 1].map((s) => {
    const b = vivo(grupo([s * 0.19, 0.22, 0], c))
    rolo(
      b,
      M.ferro,
      [
        [0, 0, 0],
        [s * 0.05, -0.07, 0.01],
        [s * 0.045, -0.15, 0.04]
      ],
      () => 0.022,
      14
    )
    bola(b, LAT, [s * 0.045, -0.17, 0.045], [0.042, 0.042, 0.042])
    return junta(b)
  })
  const ps = [-1, 1].map((s) => {
    const p = vivo(grupo([s * 0.085, 0.14, 0], g))
    pe(cil(0.03, 0.03, 0.1, 10), M.ferro, [0, -0.03, 0], p)
    pe(fofo(0.13, 0.075, 0.19, 0.034), LA, [0, -0.1, 0.025], p)
    return junta(p)
  })
  junta(c)
  robo = { c, h, ck, bs, ps, x: -0.4, s: 1, anda: 0 }
}

// Segurança: baú reforçado, com o cadeado em forma de escudo
{
  const g = obj.seguranca,
    H = 0.38
  pe(fofo(0.84, H, 0.54, 0.04), M.madeira, [0, H / 2 + 0.03, 0], g)
  for (const x of [-0.33, 0.33]) pe(cx(0.09, H + 0.03, 0.58, 0.02), M.ferro, [x, H / 2 + 0.03, 0], g)
  pe(cx(0.88, 0.06, 0.58, 0.02), M.ferro, [0, 0.05, 0], g)
  // Tábua corrediça: o baú sai de baixo da mesa para a tampa ter espaço
  pe(cx(1, 0.05, 0.72, 0.02), M.madeiraC, [0, -0.022, 0], g)
  for (const s of [-1, 1]) pe(new T.TorusGeometry(0.07, 0.016, 8, 20, Math.PI), M.ferroE, [s * 0.43, 0.24, 0], g, [0, Math.PI / 2, Math.PI])
  const l = vivo(grupo([0, H + 0.03, -0.27], g)),
    meia = (r: number, w: number, m: T.Material, x: number): T.Mesh =>
      pe(new T.CylinderGeometry(r, r, w, 26, 1, false, 0, Math.PI), m, [x, 0.02, 0.27], l, [0, 0, Math.PI / 2])
  meia(0.262, 0.82, M.madeira, 0)
  for (const x of [-0.33, 0.33]) meia(0.285, 0.09, M.ferro, x)
  pe(cx(0.86, 0.05, 0.56, 0.02), M.ferro, [0, 0.02, 0.27], l)
  const e = grupo([0, 0.0, 0.575], l)
  const S = new T.Shape()
  S.moveTo(0, 0.12)
  S.quadraticCurveTo(0.06, 0.1, 0.115, 0.09)
  S.quadraticCurveTo(0.13, -0.07, 0, -0.15)
  S.quadraticCurveTo(-0.13, -0.07, -0.115, 0.09)
  S.quadraticCurveTo(-0.06, 0.1, 0, 0.12)
  const x = new T.ExtrudeGeometry(S, { depth: 0.04, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 3, curveSegments: 16 })
  pe(x, LAT, [0, -0.01, -0.02], e)
  pe(cil(0.022, 0.022, 0.02, 14), preto, [0, 0.005, 0.034], e, [Math.PI / 2, 0, 0])
  pe(cx(0.018, 0.055, 0.02, 0.005), preto, [0, -0.035, 0.034], e)
  junta(l)
  const brl = vivo(grupo([0, H + 0.02, 0], g))
  pe(new T.PlaneGeometry(0.72, 0.42), brilho('#ff9a2e', 0.85), [0, 0.012, 0], brl, [-Math.PI / 2, 0, 0]).castShadow = false
  for (let i = 0; i < 4; i++) {
    const c = grupo([-0.24 + i * 0.16, 0.05, 0.02 + (i % 2) * 0.06], brl)
    c.rotation.set(-1.1, 0, rnd(-0.6, 0.6))
    pe(new T.TorusGeometry(0.045, 0.014, 8, 20), LAT, [0, 0.06, 0], c)
    pe(cil(0.013, 0.013, 0.14, 8), LAT, [0, -0.05, 0], c)
    pe(cx(0.045, 0.02, 0.014, 0.004), LAT, [0.025, -0.1, 0], c)
  }
  junta(brl)
  junta(g)
  bau = { l, brl }
}

// Configurações: engrenagens que giram de verdade umas nas outras, e uma alavanca
{
  const g = obj.config
  pe(cx(0.5, 1.32, 0.07, 0.03), M.madeira, [0, 0, -0.05], g)
  for (const y of [-0.6, 0.6]) pe(cx(0.54, 0.07, 0.09, 0.02), M.ferro, [0, y, -0.04], g)
  const dente = (R: number, n: number, m: T.Material, p: [number, number]): Dente => {
    const pts: number[][] = []
    for (let i = 0; i < n; i++)
      for (const [a, q] of [
        [-0.29, -1],
        [-0.15, 1],
        [0.15, 1],
        [0.29, -1]
      ]) {
        const t = ((i + a) / n) * Math.PI * 2,
          r = R + q * 0.021
        pts.push([Math.cos(t) * r, Math.sin(t) * r])
      }
    const fs: T.Path[] = [],
      nf = R > 0.12 ? 5 : 0
    for (let i = 0; i < nf; i++) {
      const f = new T.Path(),
        t = (i / nf) * Math.PI * 2
      f.absarc(Math.cos(t) * R * 0.56, Math.sin(t) * R * 0.56, R * 0.19, 0, Math.PI * 2, true)
      fs.push(f)
    }
    const k = vivo(grupo([...p, 0.03], g))
    perfil(pts, 0.035, m, k, [0, 0, 0], undefined, fs, 0.005)
    pe(cil(R * 0.24, R * 0.24, 0.075, 18), M.ferro, [0, 0, 0], k, [Math.PI / 2, 0, 0])
    junta(k)
    return { k, n, p }
  }
  const es = [
    dente(0.168, 14, LAT, [0, 0.37]),
    dente(0.096, 8, mat('#b06a3c', { metalness: 0.8, roughness: 0.4 }), [0.09, 0.12]),
    dente(0.144, 12, M.lamina, [-0.06, -0.068])
  ]
  pe(cx(0.2, 0.26, 0.03, 0.012), M.ferroE, [0.0, -0.42, 0], g)
  pe(cx(0.03, 0.19, 0.01, 0.004), preto, [0, -0.42, 0.018], g)
  const a = vivo(grupo([0, -0.42, 0.0], g))
  pe(cil(0.013, 0.013, 0.2, 8), M.ferro, [0, 0, 0.1], a, [Math.PI / 2, 0, 0])
  bola(a, VINHO, [0, 0, 0.21], [0.042, 0.042, 0.042])
  junta(a)
  junta(g)
  engrenagens = { es, a }
}
export const IDS_OBJETO = Object.keys(obj) as IdObjeto[]
for (const i of IDS_OBJETO) {
  obj[i].traverse((o) => {
    o.userData.alvo = i
  })
  obj[i].scale.setScalar(ESCALA[i])
}
