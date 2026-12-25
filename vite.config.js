import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const REQUIRED_ENV = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']

export default defineConfig(({ command, mode }) => {
  // Vite bakes these values in at build time. Without them the site would
  // deploy but show a blank page, so stop the build with a clear message.
  if (command === 'build') {
    const env = loadEnv(mode, process.cwd(), 'VITE_')
    const missing = REQUIRED_ENV.filter((name) => !env[name])
    if (missing.length) {
      throw new Error(
        `Missing environment variables: ${missing.join(', ')}. ` +
          'On Vercel: Project Settings > Environment Variables, then redeploy. ' +
          'Locally: copy .env.example to .env.local and fill it in.'
      )
    }
  }

  return { plugins: [react(), tailwindcss()] }
})
