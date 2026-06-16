import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// No StrictMode — it double-fires effects and double-starts RAF loops
createRoot(document.getElementById('root')).render(<App />)
