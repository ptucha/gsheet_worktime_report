import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { OAuth2Client } from 'google-auth-library'
import { google } from 'googleapis'

/**
 * Сервис для работы с Google API от имени пользователя (OAuth 2.0).
 *
 * Файлы конфигурации (лежат в каталоге server, в .gitignore):
 *  - gcp-oauth.keys.json — OAuth-клиент (client_id, client_secret)
 *  - .gdrive-server-credentials.json — сохранённый refresh token пользователя
 *
 * Авторизация выполняется один раз через браузер: GET /api/auth/google.
 * После этого сервер сам получает access token по refresh token.
 *
 * Использование:
 *   import { googleService } from './services/google.service.js'
 *   const values = await googleService.readSheetValues(spreadsheetId, 'Лист1!A1:Z100')
 */

export const OAUTH_KEYS_FILE = 'gcp-oauth.keys.json'
export const OAUTH_CREDENTIALS_FILE = '.gdrive-server-credentials.json'

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive',
]

export interface OAuthKeys {
  client_id: string
  client_secret: string
  redirect_uris?: string[]
  /** Тип OAuth-клиента: installed (Desktop) или web */
  client_type?: 'installed' | 'web'
}

export interface StoredCredentials {
  access_token?: string
  refresh_token: string
  scope?: string
  token_type?: string
  expiry_date?: number
}

function filePath(name: string): string {
  return resolve(process.cwd(), name)
}

// Читаем OAuth-клиент из gcp-oauth.keys.json (файл в .gitignore)
export function loadOAuthKeys(): OAuthKeys {
  const path = filePath(OAUTH_KEYS_FILE)
  if (!existsSync(path)) {
    throw new Error(`Не найден файл ${OAUTH_KEYS_FILE} в каталоге ${process.cwd()}`)
  }
  const raw = JSON.parse(readFileSync(path, 'utf-8'))
  // Google сохраняет ключи в обёртке { installed: {...} } или { web: {...} }
  const keys = raw.installed ?? raw.web ?? raw
  if (!keys?.client_id || !keys?.client_secret) {
    throw new Error(`В ${OAUTH_KEYS_FILE} не найдены client_id/client_secret`)
  }
  return {
    client_id: keys.client_id,
    client_secret: keys.client_secret,
    redirect_uris: keys.redirect_uris,
    client_type: raw.web ? 'web' : raw.installed ? 'installed' : undefined,
  }
}

// redirect_uri, который передаётся Google при авторизации.
// Для Desktop-клиента Google разрешает loopback-редирект с любым портом/путём,
// поэтому используем собственный callback. Для web-клиента — первый из настроенных.
export function getRedirectUri(): string {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI
  const keys = loadOAuthKeys()
  if (keys.client_type === 'web') {
    const first = keys.redirect_uris?.[0]
    if (first) return first
  }
  return 'http://localhost:3000/api/auth/google/callback'
}

// Читаем сохранённый refresh token (файл в .gitignore)
export function loadStoredCredentials(): StoredCredentials | null {
  const path = filePath(OAUTH_CREDENTIALS_FILE)
  if (!existsSync(path)) return null
  try {
    const raw = JSON.parse(readFileSync(path, 'utf-8'))
    return typeof raw?.refresh_token === 'string' && raw.refresh_token ? raw : null
  } catch {
    return null
  }
}

export function saveStoredCredentials(creds: StoredCredentials): void {
  writeFileSync(filePath(OAUTH_CREDENTIALS_FILE), JSON.stringify(creds, null, 2), 'utf-8')
}

export function hasStoredCredentials(): boolean {
  return loadStoredCredentials() !== null
}

let oauthClient: OAuth2Client | null = null

// Сбрасываем закэшированный клиент (например, после новой авторизации)
export function resetAuthClient(): void {
  oauthClient = null
}

// Новый OAuth2Client без токенов — для генерации URL и обмена code
export function createOAuthClient(): OAuth2Client {
  const keys = loadOAuthKeys()
  return new OAuth2Client({
    clientId: keys.client_id,
    clientSecret: keys.client_secret,
    redirectUri: getRedirectUri(),
  })
}

