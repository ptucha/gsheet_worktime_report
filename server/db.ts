import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Pool } from 'pg'
import { Flyway } from 'node-flyway'

export interface DbConfig {
  host: string
  port: number
  database: string
  user: string
  password: string
}

// Конфигурация подключения: в контейнере задаётся переменными окружения
// (см. compose.yaml), локально читается из db.config.json (файл в .gitignore)
export function loadDbConfig(): DbConfig {
  const { DB_HOST, DB_PORT, DB_DATABASE, DB_USER, DB_PASSWORD } = process.env
  if (DB_HOST && DB_PORT && DB_DATABASE && DB_USER && DB_PASSWORD) {
    const port = Number(DB_PORT)
    if (!Number.isInteger(port) || port <= 0) {
      throw new Error(`DB_PORT должен быть целым положительным числом, получено: ${DB_PORT}`)
    }
    return { host: DB_HOST, port, database: DB_DATABASE, user: DB_USER, password: DB_PASSWORD }
  }
  return JSON.parse(readFileSync(resolve(process.cwd(), 'db.config.json'), 'utf-8'))
}

export const dbConfig = loadDbConfig()

// Пул соединений для запросов к БД из приложения
export const pool = new Pool(dbConfig)

// Применяет миграции через node-flyway
export async function migrate(): Promise<void> {
  const flyway = new Flyway({
    url: `jdbc:postgresql://${dbConfig.host}:${dbConfig.port}/${dbConfig.database}`,
    user: dbConfig.user,
    password: dbConfig.password,
    defaultSchema: 'public',
    migrationLocations: ['migrations'],
  })

  const response = await flyway.migrate()
  if (!response.success || !response.flywayResponse) {
    throw new Error(`Flyway migrate failed: ${JSON.stringify(response.error)}`)
  }
  console.log(`Миграции применены. Версия схемы: ${response.flywayResponse.targetSchemaVersion}`)
}
