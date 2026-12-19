/**
 * Contador de avisos não vistos no ícone da barra de tarefas (overlay de
 * 16x16 do Windows). Desenhado em código, sem imagem por número: um círculo
 * na cor da brasa com o número escuro. Puro, para testar sem Electron.
 */

export const LADO_CONTADOR = 16

// Dígitos 3x5, uma string por linha ("#" = aceso).
const DIGITOS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  '+': ['...', '.#.', '###', '.#.', '...']
}

const BRASA = [0xff, 0x9a, 0x1f] as const
const ESCURO = [0x1a, 0x11, 0x08] as const

/** O que aparece no contador: 1 a 9, ou "9+". Zero não desenha nada. */
export function textoDoContador(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return ''
  return n > 9 ? '9+' : String(Math.floor(n))
}

/**
 * Bitmap BGRA (o formato do nativeImage.createFromBitmap) de 16x16. Os
 * dígitos saem em escala 2 (6x10) para um número só e em escala 1 com
 * espaço maior para "9+", que não cabe dobrado.
 */
export function desenharContador(n: number): Buffer | null {
  const texto = textoDoContador(n)
  if (!texto) return null
  const lado = LADO_CONTADOR
  const px = Buffer.alloc(lado * lado * 4)
  const pintar = (x: number, y: number, [r, g, b]: readonly number[], alfa = 255): void => {
    if (x < 0 || y < 0 || x >= lado || y >= lado) return
    const i = (y * lado + x) * 4
    px[i] = b
    px[i + 1] = g
    px[i + 2] = r
    px[i + 3] = alfa
  }

  // Círculo com borda suave: o alfa cai no último meio pixel.
  const centro = (lado - 1) / 2
  const raio = lado / 2
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const distancia = Math.hypot(x - centro, y - centro)
      const cobertura = Math.min(1, Math.max(0, raio - distancia))
      if (cobertura > 0) pintar(x, y, BRASA, Math.round(cobertura * 255))
    }
  }

  const escala = texto.length === 1 ? 2 : 1
  const largura = texto.length * 3 * escala + (texto.length - 1) * escala
  const altura = 5 * escala
  let x0 = Math.floor((lado - largura) / 2)
  const y0 = Math.floor((lado - altura) / 2)
  for (const caractere of texto) {
    DIGITOS[caractere].forEach((linha, ly) => {
      ;[...linha].forEach((celula, lx) => {
        if (celula !== '#') return
        for (let dy = 0; dy < escala; dy++)
          for (let dx = 0; dx < escala; dx++) pintar(x0 + lx * escala + dx, y0 + ly * escala + dy, ESCURO)
      })
    })
    x0 += 4 * escala
  }
  return px
}
