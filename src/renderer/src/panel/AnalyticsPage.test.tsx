import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test } from 'vitest'
import { makeState } from '../test-utils'
import { AnalyticsPage } from './AnalyticsPage'

const NOW = new Date(2026, 11, 10, 14).getTime()
const DAY = 86_400_000
const roster = (id: string, game: string, daysAgo: number, players: number) => ({ id, name: 'Commander', game, createdAt: NOW - daysAgo * DAY, fee: 20, entries: Array.from({ length: players }, (_, i) => ({ playerId: `p${i}`, paidAt: NOW })) })
const state = makeState({
  presets: [],
  rosters: [roster('1', 'Magic', 2, 12), roster('2', 'Magic', 9, 12), roster('3', 'Magic', 40, 8), roster('4', 'Magic', 45, 8), roster('5', 'Pokémon', 50, 20), roster('6', 'Lorcana', 3, 4)]
})

test('where to invest, who has more and less public, and who is stopped', () => {
  render(<AnalyticsPage state={state} now={NOW} />)
  fireEvent.click(screen.getByRole('radio', { name: '30 dias' }))
  const highlight = (name: string) => screen.getByRole('group', { name })
  expect(highlight('Onde investir')).toHaveTextContent('MagicPúblico médio +50%')
  expect(highlight('Maior público')).toHaveTextContent('Magic24 inscrições em 2 torneios')
  expect(highlight('Menor público')).toHaveTextContent('Lorcana4 inscrições em 1 torneio')
  expect(highlight('Há mais tempo parado')).toHaveTextContent('PokémonÚltimo torneio há 50 dias')
  expect(screen.getByRole('row', { name: /Lorcana/ })).toHaveTextContent('Pouca gente')
  expect(screen.getByRole('row', { name: /Pokémon/ })).toHaveTextContent('ParadoSem torneio nem inscrição há 50 dias')
})

test('the details of a game: its formats and days of the week', () => {
  render(<AnalyticsPage state={state} now={NOW} />)
  fireEvent.click(screen.getByRole('button', { name: 'Ver detalhes de Lorcana' }))
  const dialog = screen.getByRole('dialog', { name: 'Lorcana' })
  expect(within(dialog).getByRole('region', { name: 'Formatos que trazem mais gente' })).toHaveTextContent('Commandermédia 4 · 1 torneio')
  expect(within(dialog).getByRole('region', { name: 'Melhores dias da semana' })).toHaveTextContent('Segunda')
})

test('the month by game, and the month before', () => {
  render(<AnalyticsPage state={state} now={NOW} />)
  fireEvent.click(screen.getByRole('tab', { name: 'Mês a mês' }))
  expect(screen.getByRole('row', { name: /Magic/ })).toHaveTextContent('Magic2412R$ 480')
  fireEvent.click(screen.getByRole('button', { name: 'Mês anterior' }))
  expect(screen.queryByRole('row', { name: /Lorcana/ })).not.toBeInTheDocument()
})

test('with nothing played yet it says how it fills up', () => {
  render(<AnalyticsPage state={makeState()} now={NOW} />)
  expect(screen.getByText('Ainda não há torneios para analisar')).toBeInTheDocument()
})
