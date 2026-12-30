import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import type { Tela } from '../components/Sidebar'
import type { IdRank } from '../../../shared/ranks'
import type { Ambiente } from '../../../shared/temas'
import { barba, bocao, boquinha, braco, cabeca, carga, corpo, dir, esq, fag, mBarra, martelo, olhos, pa, pernas, sobr, tenaz, topete, trofeu } from './bras'
import {
  A,
  BANCO,
  FR,
  METAIS,
  TOPO,
  YA,
  YC,
  YF,
  big,
  boca,
  brasas,
  ceu,
  chamas,
  lampada,
  luzBancada,
  luzF,
  luzGolpe,
  mBig,
  marteloParado,
  spotF,
  uFogo
} from './cenario'
import { desenhaLousa, desenhaMonitor, desenhaPergaminho, type ColunaNaLousa } from './desenhos'
import { animaEnfeites, poeEnfeites } from './enfeites'
import {
  IDS_OBJETO,
  ORDEM,
  QH,
  QW,
  bau,
  cavalete,
  encaixa,
  engrenagens,
  ferramentas,
  mOlhoR,
  minis,
  obj,
  pagina,
  pc,
  pergaminho,
  poeRanks,
  q0,
  qCasa,
  quadro,
  robo,
  type IdObjeto
} from './objetos'
import { fai, moveFaiscas, movePoeira, solta } from './particulas'
import { M, V, calmo, cam, cena, clamp, cx, lerp, pe, suave } from './pecas'

/**
 * Motor da oficina: anima o Brás e os objetos, cuida da câmera, da pausa e do
 * desenho. É decoração viva: recebe o estado pronto e só devolve qual tela
 * abrir quando alguém clica num objeto. Não lê nem guarda o que se digita.
 */

/** O que o Brás está fazendo, a partir do estado da IA. */
export type Modo = 'martelar' | 'fornalha' | 'esperar' | 'descansar'

export interface DadosOficina {
  modo: Modo
  colunas: ColunaNaLousa[]
  /** Linhas curtas do monitor: só o estado da IA. */
  monitor: string[]
  forjados: number
  xp: number
  skin: IdRank
  /** Há alguma automação ligada: o robô faz a ronda. */
  bots: boolean
  ambiente: Ambiente
}
/** O que dá para clicar na cena: uma tela do app ou o próprio Brás. */
export type Alvo = Tela | 'mascote'

/** Ferramentas que já estão na parede antes do primeiro card forjado. */
const FERRAMENTAS_DE_CASA = 5
const TG = Math.tan(T.MathUtils.degToRad(18))
/** Intervalo mínimo entre quadros, em ms: na Home, atrás de outra tela e sem foco na janela. */
const RITMO = { home: 32, fundo: 48, longe: 95, calmo: 240 }

const canvas = document.createElement('canvas')
const r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' })
r.shadowMap.enabled = true
r.shadowMap.type = T.PCFShadowMap
r.shadowMap.autoUpdate = false
r.toneMapping = T.ACESFilmicToneMapping
r.toneMappingExposure = 1.12
cena.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture

const dados: DadosOficina = { modo: 'descansar', colunas: [], monitor: [], forjados: 0, xp: 0, skin: 'ferro', bots: false, ambiente: 'nenhum' }
let telaAtual: Tela = 'home'
let olhar: { alvo: Exclude<Tela, 'home'>; t: number } | null = null
let aoAbrir: (tela: Tela) => void = () => undefined
let tempo = 0,
  festa = 0,
  calor = 0.35,
  calorBarra = 0.4,
  digitouAte = 0

/* ───────── Objetos ───────── */
const abre01: Record<IdObjeto, number> = { diario: 0, contexto: 0, evolucao: 0, automacoes: 0, seguranca: 0, config: 0 }
let viuPag = 0,
  giroEngrenagem = 0
