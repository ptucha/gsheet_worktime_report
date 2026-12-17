import { Router } from 'express'
import { pool } from './db.js'

// Роутер для рабочих часов
export const hourRouter = Router()

interface WorkHour {
  id: number
  document_id: number
  user_id: number | null
  hours: number
  created: Date
  updated: Date
}

function parseId(raw: string): number | null {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) return null
  return id
}

// hours — smallint (0..32767); 0 допустим (например, отпуск/праздник)
function parseHours(raw: unknown): number | undefined {
  if (raw === undefined) return undefined
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > 32767) {
    return NaN // маркер невалидного значения
  }
  return raw
}

const SELECT_FIELDS = 'id, document_id, user_id, hours, created, updated'

// GET /api/hours — список всех записей
hourRouter.get('/api/hours', async (_req, res) => {
  const { rows } = await pool.query<WorkHour>(
    `SELECT ${SELECT_FIELDS} FROM work_hours ORDER BY id`,
  )
  res.json(rows)
})

// GET /api/hour/:id — одна запись
hourRouter.get('/api/hour/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rows } = await pool.query<WorkHour>(
    `SELECT ${SELECT_FIELDS} FROM work_hours WHERE id = $1`,
    [id],
  )
  if (rows.length === 0) return res.status(404).json({ error: `Запись ${id} не найдена` })
  res.json(rows[0])
})

// GET /api/hours/document/:documentId — часы выбранного документа,
// отсортированные по убыванию month документа
hourRouter.get('/api/hours/document/:documentId', async (req, res) => {
  const documentId = parseId(req.params.documentId)
  if (documentId === null) return res.status(400).json({ error: 'documentId должен быть целым положительным числом' })

  const { rows } = await pool.query<WorkHour>(
    `SELECT w.${SELECT_FIELDS.replace(/,/g, ', w.')}
       FROM work_hours w
       JOIN gsheet_documents d ON d.id = w.document_id
      WHERE w.document_id = $1
      ORDER BY d.month DESC NULLS LAST, w.id DESC`,
    [documentId],
  )
  res.json(rows)
})

// GET /api/hours/user/:userId — часы выбранного пользователя,
// отсортированные по убыванию month документа
hourRouter.get('/api/hours/user/:userId', async (req, res) => {
  const userId = parseId(req.params.userId)
  if (userId === null) return res.status(400).json({ error: 'userId должен быть целым положительным числом' })

  const { rows } = await pool.query<WorkHour>(
    `SELECT w.${SELECT_FIELDS.replace(/,/g, ', w.')}
       FROM work_hours w
       JOIN gsheet_documents d ON d.id = w.document_id
      WHERE w.user_id = $1
      ORDER BY d.month DESC NULLS LAST, w.id DESC`,
    [userId],
  )
  res.json(rows)
})

// POST /api/hour — создать запись, возвращает id
hourRouter.post('/api/hour', async (req, res) => {
  const { document_id, user_id, hours } = (req.body ?? {}) as {
    document_id?: number
    user_id?: number | null
    hours?: number
  }
  if (document_id === undefined) return res.status(400).json({ error: 'Поле document_id обязательно' })
  if (!Number.isInteger(document_id) || document_id <= 0) {
    return res.status(400).json({ error: 'document_id должен быть целым положительным числом' })
  }
  if (user_id !== undefined && user_id !== null && (!Number.isInteger(user_id) || user_id <= 0)) {
    return res.status(400).json({ error: 'user_id должен быть целым положительным числом или null' })
  }
  const h = parseHours(hours)
  if (Number.isNaN(h)) {
    return res.status(400).json({ error: 'hours должен быть целым числом от 0 до 32767' })
  }

  try {
    const { rows } = await pool.query<WorkHour>(
      `INSERT INTO work_hours (document_id, user_id, hours)
       VALUES ($1, $2, $3) RETURNING ${SELECT_FIELDS}`,
      [document_id, user_id ?? null, h],
    )
    // Возвращаем id новой записи
    res.status(201).json({ id: Number(rows[0].id) })
  } catch (err) {
    // 23503 — foreign_key_violation (документ или пользователь не существует)
    if ((err as { code?: string }).code === '23503') {
      return res.status(400).json({ error: 'Документ или пользователь с таким id не существует' })
    }
    throw err
  }
})

// POST /api/hour/:id — изменить существующую запись
hourRouter.post('/api/hour/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { document_id, user_id, hours } = (req.body ?? {}) as {
    document_id?: number
    user_id?: number | null
    hours?: number
  }
  if (document_id !== undefined && (!Number.isInteger(document_id) || document_id <= 0)) {
    return res.status(400).json({ error: 'document_id должен быть целым положительным числом' })
  }
  if (user_id !== undefined && user_id !== null && (!Number.isInteger(user_id) || user_id <= 0)) {
    return res.status(400).json({ error: 'user_id должен быть целым положительным числом или null' })
  }
  const h = parseHours(hours)
  if (Number.isNaN(h)) {
    return res.status(400).json({ error: 'hours должен быть целым числом от 0 до 32767' })
  }

  try {
    const { rows } = await pool.query<WorkHour>(
      `UPDATE work_hours SET
         document_id = COALESCE($1, document_id),
         user_id = COALESCE($2, user_id),
         hours = COALESCE($3, hours),
         updated = now()
       WHERE id = $4
       RETURNING ${SELECT_FIELDS}`,
      [document_id ?? null, user_id ?? null, h ?? null, id],
    )
    if (rows.length === 0) return res.status(404).json({ error: `Запись ${id} не найдена` })
    res.json(rows[0])
  } catch (err) {
    if ((err as { code?: string }).code === '23503') {
      return res.status(400).json({ error: 'Документ или пользователь с таким id не существует' })
    }
    throw err
  }
})

// DELETE /api/hour/:id — удалить запись
hourRouter.delete('/api/hour/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rowCount } = await pool.query('DELETE FROM work_hours WHERE id = $1', [id])
  if ((rowCount ?? 0) === 0) return res.status(404).json({ error: `Запись ${id} не найдена` })
  res.status(204).end()
})