import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerServiceWorker } from './services/notificationService'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Installable app + notifications. Registered after load so it never slows the first paint.
if (import.meta.env.PROD) window.addEventListener('load', () => registerServiceWorker())
