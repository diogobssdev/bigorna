import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Base da oficina 3D: a cena, os materiais e as peças de montar.
 * A janela tem uma oficina só, então cena e materiais são do módulo; ele
 * carrega sob demanda (import dinâmico), só quando a oficina está ligada.
 */

export type Ponto = [number, number, number]
/** Uma cópia dentro de um lote: posição, rotação e escala. */
export interface Peca {
  p: Ponto
  r?: Ponto
  s?: Ponto
}

export const V = (x = 0, y = 0, z = 0): T.Vector3 => new T.Vector3(x, y, z)
export const { lerp, clamp } = T.MathUtils
export const suave = (t: number): number => t * t * (3 - 2 * t)
export const iguais = (n: number): Ponto => [n, n, n]
export const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Sorteio com semente: a oficina sai igual em toda visita.
let semente = 7
export function rnd(a = 0, b = 1): number {
  semente = (semente * 16807) % 2147483647
  return a + (semente / 2147483647) * (b - a)
}

export const cena = new T.Scene()
cena.background = new T.Color('#0d0906')
cena.fog = new T.Fog('#0d0906', 14, 26)
cena.environmentIntensity = 0.16
export const cam = new T.PerspectiveCamera(36, 1, 0.1, 60)

export const mat = (color: string, o: T.MeshStandardMaterialParameters = {}): T.MeshStandardMaterial =>
  new T.MeshStandardMaterial({ color, roughness: 0.85, ...o })
/** Cor acima de 1 passa do limiar do bloom e brilha. */
export const brilho = (cor: string, f: number): T.MeshBasicMaterial => new T.MeshBasicMaterial({ color: new T.Color(cor).multiplyScalar(f) })
export const M = {
  madeira: mat('#6b4427'),
  madeiraE: mat('#3f2817'),
  madeiraC: mat('#96673b'),
  ferro: mat('#4a4541', { metalness: 0.85, roughness: 0.42 }),
  ferroE: mat('#26221f', { metalness: 0.7, roughness: 0.5 }),
  couro: mat('#5e3a20', { side: T.DoubleSide, roughness: 0.7 }),
  luva: mat('#c08a4c', { roughness: 0.75 }),
  carvao: mat('#1c1816', { flatShading: true }),
  reboco: mat('#5b4a3b'),
  lamina: mat('#b9c3cc', { metalness: 0.95, roughness: 0.25 })
}
export const preto = mat('#140c08', { roughness: 0.15 })

/** Põe uma malha na cena (ou no grupo), já com sombra. */
export function pe(geo: T.BufferGeometry, m: T.Material, p: Ponto = [0, 0, 0], pai: T.Object3D = cena, rot?: Ponto): T.Mesh {
  const o = new T.Mesh(geo, m)
  o.position.set(...p)
  if (rot) o.rotation.set(...rot)
  o.castShadow = o.receiveShadow = true
  pai.add(o)
  return o
}
export const cx = (w: number, h: number, d: number, raio = 0.03): T.BufferGeometry =>
  new RoundedBoxGeometry(w, h, d, 2, Math.min(raio, w / 2.1, h / 2.1, d / 2.1))
export const fofo = (w: number, h: number, d: number, q: number): T.BufferGeometry => new RoundedBoxGeometry(w, h, d, 7, q)
export const cil = (a: number, b: number, h: number, n = 20): T.BufferGeometry => new T.CylinderGeometry(a, b, h, n)
export function grupo(p: Ponto = [0, 0, 0], pai: T.Object3D = cena, ry = 0): T.Group {
  const g = new T.Group()
  g.position.set(...p)
  g.rotation.y = ry
  pai.add(g)
  return g
}

