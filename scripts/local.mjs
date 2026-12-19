// Run a local server or the browser suite against the CLI stack without
// printing keys or replacing a developer's existing hosted .env.local.
import { execFileSync, spawn } from 'node:child_process'
const status = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { encoding: 'utf8' }))
const url = new URL(status.API_URL)
if (!['127.0.0.1', 'localhost'].includes(url.hostname) || !status.PUBLISHABLE_KEY || !status.SECRET_KEY)
  throw new Error('Start local Supabase with npm run db:start first.')
const testing = process.argv[2] === 'test'
const child = spawn(
  testing ? 'playwright' : 'next',
  testing ? ['test', ...process.argv.slice(3)] : ['dev', '--hostname', '127.0.0.1', '--port', '3417'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: status.SECRET_KEY,
    },
  },
)
child.on('exit', (code) => {
  process.exitCode = code ?? 1
})
