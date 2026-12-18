import express, { type Request, type Response } from 'express'
import cors from 'cors'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { migrate } from './db.js'
import { gsheetRouter } from './gsheets.js'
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

// CRUD для GSheet-документов
app.use(gsheetRouter)

// CRUD для пользователей
app.use(userRouter)

// CRUD для рабочих часов
app.use(hourRouter)

// Инструменты работы с Google Sheets
app.use(toolRouter)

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
