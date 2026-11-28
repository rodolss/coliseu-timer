import { expect, test } from 'vitest'
import { makeDeviceKey } from './devices'

const device = (deviceId: string, groupId: string) => ({ deviceId, groupId, kind: 'audiooutput' as const })

test('"Windows default" resolves to the real device that is currently the default', () => {
  const key = makeDeviceKey([
    device('default', 'g-jbl'),
    device('communications', 'g-headset'),
    device('headset-id', 'g-headset'),
    device('jbl-id', 'g-jbl')
  ])
  expect(key('')).toBe('jbl-id')
  expect(key('default')).toBe('jbl-id')
  expect(key('headset-id')).toBe('headset-id')
})

test('before devices are known, "Windows default" stays a key of its own', () => {
  const key = makeDeviceKey([])
  expect(key('')).toBe('default')
  expect(key('hdmi-1')).toBe('hdmi-1')
})
