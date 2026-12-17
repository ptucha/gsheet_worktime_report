import express, { type Request, type Response } from 'express'
import cors from 'cors'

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

// Запуск сервера
app.listen(PORT, () => {
  console.log(`Сервер работает на http://localhost:${PORT}`)
})
