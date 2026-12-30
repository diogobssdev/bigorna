import * as T from 'three'
import type { Ambiente } from '../../../shared/temas'
import { cabeca } from './bras'
import { LAT, VINHO, robo } from './objetos'
import {
  M,
  V,
  bola,
  brilho,
  calmo,
  cil,
  cx,
  grupo,
  iguais,
  junta,
  lerp,
  lote,
  mat,
  pe,
  perfil,
  pincel,
  preto,
  rolo,
  vivo,
  type Peca,
  type Ponto
} from './pecas'

/**
 * O que cada tema põe na oficina: enfeites, chapéus no Brás e no robô, algo no
 * ar e o tom da luz. Cada tema só é montado na primeira vez que aparece.
 * Um cenário novo entra em AMBIENTES (shared/temas.ts) e em MONTAR, aqui.
 */
interface Enfeite {
  /** Some e aparece junto: o grupo da sala e os chapéus presos nas cabeças. */
  partes: T.Object3D[]
  anima: (tempo: number, dt: number) => void
  /** Cor da luz do ambiente e da luz da bancada. */
  ceu: string
  bancada: string
}
type ComTema = Exclude<Ambiente, 'nenhum'>

const DOIS_PI = Math.PI * 2
/** Canto livre à direita, na frente da fornalha, onde fica o enfeite principal. */
const CANTO: Ponto = [2.55, 0, 1.25]
const BANCADA: Ponto = [1.08, 1.01, -2.72]

/** Sorteio próprio, com semente: montar um tema não muda o resto da oficina. */
function sorteio(semente: number): (a: number, b: number) => number {
  let s = semente
  return (a, b) => {
    s = (s * 16807) % 2147483647
    return a + (s / 2147483647) * (b - a)
  }
}

/** Um chapéu na cabeça do Brás e outro, menor, na do robô. */
function chapeus(faz: (g: T.Group) => void): T.Object3D[] {
  const bras = grupo([0, 0.53, -0.01], cabeca)
  faz(bras)
  bras.traverse((o) => (o.userData.alvo = 'mascote'))
  const doRobo = grupo([0, 0.225, 0], robo.h)
  doRobo.scale.setScalar(0.56)
  faz(doRobo)
  doRobo.traverse((o) => (o.userData.alvo = 'automacoes'))
  return [bras, doRobo]
}

function coracao(e: number, fundo: number): T.BufferGeometry {
  const s = new T.Shape()
  s.moveTo(0, -0.5)
  s.bezierCurveTo(-0.25, -0.25, -0.55, 0, -0.55, 0.25)
  s.bezierCurveTo(-0.55, 0.55, -0.15, 0.62, 0, 0.3)
  s.bezierCurveTo(0.15, 0.62, 0.55, 0.55, 0.55, 0.25)
  s.bezierCurveTo(0.55, 0, 0.25, -0.25, 0, -0.5)
  const g = new T.ExtrudeGeometry(s, { depth: fundo, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4, curveSegments: 12 })
  g.translate(0, 0, -fundo / 2)
  g.scale(e, e, e)
  return g
}

/** Fio com barriga entre dois pontos; devolve onde pendurar cada peça. */
function varal(pai: T.Object3D, a: Ponto, b: Ponto, n: number, barriga: number, voltas = 1): Ponto[] {
  const em = (u: number): Ponto => [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.abs(Math.sin(u * Math.PI * voltas)) * barriga, lerp(a[2], b[2], u)]
  rolo(
    pai,
    M.ferroE,
    Array.from({ length: 12 * voltas + 1 }, (_, i) => em(i / (12 * voltas))),
    () => 0.008,
    24 * voltas
  )
  return Array.from({ length: n }, (_, i) => em((i + 0.5) / n))
}
const luzinhas = (pai: T.Object3D, pontos: Ponto[], cores: string[]): T.MeshBasicMaterial => {
  const m = brilho('#ffffff', 1.9)
  lote(
    new T.SphereGeometry(0.035, 10, 8),
    m,
    pontos.map(([x, y, z]) => ({ p: [x, y - 0.04, z] })),
    cores,
    pai
  ).castShadow = false
  return m
}

/** Coisas pequenas no ar, caindo ou subindo devagar pela sala. */
function noAr(
  pai: T.Object3D,
  geo: T.BufferGeometry,
  m: T.Material,
  cores: string[],
  n: number,
  o: { sobe: number; giro: number; tamanho: [number, number] }
): (tempo: number, dt: number) => void {
  const s = sorteio(97 + n)
  const itens = Array.from({ length: n }, () => ({ p: V(s(-4.6, 4.6), s(0.1, 4.7), s(-3, 3.4)), f: s(0, 9), v: s(0.6, 1.3), e: s(...o.tamanho) }))
  const im = lote(
    geo,
    m,
    itens.map((i) => ({ p: i.p.toArray(), s: iguais(i.e) })),
    cores,
    pai
  )
  im.castShadow = im.receiveShadow = false
  im.frustumCulled = false
  const aux = new T.Object3D()
  return (tempo, dt) => {
    itens.forEach((i, k) => {
      i.p.y += o.sobe * i.v * dt
      if (i.p.y < 0.02) i.p.y = 4.8
      if (i.p.y > 4.8) i.p.y = 0.05
      aux.position.set(i.p.x + Math.sin(tempo * 0.7 + i.f) * 0.22, i.p.y, i.p.z + Math.cos(tempo * 0.5 + i.f) * 0.15)
      aux.rotation.set(o.giro * Math.sin(tempo * i.v + i.f), o.giro * (tempo * i.v * 0.6 + i.f), o.giro * 0.4 * Math.sin(tempo * 0.8 + i.f))
      // Nasce e some aos poucos, sem aparecer do nada.
      aux.scale.setScalar(i.e * Math.min(1, i.p.y * 3, (4.8 - i.p.y) * 3))
      aux.updateMatrix()
      im.setMatrixAt(k, aux.matrix)
    })
    im.instanceMatrix.needsUpdate = true
  }
}

