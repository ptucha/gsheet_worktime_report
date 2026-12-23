import { Router } from 'express'
import { pool } from './db.js'
import {
  MONTHS_RU,
  clearCopiedSpreadsheet,
  copySpreadsheet,
  updateCopiedSpreadsheetTitles,
} from './services/google.service.js'
import { extractSpreadsheetId } from './tools.js'

// Роутер для работы с GSheet-документами
export const gsheetRouter = Router()

const STATUSES = ['created', 'inprogress', 'done'] as const

interface GSheetDocument {
  id: number
  name: string
  url: string
  status: (typeof STATUSES)[number]
  month: string | null
  created: Date
  updated: Date
}

function parseId(raw: string): number | null {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) return null
  return id
}

// month — дата «год + месяц», день всегда 1-е число.
// Принимает 'YYYY-MM' или 'YYYY-MM-01'; нормализует к первому числу месяца.
// Возвращает null, если поле не передано; undefined — если передано невалидно.
function parseMonth(raw: unknown): Date | null | undefined {
  if (raw === null || raw === undefined) return null
  if (typeof raw !== 'string') return undefined
  const match = raw.match(/^(\d{4})-(\d{2})(?:-01)?$/)
  if (!match) return undefined
  const month = Number(match[2])
  if (month < 1 || month > 12) return undefined
  return new Date(Date.UTC(Number(match[1]), month - 1, 1))
}

// GET /gsheets — список всех документов
gsheetRouter.get('/api/gsheets', async (_req, res) => {
  const { rows } = await pool.query<GSheetDocument>(
    'SELECT *, month::text AS month FROM gsheet_documents ORDER BY id',
  )
  res.json(rows)
})

// GET /gsheet/:id — один документ
gsheetRouter.get('/api/gsheet/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rows } = await pool.query<GSheetDocument>(
    'SELECT *, month::text AS month FROM gsheet_documents WHERE id = $1',
    [id],
  )
  if (rows.length === 0) return res.status(404).json({ error: `Документ ${id} не найден` })
  res.json(rows[0])
})

// POST /gsheet — создать новый документ, возвращает id нового документа
gsheetRouter.post('/api/gsheet', async (req, res) => {
  const { name, url, status, month } = (req.body ?? {}) as {
    name?: string
    url?: string
    status?: string
    month?: string
  }
  if (!name || !url) return res.status(400).json({ error: 'Поля name и url обязательны' })
  const st = status ?? 'created'
  if (!(STATUSES as readonly string[]).includes(st)) {
    return res.status(400).json({ error: `status должен быть одним из: ${STATUSES.join(', ')}` })
  }
  const monthDate = parseMonth(month)
  if (monthDate === undefined) {
    return res.status(400).json({ error: 'month должен быть датой вида YYYY-MM (день всегда 1-е число) или YYYY-MM-01' })
  }

  const { rows } = await pool.query<GSheetDocument>(
    'INSERT INTO gsheet_documents (name, url, status, month) VALUES ($1, $2, $3, $4) RETURNING *, month::text AS month',
    [name, url, st, monthDate],
  )
  // Возвращаем id нового документа
  res.status(201).json({ id: Number(rows[0].id) })
})

// POST /gsheet/:id — изменить существующий документ
gsheetRouter.post('/api/gsheet/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { name, url, status, month } = (req.body ?? {}) as {
    name?: string
    url?: string
    status?: string
    month?: string
  }
  if (status !== undefined && !(STATUSES as readonly string[]).includes(status)) {
    return res.status(400).json({ error: `status должен быть одним из: ${STATUSES.join(', ')}` })
  }
  const monthDate = parseMonth(month)
  if (monthDate === undefined) {
    return res.status(400).json({ error: 'month должен быть датой вида YYYY-MM (день всегда 1-е число) или YYYY-MM-01' })
  }

  const { rows } = await pool.query<GSheetDocument>(
    `UPDATE gsheet_documents SET
       name = COALESCE($1, name),
       url = COALESCE($2, url),
       status = COALESCE($3, status),
       month = COALESCE($4, month),
       updated = now()
     WHERE id = $5
     RETURNING *, month::text AS month`,
    [name ?? null, url ?? null, status ?? null, monthDate, id],
  )
  if (rows.length === 0) return res.status(404).json({ error: `Документ ${id} не найден` })
  res.json(rows[0])
})

// Имя копии по умолчанию: «Отчёт <месяц> <год>» (текущие месяц и год)
function defaultCopyName(monthIndex: number, year: number): string {
  return `Отчет ${MONTHS_RU[monthIndex]} ${year}`
}

// POST /gsheet/:id/copy — создать копию Google-таблицы документа
// в том же каталоге с новым именем (по умолчанию «Отчёт <месяц> <год>»)
// и очистить её (см. clearCopiedSpreadsheet)
gsheetRouter.post('/api/gsheet/:id/copy', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { name } = (req.body ?? {}) as { name?: string }

  const { rows } = await pool.query<{ name: string; url: string }>(
    'SELECT name, url FROM gsheet_documents WHERE id = $1',
    [id],
  )
  if (rows.length === 0) return res.status(404).json({ error: `Документ ${id} не найден` })

  const spreadsheetId = extractSpreadsheetId(rows[0].url)
  if (!spreadsheetId) {
    return res.status(400).json({ error: `Не удалось извлечь id таблицы из url: ${rows[0].url}` })
  }

  // Текущие месяц и год: из них строится имя копии и обновляются заголовки листов
  const now = new Date()
  const monthIndex = now.getMonth()
  const year = now.getFullYear()

  const copyName =
    typeof name === 'string' && name.trim() !== '' ? name.trim() : defaultCopyName(monthIndex, year)

  let copy: { id: string; name: string; url: string }
  try {
    copy = await copySpreadsheet(spreadsheetId, copyName)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return res.status(502).json({
      error: `Не удалось скопировать таблицу ${spreadsheetId}: ${message.split('\n')[0]}`,
    })
  }

  try {
    await clearCopiedSpreadsheet(copy.id)
    await updateCopiedSpreadsheetTitles(copy.id, monthIndex, year)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return res.status(502).json({
      error:
        `Таблица скопирована (id ${copy.id}, ${copy.url}), ` +
        `но не удалось её очистить/обновить заголовки: ${message.split('\n')[0]}`,
    })
  }

  // Создаём запись о копии в gsheet_documents: имя и url — из копии, статус created
  const { rows: inserted } = await pool.query<{ id: number }>(
    'INSERT INTO gsheet_documents (name, url, status) VALUES ($1, $2, $3) RETURNING id',
    [copy.name, copy.url, 'created'],
  )

  res.status(201).json({ ...copy, documentId: Number(inserted[0].id) })
})

// DELETE /gsheet/:id — удалить документ
gsheetRouter.delete('/api/gsheet/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rowCount } = await pool.query('DELETE FROM gsheet_documents WHERE id = $1', [id])
  if ((rowCount ?? 0) === 0) return res.status(404).json({ error: `Документ ${id} не найден` })
  res.status(204).end()
})