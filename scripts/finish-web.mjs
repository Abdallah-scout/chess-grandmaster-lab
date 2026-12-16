// GitHub Pages answers unknown addresses with 404.html. A copy of the app there makes links like /play work.
import { copyFileSync } from 'node:fs'
copyFileSync('dist-web/index.html', 'dist-web/404.html')
