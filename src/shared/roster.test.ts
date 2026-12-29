import { describe, expect, test } from 'vitest'
import { applyCommand, championshipInputFromPreset, type Command } from './commands'
import type { AppState, NewId } from './model'
import { defaultState, parseState } from './persistence'
import { debtsOf, fitRoster, parseNames, parseTom, pendencies, playerHistory, playerStats, refunds } from './roster'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 10, 14).getTime()
let n = 0
const newId: NewId = () => `id${++n}`
const run = (s: AppState, cmd: Command, at = NOW) => applyCommand(s, cmd, at, newId)

/** A state with one tournament of the first model (Magic, R$ 20). */
function setup() {
  const base = defaultState(newId)
  const s = run(base, { type: 'championship/create', input: championshipInputFromPreset(base.presets[0]!) })
  return { s, id: s.championships[0]!.id }
}
const add = (s: AppState, id: string, names: string[], at = NOW) => run(s, { type: 'roster/add', id, people: names.map((name) => ({ name })) }, at)
const playerId = (s: AppState, name: string) => s.players.find((p) => p.name === name)!.id

describe('names pasted from a game site', () => {
  test('one per line, without numbering, extra columns, headers or blanks', () => {
    expect(parseNames('Nome\tStatus\n1. Ana Souza\tConfirmado\n2) Bruno Lima;ok\n\n  3 - Caio  Reis \n12\n')).toEqual(['Ana Souza', 'Bruno Lima', 'Caio Reis'])
  })

  test('a TOM file gives each player with the Pokémon ID', () => {
    const xml = '<tournament><players><player userid="123"><firstname>Ana</firstname><lastname>Souza &amp; Cia</lastname></player></players></tournament>'
    expect(parseTom(xml)).toEqual([{ name: 'Ana Souza & Cia', alias: '123' }])
    expect(parseTom('not a tom file')).toEqual([])
  })
})

describe('the list of a tournament', () => {
  test('creates each player once, whatever the accents and case, and sets how many play', () => {
    const { s, id } = setup()
    const next = add(add(s, id, ['José Silva', 'Ana']), id, ['jose  silva', 'ANA', 'Bia'])
    expect(next.players.map((p) => p.name)).toEqual(['José Silva', 'Ana', 'Bia'])
    expect(next.rosters[0]!.entries).toHaveLength(3)
    expect(next.rosters[0]!.fee).toBe(20)
    expect(next.championships[0]!.players).toBe(3)
  })

  test('a known ID finds the player under another name', () => {
    const { s, id } = setup()
    let next = add(s, id, ['Ana Souza'])
    next = run(next, { type: 'player/update', id: playerId(next, 'Ana Souza'), name: 'Ana Souza', phone: '', aliases: 'anas, 123' })
    next = run(next, { type: 'roster/add', id, people: [{ name: 'A. Souza', alias: '123' }] })
    expect(next.players).toHaveLength(1)
    expect(next.rosters[0]!.entries).toHaveLength(1)
  })

  test('marks who already signed up in the official app, apart from the payment, and it is kept', () => {
    const { s, id } = setup()
    let next = add(s, id, ['Ana', 'Bia'])
    next = run(next, { type: 'roster/signup', id, playerId: playerId(next, 'Ana'), signedUp: true })
    expect(next.rosters[0]!.entries.map((e) => [e.signedUpAt ?? null, e.paidAt])).toEqual([[NOW, null], [null, null]])
    const reopened = parseState(JSON.parse(JSON.stringify(next)), NOW, newId)
    expect(reopened.rosters[0]!.entries.map((e) => e.signedUpAt ?? null)).toEqual([NOW, null])
    next = run(next, { type: 'roster/signup', id, playerId: playerId(next, 'Ana'), signedUp: false })
    expect(next.rosters[0]!.entries[0]!.signedUpAt).toBeNull()
  })

  test('paid and not paid, removal, and the fee', () => {
    const { s, id } = setup()
    let next = add(s, id, ['Ana', 'Bia'])
    next = run(next, { type: 'roster/pay', id, playerId: playerId(next, 'Ana'), paid: true })
    expect(next.rosters[0]!.entries.map((e) => e.paidAt)).toEqual([NOW, null])
    next = run(next, { type: 'roster/remove', id, playerId: playerId(next, 'Bia') })
    expect(next.championships[0]!.players).toBe(1)
    expect(run(next, { type: 'roster/fee', id, fee: 35 }).rosters[0]!.fee).toBe(35)
  })

  test('survives the tournament being removed, and a restart', () => {
    const { s, id } = setup()
    const next = run(add(s, id, ['Ana']), { type: 'championship/remove', id })
    expect(next.rosters).toHaveLength(1)
    const loaded = parseState(JSON.parse(JSON.stringify(next)), NOW, newId)
    expect(loaded.rosters).toEqual(next.rosters)
    expect(loaded.players).toEqual(next.players)
  })
})