function placa(pai: T.Object3D, p: Ponto, linhas: [string, string], cor: string): void {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 300
  const g = pincel(c)
  g.fillStyle = '#2a1a10'
  g.fillRect(0, 0, 512, 300)
  g.fillStyle = cor
  g.textAlign = 'center'
  g.font = '600 62px "Space Grotesk Variable",sans-serif'
  g.fillText(linhas[0], 256, 104, 470)
  g.font = '700 132px "Space Grotesk Variable",sans-serif'
  g.fillText(linhas[1], 256, 236, 470)
  const tx = new T.CanvasTexture(c)
  tx.colorSpace = T.SRGBColorSpace
  const b = grupo(p, pai, -0.2)
  pe(cx(0.86, 0.52, 0.05, 0.02), M.madeiraC, [0, 0.62, 0], b)
  pe(new T.PlaneGeometry(0.78, 0.45), new T.MeshBasicMaterial({ map: tx }), [0, 0.62, 0.032], b).castShadow = false
  for (const s of [-1, 1]) pe(cil(0.022, 0.022, 0.8, 8), M.madeiraE, [s * 0.3, 0.38, -0.04], b, [0.08, 0, s * 0.05])
}

function baloes(pai: T.Object3D, p: Ponto, geo: T.BufferGeometry, cores: string[]): (tempo: number) => void {
  const g = vivo(grupo(p, pai))
  const fios = cores.map((cor, i) => {
    const k = grupo([0, 0, 0], g)
    const a = (i / cores.length) * DOIS_PI
    const alto = 1.55 + (i % 3) * 0.22
    const ponta: Ponto = [Math.cos(a) * 0.3, alto, Math.sin(a) * 0.2]
    rolo(k, M.ferroE, [[0, 0, 0], [ponta[0] * 0.3, alto * 0.5, ponta[2] * 0.3], ponta], () => 0.005, 14)
    pe(geo, mat(cor, { roughness: 0.25 }), [ponta[0], alto + 0.17, ponta[2]], k)
    return k
  })
  return (tempo) => fios.forEach((k, i) => k.rotation.set(Math.sin(tempo * 0.7 + i) * 0.04, 0, Math.sin(tempo * 0.9 + i * 1.7) * 0.05))
}

/* ───────── Natal ───────── */
function natal(): Enfeite {
  const g = grupo()
  const s = sorteio(11)
  const FOLHA = mat('#2f6b41', { roughness: 0.9 })
  const NEVE = mat('#eef3f6', { roughness: 0.95 })
  const VERM = mat('#b8322a', { roughness: 0.55 })
  const CORES = ['#ffb347', '#ff5a4a', '#6fd08c', '#7fb4ff', '#ffd76a']

  const arvore = grupo(CANTO, g)
  pe(cil(0.09, 0.11, 0.3, 12), M.madeira, [0, 0.15, 0], arvore)
  pe(cil(0.24, 0.19, 0.22, 16), VINHO, [0, 0.11, 0], arvore)
  const andares: [number, number, number][] = [
    [0.62, 0.62, 0.55],
    [0.5, 0.56, 0.95],
    [0.37, 0.5, 1.32],
    [0.23, 0.42, 1.65]
  ]
  const bolas: Peca[] = []
  const luzes: Peca[] = []
  for (const [r, h, y] of andares) {
    pe(new T.ConeGeometry(r, h, 18), FOLHA, [0, y, 0], arvore)
    // Babado de galhos fofos na barra de cada andar, com um pouco de neve em cima.
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * DOIS_PI + y
      const q = r * 0.93
      bola(arvore, i % 4 === 0 ? NEVE : FOLHA, [Math.cos(a) * q, y - h / 2 + 0.03, Math.sin(a) * q], [r * 0.2, 0.05, r * 0.2])
      if (i % 2) bolas.push({ p: [Math.cos(a) * q, y - h / 2 - 0.02, Math.sin(a) * q], s: iguais(s(0.8, 1.15)) })
      else luzes.push({ p: [Math.cos(a + 0.2) * r * 0.62, y - h * 0.08, Math.sin(a + 0.2) * r * 0.62] })
    }
  }
  const estrela = Array.from({ length: 10 }, (_, i) => [
    Math.sin((i / 10) * DOIS_PI) * (i % 2 ? 0.055 : 0.13),
    Math.cos((i / 10) * DOIS_PI) * (i % 2 ? 0.055 : 0.13)
  ])
  perfil(estrela, 0.04, brilho('#ffd27a', 1.7), arvore, [0, 1.96, 0]).castShadow = false
  junta(arvore)
  lote(new T.SphereGeometry(0.045, 14, 10), mat('#ffffff', { roughness: 0.2, metalness: 0.35 }), bolas, ['#c8352c', '#d9a441', '#e8e2d6'], arvore)
  const pisca = brilho('#ffffff', 1.9)
  lote(new T.SphereGeometry(0.022, 8, 6), pisca, luzes, CORES, arvore).castShadow = false

  const presente = (x: number, z: number, w: number, h: number, ry: number, m: T.Material, fita: T.Material): void => {
    const k = grupo([CANTO[0] + x, 0, CANTO[2] + z], g, ry)
    pe(cx(w, h, w, 0.015), m, [0, h / 2, 0], k)
    pe(cx(w + 0.012, h + 0.008, 0.06, 0.005), fita, [0, h / 2, 0], k)
    pe(cx(0.06, h + 0.008, w + 0.012, 0.005), fita, [0, h / 2, 0], k)
    for (const l of [-1, 1]) pe(new T.TorusGeometry(0.045, 0.014, 8, 18), fita, [l * 0.045, h + 0.035, 0], k, [0, 0, l * 0.5])
  }
  presente(-0.55, 0.32, 0.3, 0.24, 0.4, VERM, LAT)
  presente(0.02, 0.62, 0.34, 0.2, -0.3, FOLHA, NEVE)
  presente(-0.42, 0.7, 0.2, 0.17, 0.9, mat('#d8c9a8'), VERM)

  // Guirlanda na coifa da janela, varal de luzes e neve no parapeito
  const guirlanda = grupo([-3.15, 3.98, -3.44], g)
  for (let i = 0; i < 16; i++) bola(guirlanda, FOLHA, [Math.cos((i / 16) * DOIS_PI) * 0.21, Math.sin((i / 16) * DOIS_PI) * 0.21, 0], [0.07, 0.07, 0.06])
  for (const l of [-1, 1]) bola(guirlanda, VERM, [l * 0.07, -0.21, 0.07], [0.08, 0.05, 0.03], [0, 0, l * 0.4])
  bola(guirlanda, VERM, [0, -0.21, 0.09], iguais(0.032))
  junta(guirlanda)
  for (let i = 0; i < 9; i++) bola(g, NEVE, [-3.9 + i * 0.19, 2.24, -3.46], [0.14, s(0.04, 0.08), 0.08])
  const a = luzinhas(g, varal(g, [-5.2, 4.85, -3.25], [5.2, 4.85, -3.25], 34, 0.32, 4), CORES)
  const b = luzinhas(g, varal(g, [-1.55, 0.93, -2.42], [1.7, 0.93, -2.42], 16, 0.13, 4), CORES)

  const gorros = chapeus((k) => {
    pe(new T.TorusGeometry(0.262, 0.056, 14, 36), NEVE, [0, 0, 0], k, [Math.PI / 2, 0, 0])
    rolo(
      k,
      VERM,
      [
        [0, 0, 0],
        [0.01, 0.14, -0.02],
        [0.05, 0.27, -0.05],
        [0.16, 0.34, -0.08],
        [0.29, 0.27, -0.08],
        [0.35, 0.15, -0.06]
      ],
      (u) => lerp(0.262, 0.035, Math.pow(u, 0.75)),
      40
    )
    bola(k, NEVE, [0.355, 0.1, -0.06], iguais(0.068))
  })
  const neve = noAr(g, new T.SphereGeometry(0.02, 6, 5), new T.MeshBasicMaterial({ color: '#dfe8f2' }), ['#ffffff'], 110, {
    sobe: -0.42,
    giro: 0,
    tamanho: [0.5, 1.2]
  })
  return {
    partes: [g, ...gorros],
    ceu: '#93a9d6',
    bancada: '#ffc27a',
    anima: (tempo, dt) => {
      neve(tempo, dt)
      pisca.color.setScalar(1.5 + Math.sin(tempo * 2.4) * 0.6)
      a.color.setScalar(1.6 + Math.sin(tempo * 1.7) * 0.4)
      b.color.setScalar(1.6 + Math.sin(tempo * 1.7 + 2) * 0.4)
    }
  }
}

