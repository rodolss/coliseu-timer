// The animations of 1.12.0's notes (see ../record.mjs): the registration list, who owes and the reports.
// 1080 wide: a wider window is clipped to this computer's screen.
const VIEW = { width: 1080, height: 675 }
const OUT = { width: 720, height: 450 }
const take = (name, play) => ({ name, scene: 'inscritos', viewport: VIEW, out: OUT, fps: 12, play })

export const takes = [
  take('inscritos', async (t) => {
    await t.sleep(900)
    await t.click('.champ__roster', 900)
    await t.sleep(1500)
    await t.click('.roster__row[aria-label="Bruno Lima"] .roster__pay', 900)
    await t.sleep(900)
    await t.click('.roster__row[aria-label="Bruno Lima"] .roster__debt', 900)
    await t.sleep(1000)
    await t.click('text:Colar lista', 900)
    await t.sleep(500)
    await t.click('[aria-label="Lista copiada do site"]', 600)
    await t.type('Iara Luz', 70)
    await t.sleep(700)
    await t.click('text:Adicionar 1 nome', 800)
    await t.sleep(2200)
  }),
  take('finalizar', async (t) => {
    await t.sleep(1300)
    await t.click('.timer-controls__main', 900)
    await t.sleep(2000)
    await t.click('.dialog__actions .btn--primary', 900)
    await t.sleep(3000)
  }),
  take('pendencias', async (t) => {
    await t.sleep(900)
    await t.click('text:Pendências', 900)
    await t.sleep(3600)
  }),
  take('relatorios', async (t) => {
    await t.sleep(900)
    await t.click('text:Relatórios', 900)
    await t.sleep(2600)
    await t.click('text:Jogadores', 900)
    await t.sleep(2800)
  })
]