function animaObjetos(dt: number): void {
  const k = calmo ? 1 : 1 - Math.exp(-dt * 5)
  const aberta = telaAtual === 'home' ? olhar?.alvo : telaAtual
  for (const i of IDS_OBJETO) abre01[i] = lerp(abre01[i], aberta === i ? 1 : 0, k)
  // Livro: uma página vira ao abrir e de tempos em tempos
  viuPag += calmo ? 0 : dt
  if (viuPag > 9) viuPag = 0
  pagina.visible = viuPag < 1.1 && !calmo
  pagina.rotation.z = suave(clamp(viuPag / 1.1, 0, 1)) * Math.PI * 0.94 + 0.09
  // Pergaminho: sobe do cesto e desenrola
  const c = pergaminho,
    a = abre01.contexto,
    h = lerp(0.05, 0.6, a)
  c.f.position.set(lerp(0, 0.36, a), lerp(0.495, 0.27, a), lerp(0.2, 0.6, a))
  c.f.rotation.x = lerp(-1.2, -0.08, a)
  c.varas[0].position.y = h / 2
  c.varas[1].position.y = -h / 2
  c.pano.scale.y = h
  c.pano.position.z = 0.012
  // Prateleira: a bigorna do rank atual pula, as outras só respiram
  const u = minis.findLastIndex((n) => n.on)
  minis.forEach((n, i) => {
    const f = i === u && !calmo ? abre01.evolucao : 0
    n.k.position.y = n.y + f * Math.abs(Math.sin(tempo * 2.6)) * 0.07
    n.k.rotation.y = f * Math.sin(tempo * 1.3) * 0.5
  })
  // Baú: a tampa abre e as chaves brilham lá dentro
  const b = bau
  obj.seguranca.position.z = -2.74 + suave(clamp(abre01.seguranca * 1.8, 0, 1)) * 0.54
  b.l.rotation.x = -1.75 * suave(clamp(abre01.seguranca * 1.8 - 0.8, 0, 1))
  b.brl.visible = abre01.seguranca > 0.03
  // Engrenagens
  const f = engrenagens
  giroEngrenagem += calmo ? 0 : dt * (0.35 + abre01.config * 1.3)
  let ant: (typeof f.es)[number] | null = null
  for (const q of f.es) {
    if (!ant) q.k.rotation.z = giroEngrenagem
    else {
      const fi = Math.atan2(q.p[1] - ant.p[1], q.p[0] - ant.p[0])
      q.k.rotation.z = fi + Math.PI + (ant.n * (fi - ant.k.rotation.z) - Math.PI) / q.n
    }
    ant = q
  }
  f.a.rotation.x = lerp(-0.38, 0.38, abre01.config)
  // Robô: ronda na frente da bigorna; para quando alguém olha para ele
  const g = obj.automacoes,
    r = robo,
    ligado = dados.bots,
    para = aberta === 'automacoes' || !ligado || calmo
  r.anda = lerp(r.anda, para ? 0 : 1, k)
  r.x += r.s * dt * 0.24 * r.anda
  if (r.x > 0.72) {
    r.x = 0.72
    r.s = -1
  }
  if (r.x < -0.75) {
    r.x = -0.75
    r.s = 1
  }
  g.position.set(r.x, 0, 1.62)
  g.rotation.y = lerp(g.rotation.y, r.s * 1.15 * (para ? 0 : 1), calmo ? 1 : 1 - Math.exp(-dt * 6))
  const ps = Math.sin(tempo * 9) * r.anda
  r.ps.forEach((p, i) => {
    p.rotation.x = (i ? -1 : 1) * ps * 0.5
    p.position.y = 0.14
  })
  r.c.position.y = 0.13 + Math.abs(ps) * 0.018 - (ligado ? 0 : 0.02)
  r.c.rotation.z = ps * 0.05
  r.ck.rotation.z += calmo || !ligado ? 0 : dt * 3
  r.h.rotation.set(ligado ? 0 : 0.32, ligado && para && !calmo ? Math.sin(tempo * 1.4) * 0.2 : 0, 0)
  r.bs[0].rotation.x = -ps * 0.6
  r.bs[1].rotation.x = ps * 0.6
  const ac = abre01.automacoes * (ligado ? 1 : 0)
  r.bs[1].rotation.z = ac * (2.5 + (calmo ? 0 : Math.sin(tempo * 8) * 0.25))
  mOlhoR.color.set('#ffc36b').multiplyScalar(ligado ? (tempo % 4.1 < 0.12 ? 0.3 : 1.5) : 0.12)
}

/* ───────── Animação do Brás ───────── */
// Uma pose é só um punhado de números; cada modo escreve a sua e o corpo persegue.
const base = () => ({
  y: 0,
  sq: 0,
  lean: 0,
  tw: 0,
  rl: 0,
  rx: -0.62,
  ry: 0.75,
  rz: 0.25,
  lx: 0.62,
  ly: 0.75,
  lz: 0.25,
  ma: 0.2,
  mb: 0,
  la: 0.2,
  lb: 0,
  olho: 1,
  boca: 0,
  cp: 0,
  cr: 0,
  px: 0.1,
  py: 0.85,
  pz: 0.5,
  pr: 0,
  sent: 0
})
type Lugar = 'A' | 'F' | 'B'
const pose = base(),
  pulo = { y: 0, v: 0 }
