import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [
        { name: 'map-vendor', test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/, priority: 20 },
        { name: 'station-snapshot', test: /src[\\/]data[\\/]publishedStations\.json$/, priority: 20 },
      ] } },
    },
  },
})
