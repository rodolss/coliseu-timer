import { render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { App } from './App'
import { installFakeApi, makeState } from './test-utils'

afterEach(() => window.history.replaceState({}, '', '/'))

test('the hidden host page, which opens the TV windows, shows nothing', () => {
  installFakeApi(makeState())
  window.history.replaceState({}, '', '/?view=host')
  const { container } = render(<App />)
  expect(container).toBeEmptyDOMElement()
})
