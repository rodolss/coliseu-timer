import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

const view = new URLSearchParams(location.search).get('view') ?? 'panel'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <h1 style={{ color: '#f7f4ef', fontFamily: 'Segoe UI', fontSize: '6vmin' }}>ColiseuTCG Timer — {view}</h1>
  </StrictMode>
)
