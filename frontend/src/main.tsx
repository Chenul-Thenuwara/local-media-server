import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { PlayerProvider } from './components/music/MiniPlayer.tsx'
import { restoreSession } from './lib/session'

// A sign-in without "Remember me" ends when the browser closes
restoreSession().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <PlayerProvider>
        <App />
      </PlayerProvider>
    </StrictMode>,
  )
})

