import '@fontsource/alegreya/400.css'
import '@fontsource/alegreya/500.css'
import '@fontsource/alegreya/700.css'
import '@fontsource/alegreya/400-italic.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/500.css'
import '@fontsource/alegreya-sans/700.css'
import './styles.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { loadLanguage } from './i18n'
import { APP } from './site'
import { watchInstall } from './install'
import { setFx } from './ui/fx'

watchInstall()
setFx('subtle') // before the first paint; the stored choice follows once the settings are read

// The app module is loaded after the translations, because many texts are fixed when a module is first read.
void loadLanguage().then(() => import('./App')).then(({ App }) => createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>))
if (!APP) registerSW({ immediate: true })