/* ───────── Páscoa ───────── */
function pascoa(): Enfeite {
  const g = grupo()
  const s = sorteio(23)
  const PELO = mat('#e9e0d3', { roughness: 0.95 })
  const ROSA = mat('#e8a0ad', { roughness: 0.7 })
  const PALHA = mat('#c79a55', { roughness: 0.95 })
  const TONS = ['#c9a4ea', '#8fd0b8', '#f3cf6d', '#f0a3b4', '#8dbbe8'].map((c) => mat(c, { roughness: 0.4 }))
  const CREME = mat('#fff6e6', { roughness: 0.5 })
  const CHOCO = mat('#5a321d', { roughness: 0.35 })
  const ovo = (pai: T.Object3D, p: Ponto, e: number, i: number, rot: Ponto = [0, 0, 0]): void => {
    const k = grupo(p, pai)
    k.rotation.set(...rot)
    k.scale.setScalar(e)
    bola(k, TONS[i % TONS.length], [0, 0, 0], [0.1, 0.135, 0.1])
    // Faixa pintada e bolinhas em volta da casca
    pe(new T.TorusGeometry(0.099, 0.008, 6, 28), CREME, [0, 0.02, 0], k, [Math.PI / 2, 0, 0])
    for (let j = 0; j < 7; j++) bola(k, CREME, [Math.cos((j / 7) * DOIS_PI) * 0.09, -0.045, Math.sin((j / 7) * DOIS_PI) * 0.09], iguais(0.014))
  }
  const paisagem = grupo([0, 0, 0], g)
  // Cesta de ovos, ovos escondidos pela oficina e um ovo de chocolate na bancada
  const cesta = grupo([CANTO[0] + 0.45, 0, CANTO[2] - 0.05], paisagem)
  pe(cil(0.36, 0.27, 0.26, 22), PALHA, [0, 0.13, 0], cesta)
  for (const y of [0.05, 0.13, 0.21, 0.265]) pe(new T.TorusGeometry(0.275 + y * 0.34, 0.02, 8, 30), M.madeiraC, [0, y, 0], cesta, [Math.PI / 2, 0, 0])
  pe(new T.TorusGeometry(0.34, 0.024, 8, 30, Math.PI), M.madeiraC, [0, 0.26, 0], cesta)
  ;(
    [
      [0, 0.36, 0.06],
      [-0.17, 0.32, 0.07],
      [0.17, 0.33, 0.03],
      [-0.06, 0.33, -0.15],
      [0.1, 0.31, 0.2],
      [-0.11, 0.31, 0.21]
    ] as Ponto[]
  ).forEach((p, i) => ovo(cesta, p, 1.05, i, [s(-0.4, 0.4), 0, s(-0.5, 0.5)]))
  const escondidos: [Ponto, number][] = [
    [[0.62, 0.13, 1.35], 1],
    [[-1.15, 0.13, 0.95], 1.1],
    [[3.2, 0.13, 1.75], 1],
    [[0.9, 0.45, -2.62], 0.9],
    [[-1.35, 1.88, -3.02], 0.8],
    [[-3.5, 2.36, -3.42], 0.9]
  ]
  escondidos.forEach(([p, e], i) => ovo(paisagem, p, e, i + 1, [0, 0, s(-0.35, 0.35)]))
  const choco = grupo(BANCADA, paisagem)
  bola(choco, CHOCO, [0, 0.2, 0], [0.15, 0.2, 0.15])
  pe(new T.TorusGeometry(0.15, 0.014, 8, 30), ROSA, [0, 0.19, 0], choco, [Math.PI / 2, 0, 0])
  for (const l of [-1, 1]) bola(choco, ROSA, [l * 0.055, 0.21, 0.155], [0.055, 0.032, 0.02], [0, 0, l * 0.45])
  pe(cil(0.1, 0.12, 0.05, 18), LAT, [0, 0.025, 0], choco)
  // Tapetinho de capim com flores
  const capim: Peca[] = []
  for (let i = 0; i < 90; i++) {
    const a = s(0, DOIS_PI)
    const d = Math.sqrt(s(0, 1)) * 0.95
    capim.push({
      p: [CANTO[0] + Math.cos(a) * d, 0.05, CANTO[2] + 0.1 + Math.sin(a) * d * 0.7],
      r: [s(-0.3, 0.3), s(0, 3), s(-0.3, 0.3)],
      s: [1, s(0.6, 1.4), 1]
    })
  }
  lote(new T.ConeGeometry(0.022, 0.16, 5), mat('#ffffff'), capim, ['#5d8f4c', '#6fa257', '#4d7d44'], g)
  for (let i = 0; i < 7; i++) {
    const f = grupo([CANTO[0] + s(-0.85, 0.8), 0.13, CANTO[2] + s(-0.4, 0.75)], paisagem)
    for (let k = 0; k < 5; k++) bola(f, i % 2 ? ROSA : CREME, [Math.cos((k / 5) * DOIS_PI) * 0.03, 0, Math.sin((k / 5) * DOIS_PI) * 0.03], [0.024, 0.01, 0.024])
    bola(f, LAT, [0, 0.008, 0], iguais(0.015))
  }
  junta(paisagem)

  const coelho = (p: Ponto, e: number, ry: number): { g: T.Group; orelhas: T.Group[]; y: number } => {
    const k = grupo(p, g, ry)
    k.scale.setScalar(e)
    bola(k, PELO, [0, 0.2, -0.04], [0.19, 0.2, 0.23])
    bola(k, PELO, [0, 0.17, -0.27], iguais(0.075))
    bola(k, PELO, [0, 0.42, 0.12], [0.15, 0.14, 0.145])
    for (const l of [-1, 1]) {
      bola(k, PELO, [l * 0.12, 0.05, 0.08], [0.06, 0.045, 0.11])
      bola(k, PELO, [l * 0.045, 0.385, 0.24], [0.05, 0.042, 0.04])
      bola(k, preto, [l * 0.072, 0.45, 0.235], [0.02, 0.028, 0.014])
    }
    bola(k, ROSA, [0, 0.415, 0.268], [0.022, 0.016, 0.014])
    const orelhas = [-1, 1].map((l) => {
      const o = vivo(grupo([l * 0.06, 0.52, 0.08], k))
      bola(o, PELO, [l * 0.015, 0.15, 0], [0.045, 0.17, 0.03])
      bola(o, ROSA, [l * 0.015, 0.15, 0.018], [0.024, 0.125, 0.018])
      return junta(o)
    })
    junta(k)
    return { g: k, orelhas, y: p[1] }
  }
  const bichos = [coelho([CANTO[0] - 0.25, 0, CANTO[2] + 0.4], 1, -0.55), coelho([CANTO[0] + 0.28, 0, CANTO[2] + 0.72], 0.62, -0.9)]

  const orelhudos = chapeus((k) => {
    pe(new T.TorusGeometry(0.27, 0.02, 10, 36, Math.PI), PELO, [0, -0.1, 0], k)
    for (const l of [-1, 1]) {
      bola(k, PELO, [l * 0.12, 0.29, 0], [0.07, 0.2, 0.045], [0, 0, -l * 0.16])
      bola(k, ROSA, [l * 0.12, 0.29, 0.024], [0.038, 0.15, 0.03], [0, 0, -l * 0.16])
    }
  })
  const petalas = noAr(g, new T.CircleGeometry(0.03, 7), new T.MeshBasicMaterial({ side: T.DoubleSide }), ['#e6b8d8', '#cdb4ea', '#f2dba0'], 46, {
    sobe: -0.2,
    giro: 1.4,
    tamanho: [0.6, 1.2]
  })
  return {
    partes: [g, ...orelhudos],
    ceu: '#a99ad0',
    bancada: '#ffc79a',
    anima: (tempo, dt) => {
      petalas(tempo, dt)
      bichos.forEach((b, i) => {
        // Dois pulinhos de tempos em tempos; no resto, só as orelhas mexem.
        const f = (tempo + i * 1.9) % 5
        b.g.position.y = b.y + (f < 0.9 ? Math.abs(Math.sin((f / 0.45) * Math.PI)) * 0.16 : 0)
        b.orelhas.forEach((o, k) => (o.rotation.z = (k ? -1 : 1) * (0.12 + Math.sin(tempo * 2.3 + i + k) * 0.05)))
      })
    }
  }
}

