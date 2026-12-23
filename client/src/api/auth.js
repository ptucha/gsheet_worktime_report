// Модуль для работы с OAuth-авторизацией Google (server/google-oauth.ts)

// URL начала OAuth-авторизации: браузер уходит на страницу согласия Google
export const googleAuthUrl = '/api/auth/google'

// Статус авторизации Google: { authorized: boolean }
export async function fetchGoogleAuthStatus() {
  const res = await fetch('/api/auth/status')
  if (!res.ok) {
    throw new Error(`Ошибка ${res.status}`)
  }
  return res.json()
}
