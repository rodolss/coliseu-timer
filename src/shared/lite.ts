/**
 * Modo leve: on computers with little memory the TVs drop their decorative animations. A computer
 * sold as "8 GB" reports about 7.8 GiB to Windows; anything under 10 GiB counts as low.
 */
const LOW_MEMORY_BYTES = 10 * 1024 ** 3

export function isLowMemory(totalBytes: number): boolean {
  return totalBytes < LOW_MEMORY_BYTES
}
