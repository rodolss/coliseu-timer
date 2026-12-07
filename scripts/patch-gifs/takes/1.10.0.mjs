// The animations of 1.10.0's notes: one take per change (see ../record.mjs). Each plays a scene of
// scenes/1.10.0 like the organizer would use it; `camera` frames the part that matters.
const PANEL = { width: 1440, height: 900 }
const OUT = { width: 720, height: 450 }

/** A block of the start window, its right edge at the window's: the summary beside it stays out. */
async function block(t, n, ms) {
  const b = await t.rect(`.tform__main > .form-block:nth-child(${n})`)
  const height = b.height + 28
  const width = height * (OUT.width / OUT.height)
  await t.camera({ x: b.x + b.width + 14 - width, y: b.y - 14, width, height }, { ms, pad: 0 })
}

/** Opens Liga Lorcana's start window from its card, as at the end of check-in. */
async function startLiga(t) {
  await t.click('text:Iniciar', 900)
  await t.sleep(700)
}

export const takes = [
  {
    name: 'mesas-inicio',
    scene: 'iniciar',
    viewport: PANEL,
    out: OUT,
    async play(t) {
      await startLiga(t)
      await t.camera(await t.around('.tform__main > .form-block:nth-child(1)', '.summary'), { ms: 700, pad: 18 })
      await t.type('24')
      await t.sleep(900)
      await block(t, 2, 600)
      await t.sleep(1300)
      await t.click('.table-map__table[aria-label="Começar na mesa 29"]', 800)
      await t.sleep(1500)
      await t.click('.table-map__table[aria-label="Começar na mesa 47"]', 700)
      await t.sleep(2200)
      await t.click('.table-map__table[aria-label="Começar na mesa 14"]', 900)
      await t.sleep(1600)
    }
  },
  {
    name: 'rodadas',
    scene: 'iniciar',
    viewport: PANEL,
    out: OUT,
    async play(t) {
      await startLiga(t)
      await t.camera(await t.around('.tform__main > .form-block:nth-child(1)', '.summary'), { ms: 700, pad: 18 })
      await t.type('8')
      await t.sleep(1500)
      await t.selectField()
      await t.type('16')
      await t.sleep(1500)
      await t.selectField()
      await t.type('32')
      await t.sleep(1800)
    }
  },
  {
    name: 'ver-mesas',
    scene: 'ver-mesas',
    viewport: PANEL,
    out: OUT,
    async play(t) {
      await t.move('.tables-chip', 1000)
      await t.sleep(700)
      await t.click()
      await t.sleep(450)
      await t.camera('.tables-dialog', { ms: 500, pad: 10 })
      await t.sleep(900)
      await t.move('.tables-card[aria-label="Liga Lorcana"]', 700)
      await t.sleep(1500)
      await t.move('.tables-card[aria-label="Commander"]', 600)
      await t.sleep(1500)
      await t.move('.tables-card[aria-label="Standard"]', 600)
      await t.sleep(1500)
      await t.move('.tables-stat--gap', 700)
      await t.sleep(1300)
    }
  },
  {
    name: 'capacidade',
    scene: 'loja',
    viewport: PANEL,
    out: OUT,
    async play(t) {
      await t.click('text:Configurações', 900)
      await t.sleep(600)
      await t.click('text:Sua loja', 800)
      await t.sleep(500)
      await t.camera(await t.around('.settings-capacity', '.settings-capacity + .field-hint'), { ms: 800, pad: 40 })
      await t.click('.settings-capacity input', 700)
      await t.selectField()
      await t.type('108')
      await t.sleep(500)
      await t.key('Enter')
      await t.sleep(2600)
    }
  },
  {
    name: 'premiacao',
    scene: 'premiacao',
    viewport: PANEL,
    out: OUT,
    camera: '.prize-dialog',
    pad: 12,
    async play(t) {
      await t.sleep(1200)
      await t.click('.prize-fields label:nth-child(4) input', 900)
      await t.selectField()
      await t.type('10')
      await t.sleep(1800)
      await t.click('text:Copiar', 900)
      await t.sleep(250)
      await t.camera(await t.around('.prize-dialog', '.toast'), { ms: 450, pad: 12 })
      await t.sleep(1800)
    }
  },
  {
    name: 'mesas-tv',
    scene: 'tv-mesas',
    viewport: { width: 1280, height: 800 },
    out: OUT,
    cursor: false,
    fps: 12,
    async play(t) {
      await t.sleep(2200)
      await t.act('show')
      await t.sleep(5200)
    }
  },
  {
    name: 'widget',
    scene: 'widget',
    viewport: { width: 1280, height: 800 },
    out: OUT,
    async play(t) {
      await t.sleep(600)
      await t.drag('.desk__widget', { x: 330, y: 170 }, 1700)
      await t.sleep(900)
      await t.drag('.desk__widget', { x: 1010, y: 150 }, 1500)
      await t.sleep(900)
      await t.drag('.desk__widget', { x: 1040, y: 640 }, 1300)
      await t.sleep(900)
    }
  },
  {
    name: 'tv-reconecta',
    scene: 'tv-reconecta',
    viewport: { width: 1280, height: 800 },
    out: OUT,
    cursor: false,
    fps: 12,
    settle: 2200,
    async play(t) {
      await t.sleep(1800)
      await t.act('loose')
      await t.sleep(2600)
      await t.act('back')
      await t.sleep(3400)
    }
  },
  {
    name: 'espiar',
    scene: 'espiar',
    viewport: { width: 1280, height: 800 },
    out: OUT,
    fps: 12,
    settle: 2200,
    start: { x: 640, y: 700 },
    async play(t) {
      await t.move('[data-peek-app]', 900)
      await t.sleep(400)
      await t.move('[data-peek-thumb]', 400)
      await t.sleep(2200)
      await t.move({ x: 620, y: 700 }, 700)
      await t.sleep(600)
      await t.act('fixed')
      await t.sleep(900)
      await t.move('[data-peek-app]', 900)
      await t.sleep(400)
      await t.move('[data-peek-thumb]', 400)
      await t.sleep(2400)
      await t.move({ x: 620, y: 700 }, 700)
      await t.sleep(700)
    }
  },
  {
    name: 'cores-claras',
    scene: 'cores-claras',
    viewport: { width: 960, height: 600 },
    out: OUT,
    setup: (t) => t.act('before'),
    async play(t) {
      await t.move('.champ:nth-child(1) .timer-controls__main', 900)
      await t.sleep(1700)
      await t.act('after')
      await t.sleep(900)
      await t.move('.champ:nth-child(2) .timer-controls__main', 900)
      await t.sleep(1300)
      await t.move('.champ:nth-child(1) .timer-controls__main', 900)
      await t.sleep(1500)
    }
  }
]