let fase = 0,
  golpeou = false,
  jogou = false,
  fer: 'martelo' | 'pa' | 'trofeu' | 'nada' = 'martelo',
  rota: Lugar[] = [],
  lugar: Lugar = 'A',
  yaw = YA,
  passo = 0,
  cutucao = 0
const LUG: Record<Lugar, T.Vector3> = { A, F: FR, B: BANCO }
const destino = (): Lugar => (festa > 0 ? 'A' : dados.modo === 'fornalha' ? 'F' : dados.modo === 'descansar' ? 'B' : 'A')
const pontoGolpe = (): T.Vector3 => big.localToWorld(V(-0.02, TOPO + 0.06, 0))

function animaBras(dt: number): void {
  const alvo = destino()
  if ((alvo !== lugar && !rota.length) || (rota.length && rota.at(-1) !== alvo)) {
    rota = lugar === 'A' || alvo === 'A' ? [alvo] : ['A', alvo]
    if (calmo) {
      fag.position.copy(LUG[alvo])
      lugar = alvo
      rota = []
      yaw = alvo === 'F' ? YF : alvo === 'B' ? -0.3 : YA
    }
  }
  const p = base(),
    resp = Math.sin(tempo * 2.1)
  p.sq = resp * 0.012
  let yAlvo = yaw
  if (rota.length) {
    const q = LUG[rota[0]],
      dx = q.x - fag.position.x,
      dz = q.z - fag.position.z,
      d = Math.hypot(dx, dz),
      v = Math.min(2 * dt, d)
    if (d < 0.02) {
      lugar = rota.shift() ?? 'A'
      fase = 0
    } else {
      fag.position.x += (dx / d) * v
      fag.position.z += (dz / d) * v
      yAlvo = Math.atan2(dx, dz)
    }
    passo += dt * 11
    p.y = Math.abs(Math.sin(passo)) * 0.07
    p.rl = Math.sin(passo) * 0.07
    p.lean = 0.1
    p.rz += Math.sin(passo) * 0.22
    p.lz -= Math.sin(passo) * 0.22
    p.ma = 0.9
    pernas.forEach((g, i) => (g.rotation.x = Math.sin(passo + i * Math.PI) * 0.75))
  } else {
    pernas.forEach((g) => (g.rotation.x = lerp(g.rotation.x, lugar === 'B' ? -1.2 + Math.sin(tempo * 2) * 0.1 : 0, 0.2)))
    if (festa > 0) {
      fer = 'trofeu'
      yAlvo = -0.05
      const j = Math.abs(Math.sin(tempo * 5.2))
      p.y = j * 0.34
      p.sq = (j - 0.45) * 0.12
      p.rx = -0.55
      p.ry = 1.5 + j * 0.08
      p.rz = 0.2
      p.lx = 0.62
      p.ly = 1.42
      p.lz = 0.15
      p.ma = 0
      p.boca = 1
      p.cp = -0.22
      if (pulo.y <= 0) pulo.v = 1.9
    } else if (dados.modo === 'martelar') {
      fer = 'martelo'
      yAlvo = YA
      fase += calmo ? 0 : dt / 1.12
      if (fase >= 1) {
        fase -= 1
        golpeou = false
      }
      const f = calmo ? 0.5 : fase
      let u = f < 0.5 ? suave(f / 0.5) : f < 0.6 ? 1 : f < 0.7 ? 1 - Math.pow((f - 0.6) / 0.1, 2) : f < 0.82 ? Math.sin(((f - 0.7) / 0.12) * Math.PI) * 0.16 : 0
      p.rx = lerp(-0.34, -0.66, u)
      p.ry = lerp(TOPO + 0.215, 1.6, u)
      p.rz = lerp(0.78, 0.02, u) + Math.sin(u * Math.PI) * 0.1
      p.ma = lerp(Math.PI / 2, -0.5, u)
      p.mb = lerp(0.72, 0, u)
      p.lx = 0.6
      p.ly = TOPO + 0.17
      p.lz = 0.76
      p.la = 0.2
      p.lb = -1.15
      p.lean = lerp(0.13, -0.09, u)
      p.tw = lerp(0.12, -0.3, u)
      p.sq = (u - 0.5) * 0.07
      p.cp = lerp(0.1, 0.16, u)
      p.olho = lerp(0.75, 1, u)
      if (!golpeou && f >= 0.715 && !calmo) {
        golpeou = true
        const g = pontoGolpe()
        solta(g, 26, 1)
        luzGolpe.position.copy(g).y += 0.25
        luzGolpe.intensity = 5
        calorBarra = 1
        pulo.v = 1.05
      }
    } else if (dados.modo === 'fornalha') {
      fer = 'pa'
      const v = 0.42 + calor * 0.28
      fase += calmo ? 0 : dt * v
      if (fase >= 1) {
        fase -= 1
        jogou = false
      }
      const f = calmo ? 0.6 : fase
      yAlvo = f < 0.36 || f > 0.84 ? YC : YF
      const q =
        f < 0.12
          ? [0.8, 0.62, 0.42]
          : f < 0.27
            ? [0.62, 0.46, 0.62]
            : f < 0.4
              ? [0.9, -0.02, 0.5]
              : f < 0.52
                ? [0.92, -0.05, 0.36]
                : f < 0.64
                  ? [1.02, -0.12, 0.78]
                  : f < 0.76
                    ? [1, 0.1, 0.72]
                    : [0.9, 0.2, 0.5]
      p.py = q[0]
      p.pr = q[1]
      p.pz = q[2]
      p.px = 0.06
      p.lean = f < 0.27 ? 0.24 : f > 0.52 && f < 0.76 ? 0.2 : 0.04
      p.cp = 0.06
      p.olho = 0.8
      carga.visible = f > 0.2 && f < 0.62
      if (!jogou && f >= 0.62 && !calmo) {
        jogou = true
        calor = Math.min(calor + 0.45, 1.3)
        solta(V(boca.x + 0.05, 1.05, boca.z + 0.05), 34, 0.8, 1.2)
      }
    } else if (dados.modo === 'esperar') {
      fer = 'martelo'
      yAlvo = -0.08
      p.lx = 0.66 + Math.sin(tempo * 7) * 0.13
      p.ly = 1.55
      p.lz = 0.2
      p.lb = 0
      p.rl = Math.sin(tempo * 7) * 0.025
      p.ry = 0.66
      p.ma = 2.6
      p.cr = 0.13 + Math.sin(tempo * 3.5) * 0.04
      p.boca = 0.7
    } else {
      fer = 'nada'
      yAlvo = -0.3
      p.sent = 1
      p.y = 0.2 + resp * 0.008
      p.rx = -0.2
      p.ry = 0.72
      p.rz = 0.56
      p.lx = 0.2
      p.ly = 0.72
      p.lz = 0.56
      p.olho = Math.sin(tempo * 0.45) > -0.2 ? 0.12 : 0.8
      p.lean = 0.05 + resp * 0.02
      p.cp = 0.24 + resp * 0.05
      p.cr = 0.07
    }
  }
  if (cutucao > 0) {
    cutucao -= dt
    p.y += Math.sin(clamp(cutucao / 0.45, 0, 1) * Math.PI) * 0.25
    p.boca = 1
  }
  if (tempo % 3.7 < 0.13) p.olho = 0.08
  const k = calmo ? 1 : 1 - Math.exp(-dt * (rota.length || dados.modo !== 'martelar' ? 11 : 32))
  for (const i of Object.keys(p) as (keyof typeof p)[]) pose[i] = lerp(pose[i], p[i], k)
  let dy = (yAlvo - yaw) % (Math.PI * 2)
  if (dy > Math.PI) dy -= Math.PI * 2
  if (dy < -Math.PI) dy += Math.PI * 2
  yaw += dy * (calmo ? 1 : 1 - Math.exp(-dt * 9))
  fag.rotation.y = yaw

  const o = pose
  corpo.position.y = 0.2 + o.y
  corpo.rotation.set(o.lean, o.tw, o.rl)
  corpo.scale.set(1 - o.sq * 0.5, 1 + o.sq, 1 - o.sq * 0.5)
  corpo.updateMatrix()
  cabeca.rotation.set(o.cp, 0, o.cr)
  pernas.forEach((g) => (g.position.y = 0.3 + o.y))
  pulo.v -= 9 * dt
  pulo.y = Math.max(pulo.y + pulo.v * dt, 0)
  if (pulo.y === 0 && pulo.v < 0) pulo.v = 0
  const sj = calmo ? 0 : Math.min(pulo.y, 0.09)
  topete.position.y = sj * 0.28
  topete.rotation.x = -sj * 0.3
  barba.position.y = sj * 0.2
  barba.rotation.x = sj * 0.5
  sobr.forEach((b, i) => {
    b.position.y = 0.452 + (o.boca > 0.4 ? 0.022 : 0) - (dados.modo === 'martelar' && festa <= 0 ? 0.012 : 0)
    b.rotation.z = (i ? 1 : -1) * (dados.modo === 'martelar' && festa <= 0 ? 0.13 : -0.05)
  })
  if (fer === 'pa' && !rota.length) {
    pa.position.set(o.px, o.py, o.pz)
    pa.rotation.set(o.pr, 0, 0)
    const c = Math.cos(o.pr),
      s = -Math.sin(o.pr)
    braco(dir, V(o.px, o.py + s * 0.3, o.pz + c * 0.3), true)
    braco(esq, V(o.px, o.py - s * 0.06, o.pz - c * 0.06), true)
    dir.mao.rotation.set(o.pr, 0, 0)
    esq.mao.rotation.set(o.pr, 0, 0)
  } else {
    braco(dir, V(o.rx, o.ry + o.y * 0.8, o.rz), false)
    braco(esq, V(o.lx, o.ly + o.y * 0.8, o.lz), false)
    dir.mao.rotation.set(o.ma, o.mb, 0)
    esq.mao.rotation.set(o.la, o.lb, 0)
  }
  const parado = !rota.length
  martelo.visible = fer === 'martelo'
  marteloParado.visible = !martelo.visible
  pa.visible = fer === 'pa' && parado
  trofeu.visible = fer === 'trofeu' && parado
  tenaz.visible = fer === 'martelo' && dados.modo === 'martelar' && parado && festa <= 0
  olhos.forEach((e) => (e.scale.y = Math.max(o.olho, 0.09)))
  bocao.visible = o.boca > 0.4
  boquinha.visible = !bocao.visible
}
/* ───────── Câmera ───────── */
/** Para onde a câmera vai no clique: ponto do objeto, distância, inclinação e lado. */
const VISTA: Record<IdObjeto, [[number, number, number], number, number, number]> = {
  diario: [[0.06, 0.26, 0], 1.9, 0.36, -0.12],
  contexto: [[0.2, 0.28, 0.4], 2, 0.16, -0.3],
  evolucao: [[0, 0.14, 0], 3.6, 0.02, 0],
  automacoes: [[0, 0.36, 0], 2.3, 0.16, 0],
  seguranca: [[0, 0.42, 0], 2, 0.5, -0.25],
  config: [[0, 0, 0], 3.3, 0.02, 0.05]
}
const mouse = { x: 0, y: 0 },
  giro = { x: 0, y: 0 },
  cAlvo = V(),
  fP = V()
