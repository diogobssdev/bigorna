import * as T from 'three'
import type { IdRank } from '../../../shared/ranks'
import { M, V, brilho, cena, cil, cx, grupo, iguais, lote, mat, pe, pincel, rnd, type Peca } from './pecas'

/** Cenário fixo da oficina: sala, janela, fornalha, luzes e a bigorna. */

/* ───────── Sala ───────── */
{
  const chao: Peca[] = []
  for (let x = -7; x <= 7; x += 1.02) {
    let z = -4 + rnd(-0.5, 0)
    while (z < 7) {
      const d = rnd(0.8, 1.4)
      chao.push({ p: [x, -0.06 + rnd(-0.012, 0.008), z + d / 2], s: [1, 1, d / 1.02], r: [0, 0, 0] })
      z += d
    }
  }
  lote(cx(0.99, 0.12, 0.99, 0.035), mat('#fff'), chao, ['#4a3c31', '#54443a', '#403329', '#4d4036'])
  pe(new T.PlaneGeometry(40, 40), mat('#0d0a08'), [0, -0.1, 0], cena, [-Math.PI / 2, 0, 0])
  // Parede: tábuas embaixo, reboco em cima, vigas marcando os vãos
  const tab: Peca[] = []
  for (let x = -6.9; x <= 6.9; x += 0.42) tab.push({ p: [x, 0.75, -3.66 + rnd(-0.015, 0.015)] })
  for (const s of [-1, 1]) for (let z = -3.5; z < 4; z += 0.42) tab.push({ p: [s * 6.7, 0.75, z], r: [0, Math.PI / 2, 0] })
  lote(cx(0.4, 1.5, 0.1, 0.02), mat('#fff'), tab, ['#4f331e', '#5a3b23', '#452c1a'])
  pe(cx(14, 6.5, 0.2), M.reboco, [0, 4.7, -3.78])
  for (const s of [-1, 1]) pe(cx(0.2, 6.5, 9), M.reboco, [s * 6.85, 4.7, 0.5])
  pe(cx(14, 0.2, 0.24), M.madeiraE, [0, 1.56, -3.62])
  for (const x of [-5.4, -1.85, 2.45, 5.35]) pe(cx(0.26, 7, 0.26), M.madeiraE, [x, 3.4, -3.6])
  pe(cx(14, 0.3, 0.3), M.madeiraE, [0, 4.75, -3.55])
  for (const x of [-4, 0, 4]) pe(cx(0.3, 0.34, 9), M.madeiraE, [x, 5.05, 0.4])
}

/* ───────── Janela com a lua ───────── */
{
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = pincel(c)
  const l = g.createLinearGradient(0, 0, 0, 256)
  l.addColorStop(0, '#14264d')
  l.addColorStop(1, '#41639c')
  g.fillStyle = l
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = '#dfe9ff'
  for (let i = 0; i < 34; i++) g.fillRect(rnd(0, 256), rnd(0, 170), rnd(1, 2.6), rnd(1, 2.6))
  g.beginPath()
  g.arc(178, 70, 25, 0, 7)
  g.fill()
  g.fillStyle = '#0d1a33'
  g.beginPath()
  g.moveTo(0, 256)
  g.lineTo(0, 205)
  g.lineTo(60, 165)
  g.lineTo(110, 210)
  g.lineTo(170, 178)
  g.lineTo(256, 222)
  g.lineTo(256, 256)
  g.fill()
  const tx = new T.CanvasTexture(c)
  tx.colorSpace = T.SRGBColorSpace
  const j = grupo([-3.15, 3.02, -3.64])
  pe(new T.PlaneGeometry(1.4, 1.6), new T.MeshBasicMaterial({ map: tx }), [0, 0, 0.01], j).castShadow = false
  for (const [w, h, x, y] of [
    [1.66, 0.13, 0, 0.84],
    [1.8, 0.16, 0, -0.86],
    [0.13, 1.7, -0.76, 0],
    [0.13, 1.7, 0.76, 0],
    [0.06, 1.6, 0, 0],
    [1.4, 0.06, 0, 0.1]
  ])
    pe(cx(w, h, 0.16), M.madeiraE, [x, y, 0.06], j)
}

