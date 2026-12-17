import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  root: 'src/ui',
  plugins: [viteSingleFile()],
  build: {
    outDir: '../../dist',
    emptyOutDir: false,
    target: 'es2022',
    assetsInlineLimit: 100000000,
    rollupOptions: {
      input: 'src/ui/index.html',
    },
  },
});
