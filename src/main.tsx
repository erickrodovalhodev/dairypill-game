import { render } from 'preact'
// Approved typefaces, self-hosted (latin subset only) so nothing depends on Google or Notion.
import '@fontsource/instrument-serif/latin-400.css'
import '@fontsource/geist-mono/latin-300.css'
import '@fontsource/geist-mono/latin-600.css'
import './styles.css'
import { App } from './App'
import { isMusicPlaying } from './sound'

render(<App />, document.getElementById('app')!)

// QA hook (read-only): lets the automated journey confirm the background music is running.
;(window as unknown as { __lbMusic: () => boolean }).__lbMusic = isMusicPlaying
