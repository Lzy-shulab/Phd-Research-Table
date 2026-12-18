import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import { MobileApp } from './App'
import { mobile } from './controller'
import './mobile.css'
import './calendar.css'
import './agenda.css'
import './records.css'
import './submissions.css'
import '../interface/control-light'
import './glass.css'
import '../interface/garden.css'
import './garden-mobile.css'

createRoot(document.getElementById('root')!).render(<MobileApp />)
void mobile.initialize()
