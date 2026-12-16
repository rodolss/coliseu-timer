import { expect, test } from 'vitest'
import { samePage } from './page-url'

const OURS = 'file:///c:/Program%20Files/ColiseuTCG%20Timer/resources/app.asar/out/renderer/index.html?view=tv&id=a'

test('a page is the same however Windows writes its path (drive letter case, escaping)', () => {
  expect(samePage(OURS, OURS)).toBe(true)
  expect(samePage(OURS, 'file:///C:/Program%20Files/ColiseuTCG%20Timer/resources/app.asar/out/renderer/index.html?view=tv&id=a')).toBe(true)
  expect(samePage('file:///C:/Users/Jo%C3%A3o/app/index.html?view=widget', 'file:///C:/Users/João/app/index.html?view=widget')).toBe(true)
  expect(samePage('http://localhost:5173/?view=tv&id=a', 'http://localhost:5173/?view=tv&id=a')).toBe(true)
})

test('another view, another TV, another file or another site is not the same page', () => {
  expect(samePage(OURS, OURS.replace('id=a', 'id=b'))).toBe(false)
  expect(samePage(OURS, OURS.replace('view=tv&id=a', 'view=panel'))).toBe(false)
  expect(samePage(OURS, OURS.replace('index.html', 'other.html'))).toBe(false)
  expect(samePage(OURS, 'https://example.com/index.html?view=tv&id=a')).toBe(false)
  expect(samePage(OURS, 'not a url')).toBe(false)
})
