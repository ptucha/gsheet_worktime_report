import { Router } from 'express'
import { pool } from './db.js'
import { readSheetValues } from './services/google.service.js'
import { POSITIONS } from './users.js'

// Роутер для инструментов работы с Google Sheets
export const toolRouter = Router()

/**
 * Извлекает id таблицы из её URL.
 * Поддерживает форматы:
 *   https://docs.google.com/spreadsheets/d/<id>/edit...
 *   https://docs.google.com/spreadsheets/d/<id>
 */
export function extractSpreadsheetId(url: string): string | null {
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

interface UpdateUserRequest {
  name?: string
  position?: string | null
}

// POST /api/gsheet/update
// Обновляет сотрудника из таблицы users данными пользователя из Google-таблицы:
// если запись с таким именем есть — обновляет у неё должность,
// если нет — создаёт новую запись с указанными именем и должностью.
toolRouter.post('/api/gsheet/update', async (req, res) => {
  const { name, position } = (req.body ?? {}) as UpdateUserRequest
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ error: 'Поле name обязательно' })
  }
  const trimmedName = name.trim()
  const trimmedPosition =
    typeof position === 'string' && position.trim() !== '' ? position.trim() : null
  if (!trimmedPosition) {
    return res.status(400).json({ error: 'Поле position обязательно' })
  }
  if (!(POSITIONS as readonly string[]).includes(trimmedPosition)) {
    return res.status(400).json({ error: `position должен быть одним из: ${POSITIONS.join(', ')}` })
  }

  // Ищем запись с таким именем; если есть — обновляем должность, иначе создаём
  const { rows } = await pool.query<{ id: string; created: boolean }>(
    `WITH existing AS (
       SELECT id FROM users WHERE name = $1 LIMIT 1
     ),
     updated AS (
       UPDATE users SET position = $2
       WHERE id = (SELECT id FROM existing)
       RETURNING id, false AS created
     ),
     inserted AS (
       INSERT INTO users (name, position)
       SELECT $1, $2
       WHERE NOT EXISTS (SELECT 1 FROM updated)
       RETURNING id, true AS created
     )
     SELECT * FROM updated
     UNION ALL
     SELECT * FROM inserted`,
    [trimmedName, trimmedPosition],
  )

  const row = rows[0]
  res.json({
    id: Number(row.id),
    name: trimmedName,
    position: trimmedPosition,
    created: row.created,
  })
})