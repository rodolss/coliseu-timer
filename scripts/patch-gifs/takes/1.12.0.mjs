// The animations of 1.12.0's notes (see ../record.mjs).
// 1080 wide: a wider window is clipped to this computer's screen.
const VIEW = { width: 1080, height: 675 }
const OUT = { width: 720, height: 450 }
const take = (name, play) => ({ name, scene: 'inscritos', viewport: VIEW, out: OUT, fps: 12, play })
// On the TV everything moves at once: smaller and with fewer pictures, or the GIF gets heavy.
const tv = (name, play, more = {}) => ({ name, scene: 'tv', viewport: VIEW, out: { width: 560, height: 350 }, fps: 7, cursor: false, hold: 600, play, ...more })

export const takes = [
  take('etapas', async (t) => {
    await t.sleep(900)
    await t.click('.champ__open', 900)
    await t.sleep(1300)
    await t.click('.setup__step', 800)
    await t.sleep(1600)
    for (let i = 0; i < 3; i++) {
      await t.click('text:Continuar', 700)
      await t.sleep(1500)
    }
  }),
  take('inscritos', async (t) => {
    await t.click('.champ__open', 700)
    await t.sleep(1000)
    await t.click('[aria-label^="Nome do jogador"], [placeholder="Nome do jogador"]', 700)
    await t.type('Nina Prado', 70)
    await t.click('text:Adicionar', 600)
    await t.sleep(1000)
    await t.click('.roster__row[aria-label="Bruno Lima"] .roster__pay:not(.roster__pay--app)', 800)
    await t.sleep(900)
    await t.click('.roster__row[aria-label="Duda Alves"] .roster__pay:not(.roster__pay--app)', 700)
    await t.sleep(1500)
  }),
  take('boosters', async (t) => {
    await t.click('.champ__open', 700)
    await t.sleep(700)
    await t.click('.setup__step', 700)
    await t.sleep(700)
    await t.click('text:Boosters', 700)
    await t.sleep(700)
    await t.click('[aria-label="Nome do booster 1"]', 600)
    await t.type('Play', 70)
    await t.click('[aria-label="Preço do booster 1 (R$)"]', 400)
    await t.type('25', 90)
    await t.sleep(700)
    await t.click('[aria-label="Adicionar booster 1"]', 500)
    await t.type('Collector', 60)
    await t.click('[aria-label="Preço do booster 2 (R$)"]', 400)
    await t.type('60', 90)
    await t.sleep(2200)
  }),
  tv('lista-tv', async (t) => {
    await t.sleep(1200)
    await t.act('list')
    await t.sleep(3500)
  }, { out: OUT, hold: 2500 }),
  tv('batalha', async (t) => {
    await t.act('draw', 'battle', 40_000, 19_000)
    await t.sleep(6500)
  }),
  tv('naval-corrida', async (t) => {
    await t.act('draw', 'naval', 40_000, 19_000)
    await t.sleep(4200)
    await t.act('draw', 'race', 40_000, 19_000)
    await t.sleep(4200)
  }),
  take('jogadores', async (t) => {
    await t.sleep(700)
    await t.click('text:Jogadores', 900)
    await t.sleep(1800)
    await t.click('text:6 meses', 800)
    await t.sleep(2500)
  }),
  take('analises', async (t) => {
    await t.sleep(700)
    await t.click('text:Análises', 900)
    await t.sleep(1800)
    await t.click('text:3 meses', 800)
    await t.sleep(1800)
    await t.click('text:Mês a mês', 800)
    await t.sleep(2500)
  }),
  take('calendario', async (t) => {
    await t.sleep(700)
    await t.click('text:Calendário', 900)
    await t.sleep(2600)
  })
]
