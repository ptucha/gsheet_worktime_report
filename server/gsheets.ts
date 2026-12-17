import { Router } from 'express'
import { pool } from './db.js'

// Роутер для работы с GSheet-документами
export const gsheetRouter = Router()

const STATUSES = ['created', 'inprogress', 'done'] as const

interface GSheetDocument {
  id: number
  name: string
  url: string
  status: (typeof STATUSES)[number]
  created: Date
  updated: Date
}

function parseId(raw: string): number | null {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) return null
  return id
}

// GET /gsheets — список всех документов
gsheetRouter.get('/api/gsheets', async (_req, res) => {
  const { rows } = await pool.query<GSheetDocument>(
    'SELECT * FROM gsheet_documents ORDER BY id',
  )
  res.json(rows)
})

// GET /gsheet/:id — один документ
gsheetRouter.get('/api/gsheet/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rows } = await pool.query<GSheetDocument>(
    'SELECT * FROM gsheet_documents WHERE id = $1',
    [id],
  )
  if (rows.length === 0) return res.status(404).json({ error: `Документ ${id} не найден` })
  res.json(rows[0])
})

// POST /gsheet — создать новый документ, возвращает id нового документа
gsheetRouter.post('/api/gsheet', async (req, res) => {
  const { name, url, status } = (req.body ?? {}) as {
    name?: string
    url?: string
    status?: string
  }
  if (!name || !url) return res.status(400).json({ error: 'Поля name и url обязательны' })
  const st = status ?? 'created'
  if (!(STATUSES as readonly string[]).includes(st)) {
    return res.status(400).json({ error: `status должен быть одним из: ${STATUSES.join(', ')}` })
  }

  const { rows } = await pool.query<GSheetDocument>(
    'INSERT INTO gsheet_documents (name, url, status) VALUES ($1, $2, $3) RETURNING *',
    [name, url, st],
  )
  // Возвращаем id нового документа
  res.status(201).json({ id: Number(rows[0].id) })
})

// POST /gsheet/:id — изменить существующий документ
gsheetRouter.post('/api/gsheet/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { name, url, status } = (req.body ?? {}) as {
    name?: string
    url?: string
    status?: string
  }
  if (status !== undefined && !(STATUSES as readonly string[]).includes(status)) {
    return res.status(400).json({ error: `status должен быть одним из: ${STATUSES.join(', ')}` })
  }

  try {
    const { rows } = await pool.query<GSheetDocument>(
      `UPDATE gsheet_documents SET
         name = COALESCE($1, name),
         url = COALESCE($2, url),
         status = COALESCE($3, status),
         updated = now()
       WHERE id = $4
       RETURNING *`,
      [name ?? null, url ?? null, status ?? null, id],
    )
    if (rows.length === 0) return res.status(404).json({ error: `Документ ${id} не найден` })
    res.json(rows[0])
  } catch (err) {
    // 23505 — unique violation (документ с таким id уже существует)
    if ((err as { code?: string }).code === '23505') {
      return res.status(409).json({ error: `Документ с id ${id} уже существует` })
    }
    throw err
  }
})

// DELETE /gsheet/:id — удалить документ
gsheetRouter.delete('/api/gsheet/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rowCount } = await pool.query('DELETE FROM gsheet_documents WHERE id = $1', [id])
  if ((rowCount ?? 0) === 0) return res.status(404).json({ error: `Документ ${id} не найден` })
  res.status(204).end()
})