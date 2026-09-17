import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFile(join(root, 'src', file), 'utf8')

const [login, register, supabase, oauth, api] = await Promise.all([
  read('pages/Login.jsx'),
  read('pages/Register.jsx'),
  read('services/supabase.js'),
  read('services/oauth.js'),
  read('services/api.js'),
])

for (const legacyProvider of ['Yahoo', 'Apple', 'yahoo', 'apple']) {
  if (login.includes(legacyProvider) || register.includes(legacyProvider)) {
    throw new Error(`Legacy provider remains in auth UI: ${legacyProvider}`)
  }
}

if (!login.includes("handleSocialClick('google')")
  || !login.includes("handleSocialClick('discord')")
  || !login.includes('label="Nomor Telepon"')) {
  throw new Error('Login must expose Gmail, Discord OAuth, and phone login')
}
if (!register.includes("socialLogin('discord'")) {
  throw new Error('Registration must expose Discord OAuth')
}
if (!supabase.includes("['google', 'discord']") || !oauth.includes("api.post('/auth/oauth'")) {
  throw new Error('Discord OAuth is not wired through Supabase and the backend exchange')
}
if (!api.includes("api.post('/auth/login'")) {
  throw new Error('Password/phone login is not wired to the backend')
}

console.log('Auth provider wiring check passed')
