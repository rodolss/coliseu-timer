import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { startTimer, tickTimer } from '@shared/timer'
import { installFakeApi, makeChampionship, makeState, makeTv } from '../test-utils'
import { TvScreen, TvView } from './TvView'

const NOW = new Date(2026, 10, 28, 14, 7).getTime()

describe('TvScreen', () => {
  test('shows the championship in its slot and an empty slot with the logo', () => {
    const magic = makeChampionship({ name: 'MAGIC', round: 1, totalRounds: 4 })
    const tv = makeTv({ layout: 2, slots: [magic.id, null] })
    render(<TvScreen tv={tv} championships={[magic]} now={NOW} />)
    expect(screen.getByText('MAGIC')).toBeInTheDocument()
    expect(screen.getByText('RODADA 1 DE 4')).toBeInTheDocument()
    expect(screen.getAllByTestId('tv-slot')).toHaveLength(2)
    expect(screen.getByTestId('tv-slot-empty')).toHaveAttribute('src', './coliseutcg-logo.png')
  })

  test('idle screen with logo and clock when no slot is filled', () => {
    const tv = makeTv({ layout: 2, slots: [null, null], message: 'Inscrições abertas' })
    render(<TvScreen tv={tv} championships={[]} now={NOW} />)
    expect(screen.getByTestId('tv-idle')).toBeInTheDocument()
    expect(screen.getByAltText('ColiseuTCG')).toBeInTheDocument()
    expect(screen.getByText('14:07')).toBeInTheDocument()
    expect(screen.getByText('Inscrições abertas')).toBeInTheDocument()
  })

  test('a finished, unconfirmed championship flashes with its end message', () => {
    const base = makeChampionship({ overtimeEnabled: false, endMessage: 'TEMPO! 3 turnos extras' })
    const timer = tickTimer(startTimer({ ...base.timer, overtimeEnabled: false }, NOW - 5_000_000), NOW)
    const done = { ...base, timer }
    const tv = makeTv({ slots: [done.id] })
    render(<TvScreen tv={tv} championships={[done]} now={NOW} />)
    expect(screen.getByText('TEMPO! 3 turnos extras')).toBeInTheDocument()
    expect(screen.getByTestId('tv-slot')).toHaveClass('tv-slot--alert')
  })

  test('the end message also shows during overtime', () => {
    const base = makeChampionship({ durationMs: 1000 })
    const running = { ...base, timer: startTimer(base.timer, NOW - 61_000) }
    render(<TvScreen tv={makeTv({ slots: [running.id] })} championships={[running]} now={NOW} />)
    expect(screen.getByText('TEMPO! 5 turnos extras')).toBeInTheDocument()
  })

  test('the TV message shows in the bottom bar', () => {
    const magic = makeChampionship()
    const tv = makeTv({ slots: [magic.id], message: 'Pareamentos no mural' })
    render(<TvScreen tv={tv} championships={[magic]} now={NOW} />)
    expect(screen.getByTestId('tv-bar')).toHaveTextContent('Pareamentos no mural')
  })
})

test('TvView loads the state and renders its TV', async () => {
  const magic = makeChampionship({ name: 'POKEMON' })
  const tv = makeTv({ slots: [magic.id] })
  installFakeApi(makeState({ championships: [magic], tvs: [tv] }))
  render(<TvView tvId={tv.id} />)
  expect(await screen.findByText('POKEMON')).toBeInTheDocument()
})

describe('rotation', () => {
  test.each([0, 90, 180, 270] as const)('the TV picture is drawn rotated by %i°', async (rotation) => {
    const magic = makeChampionship({ name: 'MAGIC' })
    const tv = makeTv({ slots: [magic.id], rotation })
    installFakeApi(makeState({ championships: [magic], tvs: [tv] }))
    render(<TvView tvId={tv.id} />)
    await screen.findByText('MAGIC')
    expect(screen.getByTestId('tv-rotor')).toHaveAttribute('data-rotation', String(rotation))
  })
})
