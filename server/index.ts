import express, { type Request, type Response } from 'express'
import cors from 'cors'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { migrate } from './db.js'
import { gsheetRouter } from './gsheets.js'
import { authRouter } from './google-oauth.js'
import { userRouter } from './users.js'
import { hourRouter } from './hours.js'
import { toolRouter } from './tools.js'

// Создаем экземпляр приложения
const app = express()
const PORT = 3000

// Разрешаем CORS для всех доменов (для разработки)
app.use(cors())
// Позволяем Express обрабатывать JSON в теле запроса
app.use(express.json())

// Пример API-эндпоинта
app.get('/api/hello', (_req: Request, res: Response) => {
  res.json({ message: 'Привет с сервера Node.js!' })
})

// OAuth-авторизация Google (кнопка на главной странице клиента)
app.use(authRouter)

// Инструменты работы с Google Sheets.
// Подключается раньше gsheetRouter: иначе POST /api/gsheet/update
// перехватывается маршрутом POST /api/gsheet/:id
app.use(toolRouter)

// CRUD для GSheet-документов
app.use(gsheetRouter)

// CRUD для пользователей
app.use(userRouter)

// CRUD для рабочих часов
app.use(hourRouter)

// Статические ресурсы клиентской сборки (client/dist)
// __dirname в рантайме = server/dist, поэтому client/dist — на два уровня выше
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const clientDist = path.resolve(__dirname, '../../client/dist')
app.use(express.static(clientDist))

// SPA-fallback: не-API GET-запросы отдают index.html (для клиентского роутинга)
app.get(/^\/(?!api\/).*/, (_req: Request, res: Response) => {
  res.sendFile(path.join(clientDist, 'index.html'))
})

// Применяем миграции, затем запускаем сервер
migrate()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Сервер работает на http://localhost:${PORT}`)
    })
  })
  .catch((err) => {
    console.error('Не удалось применить миграции:', err)
    process.exit(1)
  })
