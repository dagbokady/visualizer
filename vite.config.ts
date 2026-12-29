import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { relays } from './relay.ts'

export default defineConfig({ plugins: [react(), relays()], server: { port: 5188, strictPort: true } })
