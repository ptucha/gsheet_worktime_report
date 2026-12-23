/**
 * Проверка конфигурации Google API.
 *
 * Шаги:
 *  1. Читает OAuth-ключи и сохранённый refresh token
 *  2. Получает access token (проверка ключа и авторизации в Google)
 *  3. Если указан SPREADSHEET_ID (env или константа ниже) — читает метаданные таблицы
 *
 * Запуск: node --experimental-strip-types check-google.ts
 *   SPREADSHEET_ID=<id таблицы> node --experimental-strip-types check-google.ts
 */
import { getAuthClient, getSpreadsheetInfo } from './services/google.service.ts'

const SPREADSHEET_ID = process.env.SPREADSHEET_ID ?? ''

async function main() {
  console.log('1. Читаем OAuth-ключи и refresh token...')
  console.log('2. Авторизуемся в Google (получаем access token)...')
  const client = getAuthClient()
  const token = await client.getAccessToken()

  if (!token.token) {
    throw new Error('Не удалось получить access token')
  }
  console.log('   ✅ Access token получен (первые 20 символов):', token.token.slice(0, 20) + '...')

  if (!SPREADSHEET_ID) {
    console.log('\nКонфигурация работает. Чтобы проверить доступ к конкретной таблице,')
    console.log('запустите с id таблицы (из её URL):')
    console.log('  SPREADSHEET_ID=1AbC... node --experimental-strip-types check-google.ts')
    return
  }

  console.log('3. Читаем метаданные таблицы', SPREADSHEET_ID, '...')
  const info = await getSpreadsheetInfo(SPREADSHEET_ID)
  console.log('   ✅ Название:', info.properties?.title)
  console.log('   ✅ URL:', info.spreadsheetUrl)
  console.log('   Листы:', info.sheets?.map((s) => s.properties?.title).join(', '))
}

main()
  .then(() => {
    console.log('\n✅ Проверка пройдена')
    process.exit(0)
  })
  .catch((err) => {
    console.error('\n❌ Проверка не пройдена:')
    console.error('  ', err.message?.split('\n')[0] ?? err)
    if (err.errors) console.error('   Подробности:', JSON.stringify(err.errors, null, 2))
    process.exit(1)
  })