/* ───────── Dia dos Namorados ───────── */
function namorados(): Enfeite {
  const g = grupo()
  const s = sorteio(31)
  const ROSA = mat('#e8607f', { roughness: 0.4 })
  const VERM = mat('#b81f3c', { roughness: 0.5 })
  const FOLHA = mat('#3f7a4a')
  const CREME = mat('#f5e6dc', { roughness: 0.5 })
  const parado = grupo([0, 0, 0], g)

  const flutua = baloes(g, [CANTO[0] + 0.25, 0, CANTO[2] - 0.1], coracao(0.27, 0.35), ['#d92f55', '#f07a97', '#f4b3c2', '#c4203f', '#ee5f82'])
  // Ursinho com um coração, sentado perto dos balões
  const URSO = mat('#a8714a', { roughness: 0.95 })
  const urso = grupo([CANTO[0] - 0.2, 0, CANTO[2] + 0.45], parado, -0.5)
  bola(urso, URSO, [0, 0.2, 0], [0.18, 0.2, 0.16])
  bola(urso, URSO, [0, 0.46, 0.02], [0.15, 0.14, 0.135])
  bola(urso, CREME, [0, 0.43, 0.13], [0.06, 0.05, 0.05])
  bola(urso, preto, [0, 0.445, 0.178], [0.02, 0.015, 0.012])
  for (const l of [-1, 1]) {
    bola(urso, URSO, [l * 0.11, 0.58, 0], [0.05, 0.05, 0.035])
    bola(urso, preto, [l * 0.055, 0.49, 0.14], iguais(0.016))
    bola(urso, URSO, [l * 0.13, 0.06, 0.14], [0.07, 0.075, 0.12])
    bola(urso, URSO, [l * 0.15, 0.25, 0.1], [0.055, 0.055, 0.11], [0, -l * 0.5, 0])
  }
  pe(coracao(0.17, 0.35), VERM, [0, 0.24, 0.2], urso)
  // Rosas na bancada, velas e pétalas pelo chão
  const vaso = grupo(BANCADA, parado)
  pe(cil(0.075, 0.05, 0.19, 18), CREME, [0, 0.095, 0], vaso)
  for (let i = 0; i < 7; i++) {
    const a = (i / 6) * DOIS_PI
    const q = i === 6 ? 0 : 0.105
    const topo: Ponto = [Math.cos(a) * q, 0.38 + (i % 2) * 0.05 + (i === 6 ? 0.06 : 0), Math.sin(a) * q]
    rolo(vaso, FOLHA, [[0, 0.15, 0], [topo[0] * 0.6, 0.28, topo[2] * 0.6], topo], () => 0.007, 10)
    const cor = i % 3 === 0 ? ROSA : VERM
    bola(vaso, cor, topo, [0.052, 0.046, 0.052])
    pe(new T.TorusGeometry(0.034, 0.014, 8, 16), cor, [topo[0], topo[1] + 0.02, topo[2]], vaso, [Math.PI / 2 - 0.25, 0, a])
  }
  const chamas: T.Mesh[] = []
  for (const [x, y, z, h] of [
    [0.38, 1.01, -2.58, 0.16],
    [CANTO[0] - 0.8, 0, CANTO[2] + 0.36, 0.13],
    [CANTO[0] - 0.72, 0, CANTO[2] + 0.75, 0.1],
    [CANTO[0] - 0.62, 0, CANTO[2] + 0.55, 0.2]
  ]) {
    pe(cil(0.045, 0.05, h, 16), CREME, [x, y + h / 2, z], parado)
    const c = pe(new T.SphereGeometry(0.022, 10, 8), brilho('#ffb65c', 2.2), [x, y + h + 0.045, z], g)
    c.castShadow = false
    chamas.push(c)
  }
  junta(parado)
  const petalas: Peca[] = Array.from({ length: 80 }, () => ({
    p: [s(-1.8, 3.4), 0.012, s(0.5, 2.6)],
    r: [-Math.PI / 2 + s(-0.2, 0.2), s(-0.2, 0.2), s(0, 6)],
    s: [1, s(0.6, 1), 1]
  }))
  lote(new T.CircleGeometry(0.045, 9), mat('#ffffff', { side: T.DoubleSide }), petalas, ['#c92a4b', '#e8708c', '#a81c39'], g).castShadow = false

  // Varal de corações na parede, na bancada e um grande na coifa da fornalha
  const pendura = (a: Ponto, b: Ponto, n: number, barriga: number, voltas: number, e: number): void => {
    lote(
      coracao(e, 0.3),
      mat('#ffffff', { roughness: 0.45, emissive: '#7a1530', emissiveIntensity: 0.35 }),
      varal(g, a, b, n, barriga, voltas).map(([x, y, z]) => ({ p: [x, y - e * 0.45, z + 0.02] })),
      ['#e0355a', '#f08aa3', '#c4203f'],
      g
    )
  }
  pendura([-5.2, 4.85, -3.25], [5.2, 4.85, -3.25], 24, 0.3, 4, 0.2)
  pendura([-1.55, 0.93, -2.42], [1.7, 0.93, -2.42], 12, 0.12, 3, 0.12)
  const grande = vivo(grupo([2.55, 2.75, -1.05], g, -0.87))
  const mGrande = mat('#ff4f78', { roughness: 0.35, emissive: '#ff2a5c', emissiveIntensity: 0.5 })
  pe(coracao(0.5, 0.25), mGrande, [0, 0, 0], grande).castShadow = false

  const tiaras = chapeus((k) => {
    pe(new T.TorusGeometry(0.27, 0.018, 10, 36, Math.PI), VERM, [0, -0.1, 0], k)
    for (const l of [-1, 1]) {
      rolo(
        k,
        LAT,
        Array.from({ length: 19 }, (_, i) => [l * (0.1 + i * 0.003) + Math.cos(i * 1.1) * 0.018, 0.13 + i * 0.0085, Math.sin(i * 1.1) * 0.018] as Ponto),
        () => 0.006,
        50
      )
      pe(coracao(0.15, 0.4), ROSA, [l * 0.16, 0.36, 0], k, [0, 0, -l * 0.2])
    }
  })
  const sobem = noAr(g, coracao(0.075, 0.25), brilho('#ffffff', 1.05), ['#ff4f78', '#ff8aa6', '#d92a50'], 42, { sobe: 0.24, giro: 0.5, tamanho: [0.5, 1.35] })
  return {
    partes: [g, ...tiaras],
    ceu: '#c98aa8',
    bancada: '#ff8f9c',
    anima: (tempo, dt) => {
      flutua(tempo)
      sobem(tempo, dt)
      // Bate como coração: duas batidas e uma pausa
      const f = tempo % 1.5
      const bate = f < 0.5 ? Math.sin((f / 0.25) * Math.PI) ** 2 : 0
      grande.scale.setScalar(1 + bate * 0.07)
      mGrande.emissiveIntensity = 0.4 + bate * 0.7
      chamas.forEach((c, i) => c.scale.set(1, 1.7 + Math.sin(tempo * 9 + i * 2) * 0.25, 1))
    }
  }
}

