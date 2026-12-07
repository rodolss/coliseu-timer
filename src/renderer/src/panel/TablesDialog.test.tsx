import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { AppState, Championship } from '@shared/model'
import { installFakeApi, makeChampionship, makeState } from '../test-utils'
import { ChampionshipList } from './ChampionshipList'
import { TablesDialog } from './TablesDialog'

const NOW = 1_000_000
const commander = (partial: Partial<Championship> = {}) =>
  makeChampionship({ id: 'cmd', name: 'Commander', image: 'logo:magic', color: '#7c3aed', players: 25, firstTable: 1, startedAt: NOW - 60_000, ...partial })
const pauper = (partial: Partial<Championship> = {}) =>
  makeChampionship({ id: 'pau', name: 'Pauper', image: 'logo:magic', color: '#16a34a', players: 23, firstTable: 29, startedAt: NOW - 60_000, ...partial })

function show(championships: Championship[]): AppState {
  const state = makeState({ championships })
  installFakeApi(state)
  render(<TablesDialog state={state} now={NOW} onClose={vi.fn()} />)
  return state
}

const row = (name: string) => screen.getByRole('listitem', { name })

describe('TablesDialog', () => {
  test('each tournament with its game logo, round, tables and players', () => {
    show([commander(), pauper()])
    expect(screen.getByRole('dialog', { name: 'Mesas da loja' })).toBeInTheDocument()
    expect(row('Commander')).toHaveTextContent('Mesas 1 a 13')
    expect(row('Commander')).toHaveTextContent('25 jogadores · 13 mesas')
    expect(row('Pauper')).toHaveTextContent('Mesas 29 a 40')
    expect(row('Pauper')).toHaveTextContent('RODADA 1 DE 4')
    expect(within(row('Pauper')).getByTestId('tables-logo').getAttribute('src')).toBeTruthy()
  })

  test('a tournament without a game logo shows its initial', () => {
    show([commander({ image: null })])
    expect(within(row('Commander')).queryByTestId('tables-logo')).not.toBeInTheDocument()
    expect(within(row('Commander')).getByText('C')).toBeInTheDocument()
  })

  test('how full the store is, how much is free and where the next tournament fits', () => {
    show([commander(), pauper()])
    expect(screen.getByTestId('tables-usage')).toHaveTextContent('25 de 54 mesas')
    expect(screen.getByTestId('tables-free')).toHaveTextContent('29 mesas')
    expect(screen.getByTestId('tables-free')).toHaveTextContent('cabem mais 58 jogadores')
    expect(screen.getByTestId('tables-gap')).toHaveTextContent('Mesas 14 a 28')
    expect(screen.getByTestId('tables-gap')).toHaveTextContent('15 mesas seguidas · até 30 jogadores')
  })

  test('the map shows each tournament on its tables; it is only to look at', () => {
    show([commander(), pauper()])
    expect(screen.getAllByTestId('store-table')).toHaveLength(9)
    expect(screen.getByTitle('Mesa 29 · Pauper')).toHaveAttribute('data-state', 'busy')
    expect(screen.getByTitle('Mesa 14')).toHaveAttribute('data-state', 'free')
    expect(screen.queryByRole('button', { name: /Começar na mesa/ })).not.toBeInTheDocument()
  })

  test('pointing at a tournament lights its tables on the map and dims the rest', () => {
    show([commander(), pauper()])
    fireEvent.mouseEnter(row('Pauper'))
    expect(screen.getByTitle('Mesa 29 · Pauper')).toHaveAttribute('data-focus', 'true')
    expect(screen.getByTitle('Mesa 1 · Commander')).toHaveAttribute('data-dim', 'true')
    fireEvent.mouseLeave(row('Pauper'))
    expect(screen.getByTitle('Mesa 1 · Commander')).not.toHaveAttribute('data-dim')
  })

  test('tournaments sharing tables are pointed out', () => {
    show([commander({ players: 16 }), pauper({ players: 10, firstTable: 5 })])
    expect(screen.getByText('Commander e Pauper dividem as mesas 5 a 8.')).toBeInTheDocument()
    expect(screen.getByTitle('Mesa 6 · Commander, Pauper')).toHaveAttribute('data-state', 'clash')
  })

  test('a tournament without tables told is listed as such; an ended one is not listed', () => {
    show([commander(), pauper({ firstTable: null }), makeChampionship({ name: 'Modern', players: 8, firstTable: 20, ended: true })])
    expect(row('Pauper')).toHaveTextContent('Sem mesas informadas')
    expect(screen.queryByRole('listitem', { name: 'Modern' })).not.toBeInTheDocument()
  })

  test('with no tournament on, every table is free', () => {
    show([])
    expect(screen.getByText(/Nenhum torneio em andamento/)).toBeInTheDocument()
    expect(screen.getByTestId('tables-usage')).toHaveTextContent('0 de 54 mesas')
    expect(screen.getByTestId('tables-gap')).toHaveTextContent('Mesas 1 a 54')
  })

  test('a full store says so', () => {
    show([commander({ players: 108 })])
    expect(screen.getByTestId('tables-gap')).toHaveTextContent('Nenhuma mesa livre')
  })
})

describe('the Ver mesas button', () => {
  let state: AppState
  beforeEach(() => {
    state = makeState({ championships: [commander()] })
    installFakeApi(state)
  })

  test('the championships header shows how full the store is and opens its tables', () => {
    render(<ChampionshipList state={state} now={NOW} onCreate={vi.fn()} onEdit={vi.fn()} />)
    const button = screen.getByRole('button', { name: 'Ver mesas' })
    expect(button).toHaveTextContent('13/54')
    fireEvent.click(button)
    const dialog = screen.getByRole('dialog', { name: 'Mesas da loja' })
    expect(within(dialog).getByRole('listitem', { name: 'Commander' })).toBeInTheDocument()
  })

  test('not shown when there are no championships', () => {
    render(<ChampionshipList state={{ ...state, championships: [] }} now={NOW} onCreate={vi.fn()} onEdit={vi.fn()} />)
    expect(screen.queryByRole('button', { name: 'Ver mesas' })).not.toBeInTheDocument()
  })
})
