// The animations of 1.11.0's notes (see ../record.mjs): the timers' colours on a TV, and Modo leve
// turned on in Configurações › Computador with the TV beside it going still.
const PANEL = { width: 1440, height: 900 }
const OUT = { width: 720, height: 450 }
const SWITCH = 'input[aria-label="Modo leve"]'

export const takes = [
  {
    name: 'numero-telas',
    scene: 'numero-telas',
    viewport: PANEL,
    out: OUT,
    async play(t) {
      await t.camera(await t.around('.live__side .section-head', '.live__side .tv-slot-wrap:last-child'), { pad: 18 })
      await t.sleep(1600)
      await t.click('text:Identificar', 900)
      await t.sleep(4600)
      await t.sleep(900)
    }
  },
  {
    name: 'cores-timer',
    scene: 'cores-timer',
    viewport: { width: 1280, height: 800 },
    out: OUT,
    cursor: false,
    fps: 12,
    async play(t) {
      // Commander passes 5:00 and turns yellow; One Piece is green.
      await t.sleep(5600)
      // One Piece a few seconds from zero: yellow, then red as the extra time starts.
      await t.act('fim')
      await t.sleep(6500)
    }
  },
  {
    name: 'compartilhar-tela',
    scene: 'compartilhar-tela',
    // Fits this computer's screen: a wider window is clipped, and the TV's bar would fall off.
    viewport: { width: 1080, height: 675 },
    out: OUT,
    fps: 12,
    async play(t) {
      await t.sleep(900)
      await t.click('text:Compartilhar Conteúdo', 900)
      await t.sleep(1800)
      await t.click('[aria-label="Print: Pareamentos - Navegador"]', 900)
      await t.sleep(1200)
      await t.click('text:Adicionar outro', 900)
      await t.sleep(900)
      await t.click('[aria-label="Print: Classificação - Navegador"]', 900)
      await t.sleep(1400)
      await t.act('tv')
      await t.sleep(3600)
    }
  },
  {
    name: 'premiacao-tv',
    scene: 'premiacao-tv',
    viewport: { width: 1080, height: 675 },
    out: OUT,
    fps: 12,
    async play(t) {
      await t.sleep(1400)
      await t.click('text:Mostrar premiação', 900)
      await t.sleep(1600)
      await t.act('tv')
      await t.sleep(4200)
    }
  },
  {
    name: 'alarmes',
    scene: 'alarmes',
    viewport: { width: 1080, height: 675 },
    out: OUT,
    fps: 12,
    async play(t) {
      await t.sleep(900)
      await t.click('text:Alarmes', 900)
      await t.sleep(1400)
      await t.click('[aria-label="Mais toques ao fim do tempo"]', 900)
      await t.sleep(600)
      await t.click('[aria-label="Mais toques ao fim do tempo"]')
      await t.sleep(2400)
    }
  },
  {
    name: 'configuracoes',
    scene: 'configuracoes',
    viewport: { width: 1080, height: 675 },
    out: OUT,
    fps: 12,
    async play(t) {
      await t.sleep(900)
      await t.click('[aria-label="Girar 90° para a direita"]', 900)
      await t.sleep(1200)
      await t.click('[aria-label="Normal"]')
      await t.sleep(700)
      for (const tab of ['Alarmes', 'Sua loja', 'Computador']) {
        await t.click(`text:${tab}`, 700)
        await t.sleep(1700)
      }
    }
  },
  {
    name: 'modo-leve',
    scene: 'modo-leve',
    // Fits this computer's screen: a wider window is clipped.
    viewport: { width: 1080, height: 675 },
    out: OUT,
    async play(t) {
      await t.sleep(900)
      await t.click('text:Computador', 900)
      await t.sleep(500)
      await t.exec(`document.querySelector('${SWITCH}').scrollIntoView({ block: 'center' })`)
      await t.camera(await t.around('.ml__screen', `.switch-row:has(${SWITCH})`), { ms: 800, pad: 28 })
      await t.sleep(2800)
      await t.click(SWITCH, 900)
      await t.sleep(3400)
    }
  }
]
