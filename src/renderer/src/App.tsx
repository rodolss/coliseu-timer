import { IdentifyView } from './views/IdentifyView'
import { PanelView } from './views/PanelView'
import { TvView } from './views/TvView'
import { WidgetView } from './views/WidgetView'

export function App() {
  const params = new URLSearchParams(window.location.search)
  const view = params.get('view') ?? 'panel'
  if (view === 'identify') {
    return <IdentifyView n={params.get('n') ?? '?'} label={params.get('label') ?? ''} primary={params.get('primary') === '1'} />
  }
  // The hidden page that opens the TV windows (they then share its one process): nothing to show.
  if (view === 'host') return null
  if (view === 'widget') return <WidgetView />
  if (view === 'tv') return <TvView tvId={params.get('id') ?? ''} />
  return <PanelView />
}
