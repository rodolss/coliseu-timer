type OutputLike = Pick<MediaDeviceInfo, 'deviceId' | 'groupId' | 'kind'>

const PSEUDO_IDS = new Set(['default', 'communications'])

/**
 * Turns an output id into the real device behind it: '' and 'default' (Windows' default output)
 * become the id of the device that currently is the default, matched through its groupId.
 */
export function makeDeviceKey(devices: OutputLike[]): (id: string) => string {
  const outputs = devices.filter((d) => d.kind === 'audiooutput')
  const defaultGroup = outputs.find((d) => d.deviceId === 'default')?.groupId
  const real = outputs.find((d) => !PSEUDO_IDS.has(d.deviceId) && d.groupId === defaultGroup)?.deviceId
  const defaultKey = real ?? 'default'
  return (id) => (id === '' || id === 'default' ? defaultKey : id)
}
