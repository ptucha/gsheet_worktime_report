import { Router } from 'express'
import { pool } from './db.js'

// Роутер для работы с пользователями
export const userRouter = Router()

export const POSITIONS = [
  'Ведущий инженер-программист',
  'Инженер-программист I категории',
  'Инженер-программист',
] as const

interface User {
  id: number
  name: string
  position: (typeof POSITIONS)[number]
  enabled: boolean
  created: Date
}

function parseId(raw: string): number | null {
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) return null
  return id
}

function parsePosition(raw: unknown): string | null {
  return typeof raw === 'string' && (POSITIONS as readonly string[]).includes(raw) ? raw : null
}

// GET /api/users — список всех пользователей
userRouter.get('/api/users', async (_req, res) => {
  const { rows } = await pool.query<User>(
    'SELECT * FROM users ORDER BY id',
  )
  res.json(rows)
})

// GET /api/user/:id — один пользователь
userRouter.get('/api/user/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rows } = await pool.query<User>(
    'SELECT * FROM users WHERE id = $1',
    [id],
  )
  if (rows.length === 0) return res.status(404).json({ error: `Пользователь ${id} не найден` })
  res.json(rows[0])
})

// POST /api/user — создать нового пользователя, возвращает id
userRouter.post('/api/user', async (req, res) => {
  const { name, position, enabled } = (req.body ?? {}) as {
    name?: string
    position?: string
    enabled?: boolean
  }
  if (!name) return res.status(400).json({ error: 'Поле name обязательно' })
  const pos = parsePosition(position)
  if (pos === null) {
    return res.status(400).json({ error: `position должен быть одним из: ${POSITIONS.join(', ')}` })
  }

  const { rows } = await pool.query<User>(
    'INSERT INTO users (name, position, enabled) VALUES ($1, $2, $3) RETURNING *',
    [name, pos, enabled ?? true],
  )
  // Возвращаем id нового пользователя
  res.status(201).json({ id: Number(rows[0].id) })
})

// POST /api/user/:id — изменить существующего пользователя
userRouter.post('/api/user/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { name, position, enabled } = (req.body ?? {}) as {
    name?: string
    position?: string
    enabled?: boolean
  }
  if (position !== undefined && parsePosition(position) === null) {
    return res.status(400).json({ error: `position должен быть одним из: ${POSITIONS.join(', ')}` })
  }
  if (enabled !== undefined && typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'enabled должен быть boolean' })
  }

  const { rows } = await pool.query<User>(
    `UPDATE users SET
       name = COALESCE($1, name),
       position = COALESCE($2, position),
       enabled = COALESCE($3, enabled)
     WHERE id = $4
     RETURNING *`,
    [name ?? null, parsePosition(position), enabled ?? null, id],
  )
  if (rows.length === 0) return res.status(404).json({ error: `Пользователь ${id} не найден` })
  res.json(rows[0])
})

// DELETE /api/user/:id — удалить пользователя
userRouter.delete('/api/user/:id', async (req, res) => {
  const id = parseId(req.params.id)
  if (id === null) return res.status(400).json({ error: 'id должен быть целым положительным числом' })

  const { rowCount } = await pool.query('DELETE FROM users WHERE id = $1', [id])
  if ((rowCount ?? 0) === 0) return res.status(404).json({ error: `Пользователь ${id} не найден` })
  res.status(204).end()
})