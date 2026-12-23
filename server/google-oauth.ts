import { Router, type Request, type Response } from 'express'
import {
  GOOGLE_SCOPES,
  createOAuthClient,
  getRedirectUri,
  hasStoredCredentials,
  resetAuthClient,
  saveStoredCredentials,
} from './services/google.service.js'

// Роутер OAuth-авторизации Google (от имени пользователя)
export const authRouter = Router()

// Куда вернуть пользователя после авторизации.
// По умолчанию — на главную страницу этого же сервера;
// в dev-режиме клиент живёт на другом порту, задайте CLIENT_URL=http://localhost:5173
function clientRedirectUrl(): string {
  return process.env.CLIENT_URL ?? '/'
}

// GET /api/auth/google — редирект на страницу согласия Google
authRouter.get('/api/auth/google', (_req, res) => {
  try {
    const client = createOAuthClient()
    const url = client.generateAuthUrl({
      access_type: 'offline', // нужен refresh_token
      prompt: 'consent', // всегда запрашивать согласие, чтобы Google выдал refresh_token
      scope: GOOGLE_SCOPES,
    })
    res.redirect(url)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    res.status(500).json({ error: message })
  }
})

// GET /api/auth/status — статус авторизации Google
authRouter.get('/api/auth/status', (_req, res) => {
  res.json({ authorized: hasStoredCredentials() })
})

// Обработка возврата от Google: обмениваем code на токены и сохраняем refresh token
async function handleCallback(req: Request, res: Response) {
  const errorParam = typeof req.query.error === 'string' ? req.query.error : null
  if (errorParam) {
    return res.status(400).send(`Авторизация Google отклонена: ${errorParam}`)
  }

  const code = typeof req.query.code === 'string' ? req.query.code : null
  if (!code) {
    return res.status(400).send('В запросе нет параметра code')
  }

  try {
    const client = createOAuthClient()
    const { tokens } = await client.getToken(code)
    if (!tokens.refresh_token) {
      return res
        .status(400)
        .send(
          'Google не выдал refresh_token. Отзовите доступ приложения в настройках ' +
            'аккаунта Google и повторите авторизацию.',
        )
    }

    saveStoredCredentials({
      access_token: tokens.access_token ?? undefined,
      refresh_token: tokens.refresh_token,
      scope: tokens.scope ?? undefined,
      token_type: tokens.token_type ?? undefined,
      expiry_date: tokens.expiry_date ?? undefined,
    })
    resetAuthClient()
    res.redirect(clientRedirectUrl())
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    res.status(502).send(`Не удалось получить токены Google: ${message.split('\n')[0]}`)
  }
}

authRouter.get('/api/auth/google/callback', handleCallback)

// Если redirect_uri из настроек (web-клиент) отличается от стандартного —
// обрабатываем callback и по этому пути. Путь '/' не перехватываем.
try {
  const callbackPath = new URL(getRedirectUri(), 'http://localhost').pathname
  if (callbackPath !== '/' && callbackPath !== '/api/auth/google/callback') {
    authRouter.get(callbackPath, handleCallback)
  }
} catch {
  // файл gcp-oauth.keys.json ещё не настроен — маршруты работают как есть
}