let fT = 0,
  fD = 3,
  fI = 0.2,
  fL = 0
/** Quanto a cena sobe na tela (fração da altura): na Home os painéis ocupam a parte de baixo. */
const SOBE = 0.09

function ehObjeto(alvo: string): alvo is IdObjeto {
  return alvo in VISTA
}
function poeCamera(dt: number): void {
  const asp = (innerWidth - sb) / innerHeight,
    k = calmo ? 1 : 1 - Math.exp(-dt * 4),
    segue = !calmo && telaAtual === 'home' && !olhar
  giro.x = lerp(giro.x, segue ? mouse.x * 0.07 : 0, k)
  giro.y = lerp(giro.y, segue ? mouse.y * 0.035 : 0, k)
  cAlvo.set(asp < 1.1 ? -0.6 : -0.1, 1.55, -0.5)
  let d = clamp(4.25 / (TG * asp), 9.2, 11),
    yw = giro.x - 0.02,
    pt = 0.155 + giro.y
  const alvo = olhar && olhar.alvo !== 'sprint' ? olhar.alvo : null
  if (alvo) {
    const perto = ehObjeto(alvo) ? obj[alvo] : pc,
      [p, dist, inclina, lado] = ehObjeto(alvo) ? VISTA[alvo] : VISTA_MONITOR
    perto.updateMatrixWorld()
    fP.set(...p).applyMatrix4(perto.matrixWorld)
    fD = dist
    fI = inclina
    fL = lado
  }
  fT = lerp(fT, alvo ? 1 : 0, calmo ? 1 : 1 - Math.exp(-dt * 5))
  cAlvo.lerp(fP, fT)
  d = lerp(d, fD, fT)
  yw = lerp(yw, fL, fT)
  pt = lerp(pt, fI, fT)
  cam.position.set(cAlvo.x + Math.sin(yw) * Math.cos(pt) * d, cAlvo.y + Math.sin(pt) * d, cAlvo.z + Math.cos(yw) * Math.cos(pt) * d)
  cam.lookAt(cAlvo)
  cam.updateMatrixWorld()
}
const VISTA_MONITOR: (typeof VISTA)[IdObjeto] = [[0, 0.42, 0.15], 1.9, 0.08, 0.14]

