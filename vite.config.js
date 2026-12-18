import { defineConfig } from 'vite'

// The page source is src/index.html, so the built index.html and assets/
// can live at the repo root without overwriting the source page.
// GitHub Pages then serves the built site straight from the main branch.
// Relative base lets the built site load its assets from any folder,
// including a GitHub Pages project path such as /3D-Theatre-/.
export default defineConfig({
  root: 'src',
  base: './',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
})