describe('who owes', () => {
  test('only once the tournament is over (ended, removed or from another day)', () => {
    const { s, id } = setup()
    const listed = add(s, id, ['Ana', 'Bia'])
    expect(pendencies(listed, NOW)).toEqual([])
    const ended = run(listed, { type: 'championship/end', id })
    expect(pendencies(ended, NOW).map((p) => [p.name, p.total, p.items.length])).toEqual([['Ana', 20, 1], ['Bia', 20, 1]])
    expect(pendencies(listed, NOW + DAY)).toHaveLength(2)
    const paid = run(ended, { type: 'roster/pay', id, playerId: playerId(ended, 'Ana'), paid: true })
    expect(pendencies(paid, NOW).map((p) => p.name)).toEqual(['Bia'])
    expect(debtsOf(paid, playerId(paid, 'Bia'), NOW, 'other')).toHaveLength(1)
    expect(debtsOf(paid, playerId(paid, 'Bia'), NOW, id)).toHaveLength(0)
  })
})

describe('a tournament called off before starting', () => {
  test('nobody owes it, who had paid gets the money back, and it is not in the numbers', () => {
    const { s, id } = setup()
    let next = add(s, id, ['Ana', 'Bia'])
    next = run(next, { type: 'roster/pay', id, playerId: playerId(next, 'Ana'), paid: true })
    next = run(next, { type: 'championship/cancel', id })
    expect(next.championships).toEqual([])
    expect(pendencies(next, NOW + 5 * DAY)).toEqual([])
    expect(refunds(next).map((r) => [r.name, r.fee])).toEqual([['Ana', 20]])
    expect(playerHistory(next, playerId(next, 'Ana'), NOW)).toMatchObject({ visits: 0, paid: 0, items: [{ status: 'cancelled' }] })
    expect(parseState(JSON.parse(JSON.stringify(next)), NOW, newId).rosters[0]!.cancelledAt).toBe(NOW)
    const given = run(next, { type: 'roster/pay', id, playerId: playerId(next, 'Ana'), paid: false })
    expect(refunds(given)).toEqual([])
  })

  test('an empty list leaves nothing behind; a started one is not called off', () => {
    const { s, id } = setup()
    const fee = run(s, { type: 'roster/fee', id, fee: 30 })
    expect(run(fee, { type: 'championship/cancel', id }).rosters).toEqual([])
    const started = { ...s, championships: s.championships.map((c) => ({ ...c, startedAt: NOW })) }
    expect(run(started, { type: 'championship/cancel', id })).toBe(started)
  })
})

describe('the history of a player', () => {
  test('each registration, newest first, with when it was paid and the totals', () => {
    const base = setup().s
    const roster = (id: string, days: number, fee: number | null, paidAt: number | null, game = 'Magic') => ({ id, name: 'Commander', game, createdAt: NOW - days * DAY, fee, entries: [{ playerId: 'a', paidAt }, { playerId: 'b', paidAt: null }] })
    const s = { ...base, championships: [], players: [{ id: 'a', name: 'Ana', phone: '', aliases: [] }], rosters: [roster('1', 30, 20, NOW - 30 * DAY), roster('2', 20, 25, NOW - 5 * DAY), roster('3', 10, 30, null, 'Pokémon'), roster('4', 5, 0, null)] }
    const h = playerHistory(s, 'a', NOW)!
    expect(h.items.map((i) => [i.rosterId, i.status, i.players])).toEqual([['4', 'free', 2], ['3', 'due', 2], ['2', 'paid', 2], ['1', 'paid', 2]])
    expect(h).toMatchObject({ due: 30, paid: 45, visits: 4, payments: 2, onTime: 1, first: NOW - 30 * DAY, last: NOW - 5 * DAY, games: [{ game: 'Magic', count: 3, spent: 45 }, { game: 'Pokémon', count: 1, spent: 0 }] })
    expect(playerHistory(s, 'x', NOW)).toBeNull()
  })
})

