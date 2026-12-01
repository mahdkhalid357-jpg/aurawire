import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    watch: {
      // The .NET backend lives inside this folder; its build output (bin/obj)
      // gets locked during `dotnet run`, which crashes Vite's file watcher.
      ignored: ['**/AuraWire.API/**', '**/_backup_sqlserver_migrations/**'],
    },
  },
})
