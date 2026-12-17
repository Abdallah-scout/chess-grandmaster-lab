import alegreya from '@fontsource/alegreya/files/alegreya-latin-700-normal.woff2?url'

/** The picture of a Puzzle Rush result: 1080 by 1080, drawn in code. Words come in already translated; the layout is centred, so it reads the same in Arabic. */
export interface CardText { score: number; variant: string; title: string; solved: string; app: string; site: string; locale: string; rtl: boolean }

/** The same font with lining figures: a canvas cannot switch them on by itself. */
let digits: Promise<string> | undefined
const lining = () => (digits ??= new FontFace('Rush Figures', `url(${alegreya})`, { weight: '700', featureSettings: '"lnum"' }).load().then((f) => { document.fonts.add(f); return '"Rush Figures", ' }, () => ''))

const FONT = '"Alegreya", "IBM Plex Sans Arabic", Georgia, serif'
const IVORY = '#f3ecd9', MUTED = '#b5aa90', GROUND = '#120f0a'

export async function renderRushCard(t: CardText): Promise<Blob> {
  await Promise.all([document.fonts.load(`700 80px "Alegreya"`), document.fonts.load(`700 40px "IBM Plex Sans Arabic"`)]).catch(() => undefined)
  const cv = document.createElement('canvas')
  cv.width = 1080; cv.height = 1080
  const c = cv.getContext('2d')
  if (!c) throw new Error('canvas')
  c.direction = t.rtl ? 'rtl' : 'ltr'
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'
  c.fillStyle = GROUND; c.fillRect(0, 0, 1080, 1080)
  c.strokeStyle = '#8f7333'; c.lineWidth = 3; c.strokeRect(40, 40, 1000, 1000)
  const put = (text: string, y: number, size: number, weight: number, fill: string | CanvasGradient) => { c.font = `${weight} ${size}px ${FONT}`; c.fillStyle = fill; c.fillText(text, 540, y) }

  put(t.app, 140, 40, 600, MUTED)
  put(t.title, 232, 76, 700, IVORY)
  // a small board: four by four squares in walnut and ivory, with a brass edge
  const cell = 56, x0 = 540 - (cell * 4) / 2, y0 = 270
  for (let r = 0; r < 4; r++) for (let f = 0; f < 4; f++) { c.fillStyle = (r + f) % 2 ? '#8a5a32' : '#e8d5a8'; c.fillRect(x0 + f * cell, y0 + r * cell, cell, cell) }
  c.strokeStyle = '#dcb557'; c.lineWidth = 2; c.strokeRect(x0 - 1, y0 - 1, cell * 4 + 2, cell * 4 + 2)
  const g = c.createLinearGradient(0, 520, 0, 760)
  g.addColorStop(0, '#f6e2a3'); g.addColorStop(0.42, '#dfb958'); g.addColorStop(1, '#c2932f')
  c.font = `700 260px ${await lining()}${FONT}`; c.fillStyle = g; c.fillText(t.score.toLocaleString(t.locale), 540, 760)
  put(t.solved, 832, 44, 500, IVORY)
  put(t.variant, 902, 40, 500, MUTED)
  put(t.site, 990, 34, 500, MUTED)
  return new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), 'image/png'))
}
