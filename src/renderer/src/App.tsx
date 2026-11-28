import { IdentifyView } from './views/IdentifyView'
import { TvView } from './views/TvView'

export function App() {
  const params = new URLSearchParams(window.location.search)
  const view = params.get('view') ?? 'panel'
  if (view === 'identify') {
    return <IdentifyView n={params.get('n') ?? '?'} label={params.get('label') ?? ''} primary={params.get('primary') === '1'} />
  }
  if (view === 'tv') return <TvView tvId={params.get('id') ?? ''} />
  return <main className="placeholder">ColiseuTCG Timer — {view}</main>
}
