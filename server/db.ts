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

// Читаем конфигурацию подключения из db.config.json (файл в .gitignore)
export function loadDbConfig(): DbConfig {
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