/* ───────── Halloween ───────── */
function halloween(): Enfeite {
  const g = grupo()
  const s = sorteio(43)
  const CASCA = mat('#d9691c', { roughness: 0.55 })
  const TALO = mat('#5b6b2f')
  const ROXO = mat('#4a2f63', { roughness: 0.8 })
  const acesas = brilho('#ffb03a', 1.8)
  const parado = grupo([0, 0, 0], g)
  const abobora = (p: Ponto, e: number, ry: number, cara = true): void => {
    const k = grupo(p, parado, ry)
    k.scale.setScalar(e)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * DOIS_PI
      bola(k, CASCA, [Math.cos(a) * 0.14, 0.22, Math.sin(a) * 0.14], [0.15, 0.22, 0.15])
    }
    rolo(
      k,
      TALO,
      [
        [0, 0.4, 0],
        [0.01, 0.5, 0],
        [0.06, 0.56, 0.02]
      ],
      (u) => lerp(0.04, 0.025, u),
      12
    )
    if (!cara) return
    const luz = (pts: number[][], x: number, y: number): void => void (perfil(pts, 0.03, acesas, k, [x, y, 0.272], [-0.08, 0, 0], [], 0).castShadow = false)
    for (const l of [-1, 1])
      luz(
        [
          [-0.05, 0],
          [0.05, 0],
          [l * -0.015, 0.075]
        ],
        l * 0.095,
        0.26
      )
    luz(
      [
        [-0.02, 0],
        [0.02, 0],
        [0, 0.035]
      ],
      0,
      0.215
    )
    luz(
      [
        [-0.15, 0.06],
        [-0.08, 0.035],
        [-0.05, 0.055],
        [-0.02, 0.03],
        [0.02, 0.03],
        [0.05, 0.055],
        [0.08, 0.035],
        [0.15, 0.06],
        [0.09, -0.02],
        [0.04, -0.005],
        [0, -0.035],
        [-0.04, -0.005],
        [-0.09, -0.02]
      ],
      0,
      0.12
    )
  }
  abobora([CANTO[0] + 0.05, 0, CANTO[2] + 0.15], 1.45, -0.35)
  abobora([CANTO[0] - 0.55, 0, CANTO[2] + 0.55], 0.85, -0.1)
  abobora([CANTO[0] + 0.62, 0, CANTO[2] + 0.55], 0.7, -0.5, false)
  abobora([BANCADA[0], BANCADA[1], BANCADA[2]], 0.62, 0)
  junta(parado)

  // Teias nos cantos e na janela
  const teia = (p: Ponto, r: number, a0: number, a1: number): void => {
    const pts: number[] = []
    const n = 5
    const em = (i: number, q: number): Ponto => [Math.cos(lerp(a0, a1, i / n)) * q, Math.sin(lerp(a0, a1, i / n)) * q, 0]
    for (let i = 0; i <= n; i++) pts.push(0, 0, 0, ...em(i, r))
    for (let v = 1; v <= 5; v++) for (let i = 0; i < n; i++) pts.push(...em(i, (r * v) / 5.3), ...em(i + 1, (r * v) / 5.3))
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    const l = new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#b9b2c9', transparent: true, opacity: 0.6 }))
    l.position.set(...p)
    g.add(l)
  }
  teia([-3.86, 3.8, -3.42], 0.75, -Math.PI / 2, 0)
  teia([-1.62, 3.98, -3.32], 0.7, -Math.PI / 2, 0)
  teia([2.2, 3.98, -3.32], 0.62, Math.PI, Math.PI * 1.5)
  const aranha = vivo(grupo([1.95, 3.4, -3.1], g))
  pe(cil(0.003, 0.003, 1.6, 5), M.lamina, [0, 0.8, 0], aranha)
  bola(aranha, preto, [0, 0, 0], [0.08, 0.075, 0.08])
  bola(aranha, preto, [0, -0.07, 0.04], iguais(0.05))
  for (const l of [-1, 1])
    for (let i = 0; i < 4; i++)
      rolo(
        aranha,
        preto,
        [
          [l * 0.05, -0.02, 0],
          [l * 0.14, 0.05 - i * 0.03, 0.04],
          [l * 0.18, -0.06 - i * 0.03, 0.05]
        ],
        () => 0.007,
        8
      )
  junta(aranha)

  // Fantasminha que espia por cima da lousa
  const LENCOL = new T.MeshStandardMaterial({
    color: '#dfe3f2',
    roughness: 0.9,
    emissive: '#7f86b8',
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.82
  })
  const fantasma = vivo(grupo([3.1, 1.5, 0.3], g, -0.3))
  pe(
    new T.LatheGeometry(
      [
        [0, 0.34],
        [0.12, 0.31],
        [0.2, 0.2],
        [0.22, 0.02],
        [0.25, -0.26]
      ].map(([x, y]) => new T.Vector2(x, y)),
      26
    ),
    LENCOL,
    [0, 0, 0],
    fantasma
  )
  for (let i = 0; i < 8; i++) bola(fantasma, LENCOL, [Math.cos((i / 8) * DOIS_PI) * 0.2, -0.27, Math.sin((i / 8) * DOIS_PI) * 0.2], [0.075, 0.07, 0.075])
  for (const l of [-1, 1]) bola(fantasma, preto, [l * 0.07, 0.12, 0.2], [0.026, 0.042, 0.015])
  bola(fantasma, preto, [0, 0.03, 0.215], [0.026, 0.034, 0.012])

  const ASA = mat('#2c2236', { side: T.DoubleSide, roughness: 0.9 })
  const morcegos = Array.from({ length: 7 }, (_, i) => {
    const b = vivo(grupo([0, 0, 0], g))
    b.scale.setScalar(s(0.75, 1.2))
    bola(b, ASA, [0, 0, 0], [0.05, 0.07, 0.045])
    bola(b, ASA, [0, 0.075, 0.01], iguais(0.042))
    for (const l of [-1, 1]) {
      pe(new T.ConeGeometry(0.014, 0.045, 6), ASA, [l * 0.024, 0.12, 0.01], b)
      bola(b, acesas, [l * 0.016, 0.08, 0.048], iguais(0.007)).castShadow = false
    }
    const asas = [-1, 1].map((l) => {
      const a = grupo([l * 0.035, 0.01, 0], b)
      perfil(
        [
          [0, 0.04],
          [l * 0.12, 0.1],
          [l * 0.27, 0.05],
          [l * 0.21, -0.03],
          [l * 0.15, 0],
          [l * 0.1, -0.05],
          [l * 0.05, -0.01],
          [0, -0.04]
        ],
        0.004,
        ASA,
        a,
        [0, 0, 0],
        undefined,
        [],
        0
      )
      return a
    })
    return { b, asas, f: i * 0.9, r: s(1.2, 3), y: s(2.7, 4.2), v: s(0.25, 0.45) }
  })
  const chapeusBruxa = chapeus((k) => {
    pe(cil(0.42, 0.43, 0.025, 34), ROXO, [0, 0.015, 0], k)
    rolo(
      k,
      ROXO,
      [
        [0, 0.02, 0],
        [0, 0.18, -0.01],
        [0.02, 0.36, -0.03],
        [0.1, 0.5, -0.06]
      ],
      (u) => lerp(0.262, 0.018, Math.pow(u, 0.8)),
      36
    )
    pe(new T.TorusGeometry(0.25, 0.03, 10, 34), CASCA, [0, 0.06, 0], k, [Math.PI / 2, 0, 0])
    pe(cx(0.1, 0.09, 0.02, 0.008), LAT, [0, 0.07, 0.275], k)
  })
  return {
    partes: [g, ...chapeusBruxa],
    ceu: '#8a6bc4',
    bancada: '#c07aff',
    anima: (tempo) => {
      acesas.color.set('#ffb03a').multiplyScalar(1.7 + Math.sin(tempo * 8) * 0.18 + Math.sin(tempo * 13.7) * 0.15)
      aranha.position.y = 3.3 + Math.sin(tempo * 0.6) * 0.35
      fantasma.position.set(3.1 + Math.sin(tempo * 0.35) * 0.35, 1.75 + Math.sin(tempo * 1.2) * 0.12, 0.3)
      fantasma.rotation.z = Math.sin(tempo * 0.9) * 0.08
      for (const m of morcegos) {
        const a = tempo * m.v + m.f
        m.b.position.set(0.8 + Math.cos(a) * m.r, m.y + Math.sin(tempo * 1.6 + m.f) * 0.18, -0.9 + Math.sin(a) * m.r * 0.55)
        m.b.rotation.y = -a
        m.asas.forEach((x, i) => (x.rotation.y = (i ? 1 : -1) * Math.sin(tempo * 13 + m.f) * 0.85))
      }
    }
  }
}

