import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { startAnalytics } from './analytics.js'

// Optional privacy-friendly analytics (src/analytics.js). Does nothing unless VITE_GOATCOUNTER is set.
startAnalytics()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
