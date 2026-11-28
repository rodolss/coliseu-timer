import { expect, test } from 'vitest'
import { pickableWindows } from './window-capture'

const source = (id: string, name: string) => ({ id, name, thumbnail: `data:${id}`, icon: null })

test('lists the open windows with their preview, leaving out this program and untitled ones', () => {
  expect(
    pickableWindows([
      source('w1', 'Pareamentos - Google Chrome'),
      source('w2', 'ColiseuTCG Timer'),
      source('w3', 'ColiseuTCG Timer — Tela Esquerda'),
      source('w4', ''),
      source('w5', 'Classificação – Microsoft Edge')
    ])
  ).toEqual([source('w1', 'Pareamentos - Google Chrome'), source('w5', 'Classificação – Microsoft Edge')])
})