describe('reports', () => {
  test('by player: visits, what was paid and who stopped coming', () => {
    const { s, id } = setup()
    let next = add(s, id, ['Ana'])
    next = run(next, { type: 'roster/pay', id, playerId: playerId(next, 'Ana'), paid: true })
    expect(playerStats(next, NOW)[0]).toMatchObject({ name: 'Ana', visits: 1, spent: 20, away: false })
    expect(playerStats(next, NOW + 31 * DAY)[0]!.away).toBe(true)
    // A shorter period leaves the older visits out, but not the last time they came.
    expect(playerStats(next, NOW + 31 * DAY, 30)[0]).toMatchObject({ visits: 0, spent: 0, last: NOW, away: true })
  })
})

describe('closing the registrations before the start', () => {
  const status = (s: AppState) => s.championships[0]!.timer.status

  test('a new tournament waits for them; closed, it starts', () => {
    const { s, id } = setup()
    expect(status(run(s, { type: 'timer/toggle', id }))).toBe('ready')
    const closed = run(s, { type: 'roster/close', id })
    expect(closed.championships[0]!.registrationClosedAt).toBe(NOW)
    expect(status(run(closed, { type: 'timer/toggle', id }))).toBe('running')
  })

  test('reopened, it waits again, until it has started', () => {
    const { s, id } = setup()
    const reopened = run(run(s, { type: 'roster/close', id }), { type: 'roster/reopen', id })
    expect(status(run(reopened, { type: 'timer/toggle', id }))).toBe('ready')
    const started = run(run(s, { type: 'roster/close', id }), { type: 'timer/toggle', id })
    expect(run(started, { type: 'roster/reopen', id }).championships[0]!.registrationClosedAt).toBe(NOW)
  })

  test('is saved; a tournament already started by an older version is never held', () => {
    const { s, id } = setup()
    const closed = run(s, { type: 'roster/close', id })
    expect(parseState(JSON.parse(JSON.stringify(closed)), NOW, newId).championships[0]!.registrationClosedAt).toBe(NOW)
    const old = JSON.parse(JSON.stringify(s))
    delete old.championships[0].registrationClosedAt
    old.championships[0].startedAt = NOW - 1000
    const loaded = parseState(old, NOW, newId)
    expect(loaded.championships[0]!.registrationClosedAt).toBeNull()
    expect(status(run(loaded, { type: 'timer/toggle', id }))).toBe('running')
  })
})

describe('the entry fee, told before anyone is on the list', () => {
  test('is kept for the names that come, and leaves no empty list behind', () => {
    const { s, id } = setup()
    const told = run(s, { type: 'roster/fee', id, fee: 35 })
    expect(told.championships[0]!.players).toBeNull()
    expect(add(told, id, ['Ana']).rosters).toMatchObject([{ id, fee: 35, entries: [{ paidAt: null }] }])
    const ended = run(run(run(told, { type: 'roster/close', id }), { type: 'timer/toggle', id }), { type: 'championship/end', id })
    expect(ended.history[0]!.rosterId).toBeUndefined()
  })

  test('means nothing for a tournament that does not exist', () => {
    const { s } = setup()
    expect(run(s, { type: 'roster/fee', id: 'nope', fee: 35 }).rosters).toEqual([])
  })
})

describe('no more people than the store seats', () => {
  const small = () => {
    const { s, id } = setup()
    return { s: { ...s, settings: { ...s.settings, storeCapacity: 3 } }, id }
  }

  test('a list stops at the capacity, and who is left out is not registered either', () => {
    const { s, id } = small()
    const next = add(s, id, ['Ana', 'Bia', 'Caio', 'Duda', 'Edu'])
    expect(next.rosters[0]!.entries).toHaveLength(3)
    expect(next.championships[0]!.players).toBe(3)
    expect(next.players.map((p) => p.name)).toEqual(['Ana', 'Bia', 'Caio'])
    expect(add(next, id, ['Duda'])).toBe(next)
  })

  test('says who does not fit; repeated names take no seat', () => {
    const { s, id } = small()
    const next = add(s, id, ['Ana', 'Bia'])
    const { fits, leftOut } = fitRoster(next, id, ['ana', 'Caio', 'CAIO', 'Duda'].map((name) => ({ name })))
    expect(fits.map((p) => p.name)).toEqual(['ana', 'Caio', 'CAIO'])
    expect(leftOut.map((p) => p.name)).toEqual(['Duda'])
  })

  test('someone leaving opens a seat', () => {
    const { s, id } = small()
    const full = add(s, id, ['Ana', 'Bia', 'Caio'])
    const freed = run(full, { type: 'roster/remove', id, playerId: playerId(full, 'Bia') })
    expect(add(freed, id, ['Duda']).rosters[0]!.entries).toHaveLength(3)
  })
})
