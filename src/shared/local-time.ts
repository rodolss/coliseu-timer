/** Local calendar dates and times (the store's clock), shared by the calendar and the commands. */

/** Epoch ms of a local date (YYYY-MM-DD) at a local time (HH:MM). */
export function localTime(date: string, time = '00:00'): number {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y!, m! - 1, d!, hh!, mm!).getTime()
}

/** The local date (YYYY-MM-DD) of an instant. */
export function localDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