/* ───────── Pilastra: presa à câmera, do tamanho exato da barra lateral ───────── */
let sb = 0
// Desenhada no plano 3 e encolhida para perto da lente: assim nenhum objeto passa na frente dela.
const pilar = new T.Group(),
  PD = 3,
  PE = 0.3
cam.add(pilar)
cena.add(cam)
const luzPilar = new T.PointLight('#ffb87a', 1.5 * Math.pow(PE, 1.6), 2.2 * PE, 1.6)
cam.add(luzPilar)
function fazPilar(): void {
  pilar.traverse((o) => {
    if (o instanceof T.Mesh) o.geometry.dispose()
  })
  pilar.clear()
  pilar.visible = luzPilar.visible = sb > 0
  if (!sb) return
  const u = (2 * PD * TG) / innerHeight,
    w = sb * u,
    h = innerHeight * u,
    px = (n: number): number => n * u
  pilar.position.set((-innerWidth / 2) * u, -SOBE * h, -PD)
  luzPilar.position.set(pilar.position.x + w * 1.1, h * 0.28, -PD + 0.55).multiplyScalar(PE)
  pilar.position.multiplyScalar(PE)
  pilar.scale.setScalar(PE)
  const P = (...a: Parameters<typeof pe>): T.Mesh => {
    const m = pe(...a)
    m.castShadow = m.receiveShadow = false
    return m
  }
  const n = 4,
    l = (w - px(8)) / n
  for (let i = 0; i < n; i++) P(cx(l - px(1.5), h * 1.3, 0.1, px(4)), M.madeiraE, [-w / 2 + px(2) + l * (i + 0.5), 0, -0.05 - (i % 2) * 0.004], pilar)
  P(cx(w - px(6), h * 1.3, 0.08, 0.004), M.madeiraE, [0, 0, -0.12], pilar)
  for (const y of [-1, 1]) {
    P(cx(w + px(8), px(22), 0.18, px(4)), M.ferro, [0, y * (h / 2 - px(9)), -0.07], pilar)
    for (let i = 0; i < 5; i++) P(new T.SphereGeometry(px(4), 10, 8), M.ferroE, [-w / 2 + (w * (i + 0.5)) / 5, y * (h / 2 - px(10)), 0.022], pilar)
  }
}

