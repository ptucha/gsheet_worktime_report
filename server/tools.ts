import { Router } from 'express'
import { pool } from './db.js'
import { readSheetValues } from './services/google.service.js'

// Роутер для инструментов работы с Google Sheets
export const toolRouter = Router()

/**
 * Извлекает id таблицы из её URL.
 * Поддерживает форматы:
 *   https://docs.google.com/spreadsheets/d/<id>/edit...
 *   https://docs.google.com/spreadsheets/d/<id>
 */
function extractSpreadsheetId(url: string): string | null {
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
  return match ? match[1] : null
}

interface ShowUsersRequest {
  /** id документа из БД (gsheet_documents.id) */
  id?: number
}

// POST /api/tool/show_users
// Выводит список сотрудников выбранного документа:
// по id загружает документ из БД, из url извлекает id Google-таблицы,
// по Google API читает вторую (B — имя) и третью (C — должность) колонки
// начиная с 8-й строки, пропуская строки с пустым именем.
// Возвращает [{name, position, should_be_updated}]: should_be_updated = false,
// если в таблице users есть строка с совпадающими name и position, иначе true.
toolRouter.post('/api/tool/show_users', async (req, res) => {
  const { id } = (req.body ?? {}) as ShowUsersRequest
  if (id === undefined || !Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'id должен быть целым положительным числом (id документа)' })
  }

  // 1. Загружаем документ из БД
  const { rows } = await pool.query<{ url: string }>(
    'SELECT url FROM gsheet_documents WHERE id = $1',
    [id],
  )
  if (rows.length === 0) {
    return res.status(404).json({ error: `Документ ${id} не найден` })
  }

  // 2. Из url документа получаем id Google-таблицы
  const spreadsheetId = extractSpreadsheetId(rows[0].url)
  if (!spreadsheetId) {
    return res.status(400).json({ error: `Не удалось извлечь id таблицы из url: ${rows[0].url}` })
  }

  // 3. Читаем вторую (B — имя) и третью (C — должность) колонки
  //    начиная с 8-й строки по Google API. B8:C — от 8-й строки до конца.
  let raw: (string | number | boolean | null)[][]
  try {
    raw = await readSheetValues(spreadsheetId, 'B8:C')
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return res.status(502).json({
      error: `Не удалось прочитать таблицу ${spreadsheetId}: ${message.split('\n')[0]}`,
    })
  }

  // 4. Собираем список: имя из колонки B, должность из колонки C.
  //    Строки с пустой ячейкой имени пропускаются; пустая должность -> null.
  //    Для каждого пользователя проверяем: есть ли в таблице users строка,
  //    где совпадают и name, и position (should_be_updated = false),
  //    иначе should_be_updated = true.
  interface SheetUser {
    name: string
    position: string | null
    should_be_updated: boolean
  }
  const users: SheetUser[] = []

  for (const row of raw) {
    const name = row?.[0] !== null && row?.[0] !== undefined ? String(row[0]).trim() : ''
    if (!name) continue // пустые ячейки имени пропускаются
    const position =
      row?.[1] !== null && row?.[1] !== undefined && String(row[1]).trim() !== ''
        ? String(row[1]).trim()
        : null

    // Проверяем наличие строки с совпадающими name и position.
    // position IS NOT DISTINCT FROM ... корректно сравнивает и с NULL.
    const existing = await pool.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM users WHERE name = $1 AND position IS NOT DISTINCT FROM $2
       ) AS exists`,
      [name, position],
    )
    const should_be_updated = !existing.rows[0].exists

    users.push({ name, position, should_be_updated })
  }

  res.json(users)
})