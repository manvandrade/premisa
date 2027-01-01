import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { TooltipProvider } from '@/components/ui/tooltip'
import { captureSessionToken } from '@/lib/api'
import './styles.css'
import './styles/folio.css'

captureSessionToken()

const root = document.getElementById('root')
if (root) createRoot(root).render(
  <StrictMode>
    <TooltipProvider delayDuration={300}>
      <App />
    </TooltipProvider>
  </StrictMode>,
)