// Клиент с refresh token — используется для запросов к Sheets/Drive
export function getAuthClient(): OAuth2Client {
  if (oauthClient) return oauthClient
  const creds = loadStoredCredentials()
  if (!creds) {
    throw new Error(
      'Нет refresh token Google. Выполните авторизацию: GET /api/auth/google ' +
        'или нажмите кнопку на главной странице.',
    )
  }
  const client = createOAuthClient()
  client.setCredentials({ refresh_token: creds.refresh_token })

  // При обновлении access token сохраняем его в файл (refresh token не меняется)
  client.on('tokens', (tokens) => {
    const current = loadStoredCredentials()
    if (!current) return
    saveStoredCredentials({
      ...current,
      access_token: tokens.access_token ?? current.access_token,
      scope: tokens.scope ?? current.scope,
      token_type: tokens.token_type ?? current.token_type,
      expiry_date: tokens.expiry_date ?? current.expiry_date,
      refresh_token: tokens.refresh_token ?? current.refresh_token,
    })
  })

  oauthClient = client
  return client
}

// Клиент Google Sheets (создаётся лениво, один раз)
export function getSheetsClient() {
  return google.sheets({ version: 'v4', auth: getAuthClient() })
}

// Клиент Google Drive (создаётся лениво, один раз)
export function getDriveClient() {
  return google.drive({ version: 'v3', auth: getAuthClient() })
}

/**
 * Читает значения диапазона из Google-таблицы.
 * @param spreadsheetId id таблицы (из URL)
 * @param range диапазон в формате A1, например 'Лист1!A1:Z100'
 * @returns массив строк — каждая строка массив ячеек (может содержать undefined)
 */
export async function readSheetValues(
  spreadsheetId: string,
  range: string,
): Promise<(string | number | boolean | null)[][]> {
  const sheets = getSheetsClient()
  const response = await sheets.spreadsheets.values.get({ spreadsheetId, range })
  return response.data.values ?? []
}

/**
 * Пишет значения в диапазон Google-таблицы.
 * @param spreadsheetId id таблицы
 * @param range диапазон, например 'Лист1!A1'
 * @param values массив строк
 */
export async function writeSheetValues(
  spreadsheetId: string,
  range: string,
  values: (string | number | boolean | null)[][],
): Promise<void> {
  const sheets = getSheetsClient()
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: 'USER_ENTERED',
    requestBody: { values },
  })
}

/**
 * Создаёт копию Google-таблицы в том же каталоге с новым именем.
 * Копирование — операция Drive API (files.copy); копия кладётся
 * в те же родительские папки, что и оригинал.
 * @param spreadsheetId id исходной таблицы (из URL)
 * @param newName имя копии
 * @returns id, имя и URL созданной копии
 */
export async function copySpreadsheet(
  spreadsheetId: string,
  newName: string,
): Promise<{ id: string; name: string; url: string }> {
  const drive = getDriveClient()

  // 1. Родительские папки оригинала (тот же каталог)
  const src = await drive.files.get({
    fileId: spreadsheetId,
    fields: 'parents',
    supportsAllDrives: true,
  })
  const parents = src.data.parents ?? []

  // 2. Копия с новым именем в тех же папках.
  //    Если parents пуст — копия уйдёт в корень Drive пользователя.
  const copy = await drive.files.copy({
    fileId: spreadsheetId,
    requestBody: {
      name: newName,
      ...(parents.length > 0 ? { parents } : {}),
    },
    fields: 'id,name,webViewLink',
    supportsAllDrives: true,
  })

  return {
    id: copy.data.id!,
    name: copy.data.name ?? newName,
    url: copy.data.webViewLink!,
  }
}

// Русские названия месяцев в именительном падеже
export const MONTHS_RU = [
  'январь',
  'февраль',
  'март',
  'апрель',
  'май',
  'июнь',
  'июль',
  'август',
  'сентябрь',
  'октябрь',
  'ноябрь',
  'декабрь',
]

/**
 * Очищает скопированную таблицу:
 * для всех вкладок, кроме последней, начиная с 8-й строки и до строки
 * с «ИТОГО» в столбце D (не включая её): если в столбце D есть текст,
 * а в столбце E — число, значения этих ячеек удаляются.
 * @param spreadsheetId id таблицы (копии)
 */