/* ───────── Fornalha ───────── */
const FY = -0.87
export const forn = grupo([3.4, 0, -2.1], cena, FY)
export const uFogo = { t: { value: 0 }, k: { value: 0.4 } }
export const chamas: T.Mesh[] = []
export let brasas: T.InstancedMesh
{
  const nuc = mat('#2b221c')
  pe(cx(2.2, 0.6, 1.8), nuc, [0, 0.3, 0], forn)
  pe(cx(0.5, 1.5, 1.8), nuc, [-0.86, 1.3, 0], forn)
  pe(cx(0.5, 1.5, 1.8), nuc, [0.86, 1.3, 0], forn)
  pe(cx(2.2, 0.5, 1.8), nuc, [0, 1.78, 0], forn)
  pe(new T.PlaneGeometry(1.3, 1.1), brilho('#8a2408', 0.9), [0, 1.05, -0.35], forn)
  const pd: Peca[] = [],
    fora = (x: number, y: number): boolean => y > 0.6 && (y < 1 ? Math.abs(x) < 0.66 : Math.hypot(x, y - 0.98) < 0.74)
  for (let l = 0; l < 10; l++) {
    const y = 0.1 + l * 0.2,
      o = l % 2 ? 0.18 : 0
    for (let x = -1.08 + o; x <= 1.12; x += 0.36) if (!fora(x, y)) pd.push({ p: [x, y, 0.92 + rnd(-0.02, 0.025)], s: [rnd(0.92, 1), rnd(0.9, 1), 1] })
    for (let z = -0.8 + o; z <= 0.8; z += 0.36) for (const s of [-1, 1]) pd.push({ p: [s * (1.12 + rnd(-0.02, 0.02)), y, z], r: [0, Math.PI / 2, 0] })
  }
  lote(cx(0.345, 0.185, 0.16, 0.035), mat('#fff'), pd, ['#75604f', '#665345', '#83695a', '#594a40', '#7a5a48'], forn)
  const ar: Peca[] = []
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI
    ar.push({ p: [Math.cos(a) * 0.66, 0.98 + Math.sin(a) * 0.66, 0.98], r: [0, 0, a] })
  }
  for (const s of [-1, 1]) ar.push({ p: [s * 0.66, 0.79, 0.98] })
  lote(cx(0.2, 0.2, 0.24, 0.035), mat('#fff'), ar, ['#94765f', '#876a55', '#a0826a'], forn)
  pe(cx(1.6, 0.12, 0.5), mat('#8a705c'), [0, 0.6, 1.05], forn)
  pe(cx(2.6, 0.24, 0.34), M.madeiraE, [0, 2.12, 0.92], forn)
  const co = pe(cil(0.62, 1.62, 1.35, 4), mat('#6a5646', { flatShading: true }), [0, 2.85, -0.05], forn, [0, Math.PI / 4, 0])
  co.scale.z = 0.86
  const ch: Peca[] = []
  for (let l = 0; l < 12; l++)
    for (let i = -1; i <= 1; i++) {
      ch.push({ p: [i * 0.29 + (l % 2 ? 0.05 : -0.05), 3.55 + l * 0.2, 0.42] })
      for (const s of [-1, 1]) ch.push({ p: [s * 0.42, 3.55 + l * 0.2, i * 0.27], r: [0, Math.PI / 2, 0] })
    }
  lote(cx(0.28, 0.185, 0.14, 0.03), mat('#fff'), ch, ['#665345', '#75604f', '#594a40'], forn)
  const cv: Peca[] = []
  for (let i = 0; i < 70; i++) cv.push({ p: [rnd(-0.52, 0.52), 0.63 + rnd(0, 0.13), rnd(-0.25, 0.85)], r: [rnd(0, 3), rnd(0, 3), 0], s: iguais(rnd(0.6, 1.3)) })
  brasas = lote(new T.IcosahedronGeometry(0.085, 0), new T.MeshBasicMaterial(), cv, ['#ff5a14', '#ff8a24', '#8a2408', '#3a120a', '#d63a0c'], forn)
  brasas.castShadow = false
  const fm = new T.ShaderMaterial({
    uniforms: uFogo,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 u;varying float s;void main(){u=uv;s=modelMatrix[3].x*7.+modelMatrix[3].z*3.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float t,k;varying vec2 u;varying float s;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 p=u;p.x+=(n(vec2(p.y*3.+s,t*1.7))-.5)*.28*p.y;
      float f=n(vec2(p.x*5.+s,p.y*3.-t*2.6))*.6+n(vec2(p.x*11.,p.y*6.-t*4.2+s))*.4;
      float a=1.-abs(p.x-.5)*2.;float v=a*1.25-p.y*(1.75-k*.75)+(f-.5)*1.05;v*=smoothstep(0.,.12,u.y)*smoothstep(1.,.75,u.y);
      vec3 c=mix(vec3(.9,.12,.01),vec3(1.35,.42,.05),smoothstep(.05,.5,v));c=mix(c,vec3(1.7,1.05,.35),smoothstep(.5,1.05,v));
      gl_FragColor=vec4(c,smoothstep(.02,.4,v)*.6);}`
  })
  for (const [x, z, w, h] of [
    [0, 0.05, 1.25, 1],
    [-0.24, 0.3, 0.8, 0.85],
    [0.26, 0.38, 0.75, 0.8],
    [0.02, 0.58, 0.7, 0.6]
  ]) {
    const f = pe(new T.PlaneGeometry(w, h), fm, [x, 0.64 + h / 2, z], forn)
    f.castShadow = f.receiveShadow = false
    chamas.push(f)
  }
}
export const boca = forn.localToWorld(V(0, 1.05, 0.95))
export const luzF = new T.PointLight('#ff7a24', 20, 9, 1.7)
luzF.position.copy(forn.localToWorld(V(0.2, 1.9, 1.7)))
cena.add(luzF)
export const spotF = new T.SpotLight('#ff7e2a', 60, 14, 0.95, 0.8, 1.6)
spotF.position.copy(forn.localToWorld(V(0, 1.35, -0.2)))
spotF.target.position.set(-1, 0.5, 0.6)
spotF.castShadow = true
spotF.shadow.mapSize.set(1024, 1024)
spotF.shadow.bias = -0.002
spotF.shadow.normalBias = 0.03
spotF.shadow.camera.near = 0.5
cena.add(spotF, spotF.target)

/* ───────── Luzes da sala ───────── */
export const ceu = new T.HemisphereLight('#7a86a8', '#4a2c18', 0.55)
cena.add(ceu)
export const lampada = grupo([-1.55, 5, 0.5])
pe(cil(0.012, 0.012, 1.2, 6), M.ferroE, [0, -0.6, 0], lampada)
pe(new T.ConeGeometry(0.36, 0.26, 28, 1, true), mat('#3a4a3f', { side: T.DoubleSide, metalness: 0.4, roughness: 0.5 }), [0, -1.2, 0], lampada).castShadow =
  false
pe(new T.SphereGeometry(0.09, 16, 12), brilho('#ffc983', 3), [0, -1.3, 0], lampada).castShadow = false
export const spot = new T.SpotLight('#ffd0a0', 70, 12, 0.72, 0.7, 1.7)
spot.position.set(-1.4, 4.6, 3.2)
spot.target.position.set(-0.1, 0.7, -0.1)
spot.castShadow = true
spot.shadow.mapSize.set(1536, 1536)
spot.shadow.bias = -0.0008
spot.shadow.normalBias = 0.025
spot.shadow.radius = 5
cena.add(spot, spot.target)
export const lua = new T.SpotLight('#7ea6ff', 55, 12, 0.6, 0.9, 1.5)
lua.position.set(-3.4, 4.4, -3.2)
lua.target.position.set(-0.2, 0.4, 1)
cena.add(lua, lua.target)
export const luzBancada = new T.PointLight('#ffb066', 9, 5, 1.7)
luzBancada.position.set(1.3, 2.1, -2.1)
cena.add(luzBancada)
export const luzGolpe = new T.PointLight('#ffb347', 0, 4, 1.8)
cena.add(luzGolpe)

/* ───────── Lugares ───────── */
export const YA = -0.7,
  A = V(0.4, 0, -0.25),
  D = 1.17
export const FR = V(boca.x - 1.2, 0, boca.z - 0.3),
  YF = Math.PI / 2 - 0.24,
  YC = 0.34,
  CARV = V(FR.x + Math.sin(YC) * 1.18, 0, FR.z + Math.cos(YC) * 1.18)
export const BANCO = V(1.45, 0, 0.95)
export const BIG = V(A.x + Math.sin(YA) * D, 0, A.z + Math.cos(YA) * D)

/* ───────── Bigorna ───────── */
/** Cor e aspereza do metal de cada rank. */
export const METAIS: Record<IdRank, { cor: string; aspero: number }> = {
  ferro: { cor: '#5b5650', aspero: 0.5 },
  prata: { cor: '#b4bec8', aspero: 0.25 },
  ouro: { cor: '#e0a93a', aspero: 0.25 },
  diamante: { cor: '#5cc4e0', aspero: 0.12 },
  esmeralda: { cor: '#2fae6c', aspero: 0.15 }
}
export const mBig = mat('#5b5650', { metalness: 0.85, roughness: 0.45, envMapIntensity: 3 })
export let gBig: T.BufferGeometry
export let hBig: T.BufferGeometry
export const big = grupo([BIG.x, 0, BIG.z], cena, YA)
big.scale.x = -1 // espelhada: o chifre aponta para a câmera
{
  const t = pe(cil(0.38, 0.44, 0.44, 14), M.madeira, [0, 0.22, 0], big)
  t.rotation.y = 0.3
  pe(cil(0.365, 0.375, 0.02, 24), M.madeiraC, [0, 0.44, 0], big)
  for (const y of [0.1, 0.34]) pe(new T.TorusGeometry(y < 0.2 ? 0.435 : 0.4, 0.018, 8, 32), M.ferroE, [0, y, 0], big, [Math.PI / 2, 0, 0])
  const a = grupo([0, 0.45, 0], big)
  a.scale.setScalar(1.12)
  const s = new T.Shape()
  s.moveTo(-0.27, 0)
  s.lineTo(0.27, 0)
  s.lineTo(0.27, 0.06)
  s.quadraticCurveTo(0.12, 0.09, 0.12, 0.17)
  s.quadraticCurveTo(0.13, 0.23, 0.44, 0.26)
  s.lineTo(0.44, 0.38)
  s.lineTo(-0.28, 0.38)
  s.lineTo(-0.28, 0.28)
  s.quadraticCurveTo(-0.12, 0.24, -0.12, 0.17)
  s.quadraticCurveTo(-0.12, 0.09, -0.27, 0.06)
  s.closePath()
  const g = new T.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.016, bevelThickness: 0.016, bevelSegments: 3, curveSegments: 14 })
  g.translate(0, 0, -0.11)
  gBig = g
  pe(g, mBig, [0, 0, 0], a)
  const h = new T.ConeGeometry(0.115, 0.46, 28)
  h.rotateZ(Math.PI / 2)
  hBig = h
  const ho = pe(h, mBig, [-0.5, 0.315, 0], a, [0, 0, -0.13])
  ho.scale.y = 0.8
}
export const TOPO = 0.45 + 0.396 * 1.12
export const marteloParado = grupo([0.3, TOPO + 0.07, -0.02], big, 0.5)
/* ───────── Ferramentas ───────── */
export function fazMartelo(pai: T.Object3D): T.Group {
  const g = grupo([0, 0, 0], pai)
  pe(cil(0.024, 0.03, 0.62, 10), M.madeiraC, [0, 0.2, 0], g)
  pe(cx(0.15, 0.14, 0.3, 0.03), M.ferro, [0, 0.5, 0], g)
  pe(cx(0.17, 0.16, 0.05, 0.02), M.ferroE, [0, 0.5, 0.13], g)
  return g
}
fazMartelo(marteloParado).rotation.set(Math.PI / 2, 0, 1.3)