/* ───────── Ano-novo ───────── */
function anoNovo(): Enfeite {
  const g = grupo()
  const OURO = mat('#e2b04a', { metalness: 0.9, roughness: 0.28 })
  const VIDRO = mat('#dfe8ee', { roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.4 })
  const GARRAFA = mat('#1f4a35', { roughness: 0.2 })
  const parado = grupo([0, 0, 0], g)
  const hoje = new Date()
  // Em dezembro a placa já é do ano que vem.
  placa(parado, [CANTO[0] - 0.12, 0, CANTO[2] + 0.35], ['Feliz', String(hoje.getMonth() === 11 ? hoje.getFullYear() + 1 : hoje.getFullYear())], '#ffd777')
  const flutua = baloes(g, [CANTO[0] + 0.55, 0, CANTO[2] - 0.15], new T.SphereGeometry(0.17, 24, 18).scale(1, 1.15, 1), [
    '#e2b04a',
    '#dfe3ea',
    '#2f4f9a',
    '#f0cf86',
    '#5a78c8'
  ])
  const brinde = grupo(BANCADA, parado)
  pe(cil(0.055, 0.055, 0.24, 18), GARRAFA, [0, 0.12, 0], brinde)
  pe(cil(0.02, 0.053, 0.1, 18), GARRAFA, [0, 0.29, 0], brinde)
  pe(cil(0.024, 0.026, 0.1, 14), OURO, [0, 0.37, 0], brinde)
  pe(cx(0.08, 0.08, 0.02, 0.005), OURO, [0, 0.13, 0.05], brinde)
  for (const x of [-0.16, 0.15]) {
    pe(cil(0.035, 0.018, 0.13, 16), OURO, [x, 0.175, 0.06], brinde)
    pe(cil(0.04, 0.036, 0.03, 16), VIDRO, [x, 0.25, 0.06], brinde)
    pe(cil(0.006, 0.006, 0.1, 8), VIDRO, [x, 0.06, 0.06], brinde)
    pe(cil(0.036, 0.036, 0.008, 16), VIDRO, [x, 0.006, 0.06], brinde)
  }
  junta(parado)
  const luz = luzinhas(g, varal(g, [-5.2, 4.85, -3.25], [5.2, 4.85, -3.25], 40, 0.3, 5), ['#ffd777', '#ffe9b8', '#9db8ff'])
  const luz2 = luzinhas(g, varal(g, [-1.55, 0.93, -2.42], [1.7, 0.93, -2.42], 18, 0.12, 4), ['#ffd777', '#9db8ff'])

  // Fogos do lado de fora: na frente do céu pintado, por trás da grade da janela
  const RAIOS = 26
  const CORES = ['#ffd777', '#ff7a8a', '#8fc0ff', '#a6f0c0']
  const fogos = [0, 1, 2].map((i) => {
    const m = brilho('#ffffff', 1)
    const im = lote(
      new T.SphereGeometry(0.011, 6, 5),
      m,
      Array.from({ length: RAIOS }, () => ({ p: [0, 0, 0] })),
      ['#ffffff'],
      g
    )
    im.castShadow = im.receiveShadow = false
    im.frustumCulled = false
    return { im, m, f: i * 0.75, vez: -1, x: 0, y: 0, cor: CORES[i] }
  })
  const aux = new T.Object3D()
  const chapeuzinhos = chapeus((k) => {
    pe(new T.ConeGeometry(0.2, 0.46, 26), mat('#2f4f9a', { roughness: 0.4 }), [0, 0.26, 0], k)
    for (const [y, r] of [
      [0.09, 0.183],
      [0.21, 0.13],
      [0.33, 0.078]
    ])
      pe(new T.TorusGeometry(r, 0.014, 8, 28), OURO, [0, y, 0], k, [Math.PI / 2, 0, 0])
    for (let i = 0; i < 9; i++) bola(k, OURO, [Math.cos(i * 2.4) * 0.035, 0.5 + (i % 3) * 0.02, Math.sin(i * 2.4) * 0.035], iguais(0.028))
  })
  const confete = noAr(
    g,
    new T.PlaneGeometry(0.045, 0.028),
    new T.MeshStandardMaterial({ side: T.DoubleSide, metalness: 0.4, roughness: 0.4 }),
    ['#e2b04a', '#f4e2b0', '#5a78c8', '#d8dde6', '#d9536a'],
    90,
    { sobe: -0.34, giro: 3.2, tamanho: [0.7, 1.3] }
  )
  return {
    partes: [g, ...chapeuzinhos],
    ceu: '#7f95d8',
    bancada: '#ffd28a',
    anima: (tempo, dt) => {
      flutua(tempo)
      confete(tempo, dt)
      luz.color.setScalar(1.7 + Math.sin(tempo * 2.1) * 0.4)
      luz2.color.setScalar(1.7 + Math.sin(tempo * 2.1 + 1.5) * 0.4)
      for (const f of fogos) {
        const t = (tempo + f.f) / 2.2
        const vez = Math.floor(t)
        const u = t - vez
        if (vez !== f.vez) {
          f.vez = vez
          f.x = -3.15 + Math.sin(vez * 7.3 + f.f * 5) * 0.42
          f.y = 3.25 + Math.cos(vez * 3.7 + f.f) * 0.28
          f.cor = CORES[(vez + Math.round(f.f * 4)) % CORES.length]
        }
        const r = 0.34 * (1 - (1 - u) ** 3)
        f.m.color.set(f.cor).multiplyScalar(2.4 * (1 - u))
        for (let i = 0; i < RAIOS; i++) {
          const a = (i / RAIOS) * DOIS_PI * 2
          const q = r * (i % 2 ? 1 : 0.62)
          const x = f.x + Math.cos(a) * q
          const y = f.y + Math.sin(a) * q - u * u * 0.12
          aux.position.set(x, y, -3.612)
          // O que passa da moldura não aparece: o céu acaba ali.
          aux.scale.setScalar(Math.abs(x + 3.15) < 0.68 && Math.abs(y - 3.02) < 0.77 ? 1.5 * (1 - u) + 0.2 : 0)
          aux.updateMatrix()
          f.im.setMatrixAt(i, aux.matrix)
        }
        f.im.instanceMatrix.needsUpdate = true
      }
    }
  }
}