/* ───────── A lousa vem para a frente e a tela Sprint abre no lugar dela ───────── */
let qT = 0
const frente = V()
function moveLousa(dt: number): void {
  const vem = olhar?.alvo === 'sprint',
    antes = qT
  qT = clamp(qT + (vem ? 1 : -1) * (calmo ? 1 : dt / 0.6), 0, 1)
  if (qT === 0) {
    if (antes) encaixa()
    return
  }
  const e = suave(qT),
    d = 2.5,
    u = (2 * d * TG) / innerHeight,
    w = (innerWidth - sb - 80) * u,
    h = (innerHeight - 56) * u
  frente.set(0, -SOBE * innerHeight * u, -d)
  cam.localToWorld(frente)
  quadro.position.lerpVectors(qCasa, frente, e)
  quadro.position.y += Math.sin(e * Math.PI) * 0.25
  quadro.quaternion.slerpQuaternions(q0, cam.quaternion, e)
  quadro.rotateX(Math.sin(e * Math.PI) * -0.16)
  quadro.scale.set(lerp(1, w / QW, e), lerp(1, h / QH, e), lerp(1, 0.4, e))
}

/* ───────── Clique e arraste ───────── */
const raioM = new T.Raycaster(),
  pt = new T.Vector2()
function mira(x: number, y: number): Alvo | null {
  pt.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
  raioM.setFromCamera(pt, cam)
  const achado = raioM
    .intersectObjects(cena.children, true)
    .find((h) => h.object.visible && !(h.object instanceof T.Points) && !(h.object instanceof T.LineSegments) && h.object !== fai)
  return (achado?.object.userData.alvo as Alvo | undefined) ?? null
}
let arraste: { x: number; y: number; lousa: T.Vector3 } | null = null

/* ───────── Pós-processamento, pausa e laço ───────── */
const comp = new EffectComposer(r, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 2 }))
comp.addPass(new RenderPass(cena, cam))
const bloom = new UnrealBloomPass(new T.Vector2(4, 4), 0.42, 0.55, 1)
comp.addPass(bloom)
comp.addPass(new OutputPass())
let dpr = Math.min(devicePixelRatio, 1.5),
  lento = 0,
  trocaDpr = 0

function tamanho(): void {
  if (!innerWidth || !innerHeight) return
  r.setPixelRatio(dpr)
  r.setSize(innerWidth, innerHeight, false)
  comp.setPixelRatio(dpr)
  comp.setSize(innerWidth, innerHeight)
  bloom.setSize((innerWidth * dpr) / 2, (innerHeight * dpr) / 2)
  cam.aspect = innerWidth / innerHeight
  cam.setViewOffset(innerWidth, innerHeight, -sb / 2, SOBE * innerHeight, innerWidth, innerHeight)
  fazPilar()
}

