import { defineConfig } from 'vite'

// Relative base lets the built site load its assets from any folder,
// including a GitHub Pages project path such as /3D-Theatre-/.
export default defineConfig({
  base: './',
})
