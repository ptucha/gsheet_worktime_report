import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { JWT } from 'google-auth-library'
import { google } from 'googleapis'

/**
 * Сервис для работы с Google API.
 *
 * Конфигурация подключения — google.config.json (ключ сервисного аккаунта
 * Google, файл в .gitignore). Шаблон — google.config.example.json.
 *
 * Использование:
 *   import { googleService } from './services/google.service.js'
 *   const values = await googleService.readSheetValues(spreadsheetId, 'Лист1!A1:Z100')
 */

export interface GoogleConfig {
  client_email: string
  private_key: string
  /** Опционально: пользователь, от имени которого действует сервисный аккаунт */
  subject?: string
}

let jwtClient: JWT | null = null

// Читаем конфигурацию из google.config.json (файл в .gitignore)
export function loadGoogleConfig(): GoogleConfig {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), 'google.config.json'), 'utf-8'),
  )
}

// JWT-клиент для авторизации в Google API (создаётся лениво, один раз)
export function getAuthClient(): JWT {
  if (jwtClient) return jwtClient
  const config = loadGoogleConfig()
  jwtClient = new JWT({
    email: config.client_email,
    key: config.private_key,
    // subject: config.subject, // если нужен domain-wide delegation
    scopes: [
      'https://www.googleapis.com/auth/spreadsheets.readonly',
      'https://www.googleapis.com/auth/spreadsheets',
      'https://www.googleapis.com/auth/drive.readonly',
    ],
  })
  return jwtClient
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