import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Port 3000 matches Supabase's default Site URL, so email verification links work out of the box.
  server: { port: 3000, strictPort: true, open: true },
  preview: { port: 3000 },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts') || id.includes('d3-')) return 'charts'
            if (id.includes('jspdf') || id.includes('html2canvas')) return 'pdf'
            if (id.includes('@supabase')) return 'supabase'
          }
        },
      },
    },
  },
})