/** Cada motivo de pausa entra e sai sozinho; a cena só anda sem nenhum. */
const motivos = new Set<string>(['inicio'])
let ult = 0,
  sombra = false
function pausa(motivo: string, sim: boolean): void {
  const antes = motivos.size > 0
  if (sim) motivos.add(motivo)
  else motivos.delete(motivo)
  const agora = motivos.size > 0
  if (agora === antes) return
  ult = performance.now()
  r.setAnimationLoop(agora ? null : quadroAQuadro)
}

function quadroAQuadro(agora: number): void {
  const ritmo = calmo ? RITMO.calmo : !document.hasFocus() ? RITMO.longe : telaAtual === 'home' ? RITMO.home : RITMO.fundo
  // A folga de 4 ms evita perder o quadro da tela por um triz.
  if (agora - ult < ritmo - 4) return
  const bruto = (agora - ult) / 1000,
    dt = Math.min(bruto, 0.1)
  ult = agora
  tempo += calmo ? 0 : dt
  // Máquina sem fôlego: baixa a resolução em vez de engasgar. Recriar os buffers custa um quadro: no máximo uma troca a cada 3 s.
  if (ritmo === RITMO.home && bruto < 0.1) {
    lento = lerp(lento, bruto, 0.03)
    if (lento > 0.044 && dpr > 0.8 && agora - trocaDpr > 3000) {
      trocaDpr = agora
      dpr = Math.max(0.8, dpr - 0.25)
      lento = 0.033
      tamanho()
    }
  }
  desenha(dt)
}

function desenha(dt: number): void {
  if (dados.modo === 'fornalha' && tempo > digitouAte) poeModo(modoDaIa)
  if (festa > 0) {
    festa -= dt
    if (lugar === 'A' && !rota.length && Math.random() < dt * 9) solta(V(fag.position.x, 2, fag.position.z + 0.2), 14, 0.9, 1.3)
  }
  if (olhar) {
    olhar.t += dt
    if (olhar.t >= 0.6 || calmo) {
      const { alvo } = olhar
      aoAbrir(alvo)
      olhar = null
    }
  }
  calor = lerp(calor, dados.modo === 'fornalha' ? 0.6 : dados.modo === 'descansar' ? 0.12 : 0.35, 1 - Math.exp(-dt * 0.7))
  animaObjetos(dt)
  poeCamera(dt)
  animaBras(dt)
  moveLousa(dt)
  moveFaiscas(dt)
  animaEnfeites(tempo, dt)
  const cint = calmo ? 0 : Math.sin(tempo * 11) * 0.06 + Math.sin(tempo * 17.3) * 0.05 + Math.sin(tempo * 4.1) * 0.05
  uFogo.t.value = tempo
  uFogo.k.value = lerp(uFogo.k.value, Math.min(calor, 1.05) * 1.1, 0.12)
  for (const f of chamas) f.scale.y = 0.75 + uFogo.k.value * 0.38
  // Perto do fogo a luz cai, senão a barba branca estoura.
  const q = Math.min(calor, 1),
    perto = 1 - 0.62 * (1 - clamp((Math.hypot(fag.position.x - spotF.position.x, fag.position.z - spotF.position.z) - 1.2) / 1.6, 0, 1))
  luzF.intensity = (6 + q * 5) * (1 + cint) * perto
  spotF.intensity = (30 + q * 22) * (1 + cint) * perto
  const b = 0.7 + q * 0.7 + cint
  ;(brasas.material as T.MeshBasicMaterial).color.setRGB(b * 1.4, b * 1.2, b)
  luzGolpe.intensity *= Math.exp(-dt * 13)
  calorBarra = lerp(calorBarra, 0.35, 1 - Math.exp(-dt * 3.5))
  mBarra.color.setRGB(1.5 + calorBarra * 1.6, 0.42 + calorBarra * 0.8, 0.08 + calorBarra * 0.25)
  if (!calmo) {
    lampada.rotation.z = Math.sin(tempo * 0.9) * 0.035
    movePoeira(tempo, dt, calor)
  }
  // Sombras em quadros alternados: metade do custo, sem diferença visível.
  sombra = !sombra
  r.shadowMap.needsUpdate = sombra || calmo
  comp.render()
}

/* ───────── O que o app enxerga ───────── */
let modoDaIa: Modo = 'descansar'
function poeModo(modo: Modo): void {
  if (modo === dados.modo) return
  dados.modo = modo
  fase = 0
  golpeou = jogou = false
}

const CEU = ceu.color.clone(),
  BANCADA_LUZ = luzBancada.color.clone()