/** Marca o que se mexe: `junta` deixa de fora. */
export function vivo(g: T.Group): T.Group {
  g.userData.vivo = true
  return g
}
/** Junta as malhas paradas de um grupo, uma por material: menos desenhos por quadro. */
export function junta(g: T.Group): T.Group {
  g.updateMatrixWorld(true)
  const inv = g.matrixWorld.clone().invert(),
    por = new Map<T.Material, T.BufferGeometry[]>(),
    sai: T.Mesh[] = []
  const anda = (o: T.Object3D): void => {
    for (const f of o.children) {
      if (f.userData.vivo) continue
      if (f instanceof T.Mesh && !(f instanceof T.InstancedMesh)) {
        const malha = f as T.Mesh<T.BufferGeometry, T.Material>,
          q = malha.geometry.index ? malha.geometry.toNonIndexed() : malha.geometry.clone()
        q.applyMatrix4(inv.clone().multiply(f.matrixWorld))
        const lista = por.get(malha.material) ?? []
        lista.push(q)
        por.set(malha.material, lista)
        sai.push(malha)
      }
      anda(f)
    }
  }
  anda(g)
  const luz = sai[0]?.castShadow ?? false,
    rec = sai[0]?.receiveShadow ?? false
  for (const f of sai) f.removeFromParent()
  for (const [m, l] of por) {
    const o = new T.Mesh(mergeGeometries(l), m)
    o.castShadow = luz
    o.receiveShadow = rec
    g.add(o)
  }
  return g
}

/** Muitas peças iguais num desenho só, cada uma com um tom levemente diferente. */
export function lote(geo: T.BufferGeometry, m: T.Material, itens: Peca[], cores: string[], pai: T.Object3D = cena): T.InstancedMesh {
  const im = new T.InstancedMesh(geo, m, itens.length),
    o = new T.Object3D(),
    c = new T.Color()
  itens.forEach((i, k) => {
    o.position.set(...i.p)
    o.rotation.set(...(i.r ?? [0, 0, 0]))
    o.scale.set(...(i.s ?? [1, 1, 1]))
    o.updateMatrix()
    im.setMatrixAt(k, o.matrix)
    c.set(cores[Math.floor(rnd(0, cores.length))]).offsetHSL(0, 0, rnd(-0.02, 0.02))
    im.setColorAt(k, c)
  })
  im.castShadow = im.receiveShadow = true
  pai.add(im)
  return im
}

export function bola(pai: T.Object3D, m: T.Material, p: Ponto, e: Ponto, rot?: Ponto): T.Mesh {
  const o = pe(new T.SphereGeometry(1, 32, 24), m, p, pai, rot)
  o.scale.set(...e)
  return o
}
/** Rolinho de massa: tubo que engrossa e afina (`q`) ao longo da curva. */
export function rolo(pai: T.Object3D, m: T.Material, pts: Ponto[], q: (u: number) => number, seg = 48): T.Mesh {
  const c = new T.CatmullRomCurve3(pts.map((p) => V(...p))),
    g = new T.TubeGeometry(c, seg, 1, 14),
    a = g.attributes.position,
    v = V(),
    o = V()
  for (let i = 0; i <= seg; i++) {
    c.getPointAt(i / seg, o)
    const r = q(i / seg)
    for (let k = 0; k < 15; k++) {
      const n = i * 15 + k
      v.fromBufferAttribute(a, n).sub(o).multiplyScalar(r).add(o)
      a.setXYZ(n, v.x, v.y, v.z)
    }
  }
  const x = pe(g, m, [0, 0, 0], pai)
  for (const u of [0, 1]) bola(pai, m, c.getPointAt(u).toArray(), iguais(Math.max(q(u), 0.001)))
  return x
}
/** Recorte plano com espessura, a partir do contorno. */
export function perfil(pts: number[][], d: number, m: T.Material, g: T.Object3D, p: Ponto = [0, 0, 0], rot?: Ponto, furos: T.Path[] = [], q = 0.008): T.Mesh {
  const s = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)))
  s.holes.push(...furos)
  const x = new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: q > 0, bevelSize: q, bevelThickness: q, bevelSegments: 2, curveSegments: 20 })
  x.translate(0, 0, -d / 2)
  return pe(x, m, p, g, rot)
}

export function pincel(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d')
  if (!g) throw new Error('Sem contexto 2D para desenhar as texturas')
  return g
}
