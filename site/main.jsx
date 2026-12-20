import { createRoot } from 'react-dom/client'
import heading from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url'
import body from '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url'
import Site from './Site.jsx'

// Bundled, so the 3D market also works without a connection.
globalThis.nexoraThree = () => Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js')]).then(([THREE, O]) => ({ THREE, OrbitControls: O.OrbitControls }))

const fonts = document.createElement('style')
fonts.textContent = `@font-face{font-family:"Bricolage Grotesque";src:url(${heading});font-weight:200 800}@font-face{font-family:"Hanken Grotesk";src:url(${body});font-weight:100 900}`
document.head.append(fonts)
createRoot(document.getElementById('root')).render(<Site />)