function poeAmbiente(ambiente: Ambiente): void {
  if (ambiente === dados.ambiente) return
  dados.ambiente = ambiente
  const luz = poeEnfeites(ambiente)
  ceu.color.copy(luz ? new T.Color(luz.ceu) : CEU)
  luzBancada.color.copy(luz ? new T.Color(luz.bancada) : BANCADA_LUZ)
}

export const oficina = {
  canvas,
  /** Só o que mudou. O modo digitando tem preferência por alguns segundos. */
  definir(d: Partial<DadosOficina>): void {
    if (d.modo) {
      modoDaIa = d.modo
      if (dados.modo !== 'fornalha') poeModo(d.modo)
    }
    if (d.colunas) {
      dados.colunas = d.colunas
      desenhaLousa(d.colunas)
    }
    if (d.monitor) {
      dados.monitor = d.monitor
      desenhaMonitor(d.monitor)
    }
    if (d.forjados !== undefined) {
      dados.forjados = d.forjados
      ORDEM.forEach((q, i) => {
        ferramentas[q].visible = i < FERRAMENTAS_DE_CASA + dados.forjados
      })
    }
    if (d.xp !== undefined) {
      dados.xp = d.xp
      poeRanks(d.xp)
    }
    if (d.skin) {
      dados.skin = d.skin
      mBig.color.set(METAIS[d.skin].cor)
      mBig.roughness = METAIS[d.skin].aspero
    }
    if (d.bots !== undefined) dados.bots = d.bots
    if (d.ambiente) poeAmbiente(d.ambiente)
  },
  /** Tela aberta e largura da barra lateral (0 no modo foco). */
  poeTela(tela: Tela, barra: number): void {
    telaAtual = tela
    if (tela === 'diario') viuPag = 0
    if (barra !== sb) {
      sb = barra
      tamanho()
    }
  },
  /** Alguém digitou no terminal: o Brás alimenta o fogo. Não recebe a tecla. */
  digitou(): void {
    digitouAte = tempo + 6
    calor = Math.min(calor + 0.09, 1.25)
    poeModo('fornalha')
  },
  comemora(): void {
    festa = 3.4
  },
  /** Clique na cena: o objeto vem para perto e a tela dele abre. */
  clica(x: number, y: number): void {
    if (olhar) return
    const alvo = mira(x, y)
    if (alvo === 'mascote') cutucao = 0.45
    else if (alvo && alvo !== 'home') olhar = { alvo, t: 0 }
  },
  pega(x: number, y: number): boolean {
    arraste = !olhar && mira(x, y) === 'sprint' ? { x, y, lousa: cavalete.position.clone() } : null
    return arraste !== null
  },
  arrasta(x: number, y: number): void {
    if (!arraste) return
    const k = ((2 * TG) / innerHeight) * cam.position.distanceTo(cavalete.position)
    cavalete.position.x = clamp(arraste.lousa.x + (x - arraste.x) * k, -3, -1.95)
    cavalete.position.z = clamp(arraste.lousa.z + (y - arraste.y) * k * 2, -1.05, 0.6)
    encaixa()
  },
  larga(): void {
    arraste = null
  },
  mouse(x: number, y: number): void {
    mouse.x = (x / innerWidth) * 2 - 1
    mouse.y = (y / innerHeight) * 2 - 1
  },
  aoAbrir(f: (tela: Tela) => void): void {
    aoAbrir = f
  },
  tamanho,
  pausa,
  /** Para depurar e medir: nada aqui muda a cena. */
  estado(): { modo: Modo; lugar: string; dpr: number; pausada: boolean; chamadas: number } {
    return { modo: dados.modo, lugar, dpr, pausada: motivos.size > 0, chamadas: r.info.render.calls }
  }
}
export type Oficina = typeof oficina

canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  pausa('contexto', true)
})
canvas.addEventListener('webglcontextrestored', () => pausa('contexto', false))
document.addEventListener('visibilitychange', () => pausa('janela', document.hidden))
if (document.hidden) motivos.add('janela')

/** Compila os materiais em segundo plano antes do primeiro quadro, para a Home não travar ao abrir. */
export async function prepara(): Promise<Oficina> {
  tamanho()
  poeRanks(dados.xp)
  desenhaPergaminho()
  await Promise.all(['600 44px "Space Grotesk Variable"', '600 24px Inter', '500 20px "JetBrains Mono"'].map((f) => document.fonts.load(f))).catch(
    () => undefined
  )
  desenhaPergaminho()
  desenhaLousa(dados.colunas, true)
  desenhaMonitor(dados.monitor)
  cam.updateMatrixWorld()
  r.setRenderTarget(comp.renderTarget1)
  const pronta = r.compileAsync(cena, cam)
  r.setRenderTarget(null)
  await pronta
  pausa('inicio', false)
  return oficina
}