export async function clearCopiedSpreadsheet(spreadsheetId: string): Promise<void> {
  const sheets = getSheetsClient()

  // 1. Метаданные листов в порядке вкладок
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets.properties(sheetId,title,index)',
  })
  const allSheets = (meta.data.sheets ?? [])
    .filter((s) => s.properties?.title)
    .sort((a, b) => (a.properties?.index ?? 0) - (b.properties?.index ?? 0))

  // Все вкладки, кроме последней
  const targetSheets = allSheets.slice(0, -1)
  if (targetSheets.length === 0) return

  const rangesToClear: string[] = []

  for (const sheet of targetSheets) {
    const title = sheet.properties!.title!
    const quoted = `'${title.replace(/'/g, "''")}'`

    // 2. Столбцы D и E начиная с 8-й строки.
    //    UNFORMATTED_VALUE: числа приходят числами, текст — строками.
    const resp = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `${quoted}!D8:E`,
      valueRenderOption: 'UNFORMATTED_VALUE',
    })
    const rows = resp.data.values ?? []

    // 3. Строка с «ИТОГО» в столбце D (граница очистки, не включается)
    const totalIdx = rows.findIndex((row) => {
      const d = row?.[0]
      return d !== null && d !== undefined && String(d).trim().toUpperCase().indexOf('ИТОГО') != -1
    })
    if (totalIdx === -1) continue // граница не найдена — вкладку не трогаем

    // 4. Строки от 8-й до строки «ИТОГО»: D — текст, E — число
    for (let i = 0; i < totalIdx; i++) {
      const d = rows[i]?.[0]
      const e = rows[i]?.[1]
      const dIsText = typeof d === 'string' && d.trim() !== ''
      const eIsNumber = typeof e === 'number' && Number.isFinite(e)
      if (dIsText && eIsNumber) {
        rangesToClear.push(`${quoted}!D${8 + i}:E${8 + i}`)
      }
    }
  }

  if (rangesToClear.length === 0) return

  // 5. Удаляем значения (форматирование сохраняется)
  await sheets.spreadsheets.values.batchClear({
    spreadsheetId,
    requestBody: { ranges: rangesToClear },
  })
}

/**
 * Обновляет заголовки листов скопированной таблицы.
 * На листах, где есть объединённые ячейки C5:D5, находится название вида
 * «за <месяц> <год> года»; оно заменяется на «за <месяц> <год> года»
 * с переданными месяцем и годом.
 * @param spreadsheetId id таблицы (копии)
 * @param monthIndex месяц (0 — январь)
 * @param year год
 */
export async function updateCopiedSpreadsheetTitles(
  spreadsheetId: string,
  monthIndex: number,
  year: number,
): Promise<void> {
  const sheets = getSheetsClient()

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(title),merges)',
  })

  // Листы, где есть объединение C5:D5
  // (C = 3-я колонка: startColumnIndex 2, endColumnIndex 4; 5-я строка: startRowIndex 4, endRowIndex 5)
  const candidates: string[] = []
  for (const sheet of meta.data.sheets ?? []) {
    const title = sheet.properties?.title
    if (!title) continue
    const hasMerge = (sheet.merges ?? []).some(
      (m) =>
        m.startRowIndex === 4 &&
        m.endRowIndex === 5 &&
        m.startColumnIndex === 2 &&
        m.endColumnIndex === 4,
    )
    if (hasMerge) candidates.push(title)
  }
  if (candidates.length === 0) return

  const ranges = candidates.map((t) => `'${t.replace(/'/g, "''")}'!C5`)
  const current = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
    valueRenderOption: 'UNFORMATTED_VALUE',
  })
  const valueRanges = current.data.valueRanges ?? []

  const titleText = `за ${MONTHS_RU[monthIndex]} ${year} года`
  const updates: { range: string; values: string[][] }[] = []

  valueRanges.forEach((vr, i) => {
    const raw = vr.values?.[0]?.[0]
    const text = raw === null || raw === undefined ? '' : String(raw)
    // Заменяем только если там действительно заголовок вида «за ... <год> года»
    if (/^\s*за\s+.+\s+\d{4}\s+года\s*$/i.test(text)) {
      updates.push({ range: ranges[i], values: [[titleText]] })
    }
  })

  if (updates.length === 0) return

  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: { valueInputOption: 'RAW', data: updates },
  })
}

/**
 * Возвращает метаданные таблицы (название, URL, список листов).
 */
export async function getSpreadsheetInfo(spreadsheetId: string) {
  const sheets = getSheetsClient()
  const response = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'properties.title,spreadsheetUrl,sheets.properties.title',
  })
  return response.data
}
