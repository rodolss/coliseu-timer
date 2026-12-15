import type { TvWindowPlan } from '@shared/displays'

export interface WindowChanges {
  /** TVs whose window is destroyed. */
  close: string[]
  /** TVs that get a new window (framed: a test-mode window with a title bar). */
  open: { tvId: string; framed: boolean }[]
  /** Plans for windows that stay, to apply (fullscreen on its screen, on top or not, ...). */
  apply: TvWindowPlan[]
}

/**
 * What the TV windows must do to follow the plans. A TV with no screen to show on (the computer's
 * own screen, or a screen that was unplugged) has no window at all: an invisible window would only
 * use memory (its alarms are sounded by the panel). A window that must change frame is made again.
 */
export function planWindowChanges(
  plans: TvWindowPlan[],
  open: ReadonlyMap<string, { framed: boolean }>,
  opening: ReadonlySet<string>
): WindowChanges {
  const changes: WindowChanges = { close: [], open: [], apply: [] }
  const planned = new Set(plans.map((p) => p.tvId))
  for (const tvId of open.keys()) if (!planned.has(tvId)) changes.close.push(tvId)
  for (const plan of plans) {
    const current = open.get(plan.tvId)
    if (plan.mode === 'hidden') {
      if (current) changes.close.push(plan.tvId)
      continue
    }
    const framed = plan.mode === 'windowed'
    if (current && current.framed === framed) {
      changes.apply.push(plan)
      continue
    }
    if (current) changes.close.push(plan.tvId)
    else if (opening.has(plan.tvId)) continue
    changes.open.push({ tvId: plan.tvId, framed })
  }
  return changes
}

/**
 * What the desktop widget's window must do. With nothing to show it is closed (it would only use
 * memory). While the panel is in front it is only concealed (made see-through and click-through),
 * never hidden: a transparent window that was hidden stops receiving the mouse on Windows.
 */
export function widgetAction(rows: number, wanted: boolean, exists: boolean): 'none' | 'open' | 'show' | 'conceal' | 'close' {
  if (rows === 0) return exists ? 'close' : 'none'
  if (wanted) return exists ? 'show' : 'open'
  return exists ? 'conceal' : 'none'
}