/* ───────── Lava ───────── */
function lava(): Enfeite {
  const g = grupo()
  const s = sorteio(59)
  const ROCHA = mat('#2a1d1a', { flatShading: true, roughness: 0.95 })
  const uLava = { t: { value: 0 } }
  const mLava = new T.ShaderMaterial({
    uniforms: uLava,
    vertexShader: 'varying vec2 p;void main(){vec4 m=modelMatrix*vec4(position,1.);p=m.xz;gl_Position=projectionMatrix*viewMatrix*m;}',
    fragmentShader: `uniform float t;varying vec2 p;
    float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){float a=n(p*3.+vec2(t*.13,t*.09))*.6+n(p*7.-vec2(t*.1,t*.16))*.4;
      vec3 c=mix(vec3(.16,.02,.01),vec3(1.1,.2,.02),smoothstep(.3,.55,a));c=mix(c,vec3(2.1,.95,.2),smoothstep(.55,.8,a));gl_FragColor=vec4(c,1.);}`
  })
  // Rachaduras no piso: faixas finas de lava em zigue-zague
  const racha = (x: number, z: number, angulo: number, n: number, larg: number): void => {
    const forma: number[][] = []
    const volta: number[][] = []
    for (let i = 0; i <= n; i++) {
      const w = larg * Math.sin((i / n) * Math.PI) * s(0.7, 1.2) + 0.006
      const d = s(-0.11, 0.11)
      forma.push([i * 0.22, d + w])
      volta.unshift([i * 0.22, d - w])
    }
    const geo = new T.ShapeGeometry(new T.Shape([...forma, ...volta].map(([a, b]) => new T.Vector2(a, b))))
    const m = pe(geo, mLava, [x, 0.014, z], g, [-Math.PI / 2, 0, angulo])
    m.castShadow = m.receiveShadow = false
  }
  racha(CANTO[0] - 0.1, CANTO[2] + 0.2, 2.9, 9, 0.05)
  racha(CANTO[0] + 0.1, CANTO[2] + 0.1, -0.5, 8, 0.05)
  racha(CANTO[0], CANTO[2] + 0.2, -1.8, 6, 0.045)
  racha(-0.9, 0.9, 0.35, 9, 0.04)
  racha(-0.9, 0.9, -2.2, 7, 0.04)
  // Vulcãozinho no canto, com rochas em volta
  const v = grupo([CANTO[0] + 0.1, 0, CANTO[2] + 0.1], g)
  pe(
    new T.CylinderGeometry(0.2, 0.72, 0.72, 11, 3, true),
    new T.MeshStandardMaterial({ color: '#2a1d1a', flatShading: true, roughness: 0.95, side: T.DoubleSide }),
    [0, 0.36, 0],
    v
  )
  const boca3 = pe(new T.CircleGeometry(0.19, 20), mLava, [0, 0.66, 0], v, [-Math.PI / 2, 0, 0])
  boca3.castShadow = false
  for (const a of [0.9, 2.1, 1.45]) {
    const c = Math.cos(a)
    const z = Math.sin(a)
    rolo(
      v,
      mLava,
      [
        [c * 0.19, 0.72, z * 0.19],
        [c * 0.33, 0.52, z * 0.33],
        [c * 0.53, 0.26, z * 0.53],
        [c * 0.75, 0.03, z * 0.75]
      ],
      (u) => lerp(0.05, 0.035, u),
      20
    ).castShadow = false
  }
  const pedras: Peca[] = Array.from({ length: 24 }, () => {
    const a = s(0, DOIS_PI)
    const d = s(0.7, 1.15)
    return { p: [CANTO[0] + 0.1 + Math.cos(a) * d, 0.05, CANTO[2] + 0.1 + Math.sin(a) * d * 0.8], r: [s(0, 3), s(0, 3), 0], s: iguais(s(0.6, 1.7)) }
  })
  lote(new T.IcosahedronGeometry(0.1, 0), ROCHA, pedras, ['#ffffff', '#d8c8c0'], g)
  const chifres = chapeus((k) => {
    for (const l of [-1, 1])
      rolo(
        k,
        mat('#7a1f12', { roughness: 0.35, emissive: '#ff4a10', emissiveIntensity: 0.25 }),
        [
          [l * 0.15, 0.02, 0.02],
          [l * 0.23, 0.12, 0.03],
          [l * 0.23, 0.24, 0.05]
        ],
        (u) => lerp(0.06, 0.008, u),
        24
      )
  })
  const fagulhas = noAr(g, new T.SphereGeometry(0.012, 6, 5), brilho('#ff7a24', 2.4), ['#ffffff', '#ffb080'], 90, { sobe: 0.6, giro: 0, tamanho: [0.4, 1.2] })
  return {
    partes: [g, ...chifres],
    ceu: '#a8553a',
    bancada: '#ff5a24',
    anima: (tempo, dt) => {
      uLava.t.value = tempo
      fagulhas(tempo, dt)
    }
  }
}

const MONTAR: Record<ComTema, () => Enfeite> = { neve: natal, ovos: pascoa, coracoes: namorados, morcegos: halloween, fogos: anoNovo, lava }
const montados = new Map<ComTema, Enfeite>()
let atual: Enfeite | null = null

/** Troca os enfeites da oficina. Devolve as cores das luzes (ou null, na oficina de sempre). */
export function poeEnfeites(ambiente: Ambiente): { ceu: string; bancada: string } | null {
  if (atual) for (const p of atual.partes) p.visible = false
  atual = null
  if (ambiente === 'nenhum') return null
  atual = montados.get(ambiente) ?? MONTAR[ambiente]()
  montados.set(ambiente, atual)
  for (const p of atual.partes) p.visible = true
  atual.anima(1, 0)
  return atual
}

export function animaEnfeites(tempo: number, dt: number): void {
  if (!calmo) atual?.anima(tempo, dt)
}
