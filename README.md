# gsheet_worktime_report

Приложение для учёта рабочих часов: Node.js + Express сервер (TypeScript), PostgreSQL, Vue 3 + Vuetify клиент, интеграция с Google Sheets API.

## Структура проекта

```
server/                 — API-сервер (Node.js + Express + TypeScript)
  migrations/           — SQL-миграции Flyway (схема БД)
  services/             — сервисы (Google API)
  db.config.json         — конфиг подключения к PostgreSQL (в .gitignore)
  google.config.json    — ключ сервисного аккаунта Google (в .gitignore)
client/                 — веб-интерфейс (Vue 3 + Vuetify)
bruno/                  — коллекция REST-запросов для Bruno
```

## Быстрый старт

```bash
# 1. Сервер
cd server
cp db.config.example.json db.config.json     # затем отредактируйте
cp google.config.example.json google.config.json  # затем отредактируйте
npm install
npm run migrate        # применить миграции к БД
npm run build          # скомпилировать TypeScript
npm start              # запуск (nodemon, автоперезапуск при изменениях)

# 2. Клиент (в отдельном терминале)
cd client
npm install
npm run build          # сборка в client/dist — сервер раздаёт её на /
npm run dev            # или dev-режим Vite (http://localhost:5173)
```

После запуска сервер работает на `http://localhost:3000`:
- `http://localhost:3000/` — веб-интерфейс (из `client/dist`)
- `/api/...` — REST API

---

## Настройка доступа к базе данных (PostgreSQL)

Конфигурация хранится в `server/db.config.json` (не коммитится — в `.gitignore`).
Шаблон: `server/db.config.example.json`.

```json
{
  "host": "localhost",
  "port": 5432,
  "database": "worktime",
  "user": "ВАШ_ПОЛЬЗОВАТЕЛЬ",
  "password": "ВАШ_ПАРОЛЬ"
}
```

### Шаги

1. **Поднимите PostgreSQL**, если он ещё не запущен. Варианты:
   - **Docker** (быстро):
     ```bash
     docker run -d --name worktime-db \
       -e POSTGRES_DB=worktime \
       -e POSTGRES_USER=app \
       -e POSTGRES_PASSWORD=app \
       -p 5432:5432 postgres:16
     ```
   - Локальная установка или облачный инстанс — параметры подключения тогда свои.

2. **Создайте базу данных** (если не создали автоматически при запуске Docker):
   ```sql
   CREATE DATABASE worktime;
   ```

3. **Скопируйте шаблон и заполните** креды:
   ```bash
   cd server
   cp db.config.example.json db.config.json
   ```

4. **Примените миграции** — создадутся таблицы `gsheet_documents`, `users`, `work_hours` и служебная `flyway_schema_history`:
   ```bash
   npm run migrate
   ```

5. **Проверьте подключение** — запустите `npm start`: в логе должно быть
   `Миграции применены` и `Сервер работает на http://localhost:3000`.
   Ошибка `ECONNREFUSED` — PostgreSQL не запущен или неверный host/port;
   ошибка аутентификации — неверные user/password.

---

## Настройка доступа к Google Sheets API

Приложение обращается к Google-таблицам **от имени сервисного аккаунта** (service account) — без участия пользователя и OAuth-браузерного входа.

Конфигурация хранится в `server/google.config.json` (не коммитится — в `.gitignore`).
Шаблон: `server/google.config.example.json`.

### Шаг 1: создайте проект в Google Cloud

1. Откройте [Google Cloud Console](https://console.cloud.google.com/)
2. Создайте проект (или выберите существующий)

### Шаг 2: включите Google Sheets API и Drive API

1. **APIs & Services → Library**
2. Найдите и включите **Google Sheets API** (и при необходимости **Google Drive API**)

### Шаг 3: создайте сервисный аккаунт

1. **IAM & Admin → Service Accounts → Create Service Account**
2. Укажите имя (например, `gsheet-report`) → Create and Continue → роль не обязательна → Done

### Шаг 4: скачайте JSON-ключ

1. Кликните по созданному сервисному аккаунту → вкладка **Keys**
2. **Add Key → Create new key → JSON → Create**
3. Браузер скачает JSON-файл со всеми нужными полями (`private_key`, `client_email`, ...)
4. Скопируйте его содержимое в `server/google.config.json`:
   ```bash
   cp ~/Downloads/project-xxx-yyy.json server/google.config.json
   ```

> ⚠️ **Безопасность:** `google.config.json` содержит приватный ключ. Файл в `.gitignore`, никогда не коммитите его. Если ключ скомпрометирован — удалите его в той же вкладке Keys и создайте новый.

### Шаг 5: дайте сервисному аккаунту доступ к таблицам

Сервисный аккаунт — это отдельный «пользователь» со своим email (поле `client_email` в конфиге, выглядит как `xxx@project-id.iam.gserviceaccount.com`).

Для **каждой** Google-таблицы, с которой будет работать приложение:

1. Откройте таблицу → **Настроить доступ** (Share)
2. Вставьте email сервисного аккаунта
3. Роль — **Редактор** (или «Читатель», если нужен только просмотр)

### Шаг 6: проверьте конфигурацию

```bash
cd server
node --experimental-strip-types check-google.ts
```

Скрипт проверит ключ и авторизацию. Для полной проверки доступа к конкретной таблице:

```bash
SPREADSHEET_ID=<id таблицы> node --experimental-strip-types check-google.ts
```

`SPREADSHEET_ID` — длинная часть URL таблицы:
`https://docs.google.com/spreadsheets/d/`**`1AbC...xyz`**`/edit`

Вывод должен показать название таблицы, URL и список листов.
Ошибка `403` — таблица не расшарена сервисному аккаунту (шаг 5).

---

## Развёртывание через Docker Compose

Стек из двух контейнеров: `db` (PostgreSQL) и `app` (Node.js, раздаёт API и собранный клиент, при старте применяет миграции Flyway).

```bash
# 1. Заполните переменные окружения
cp .env.example .env        # укажите POSTGRES_PASSWORD (обязательно) и при необходимости POSTGRES_DB/USER, APP_PORT

# 2. Положите ключ сервисного аккаунта Google (монтируется в контейнер read-only)
cp server/google.config.example.json server/google.config.json
# ...и заполните его

# 3. Сборка и запуск
docker compose up --build -d

# Или сборка образа через Bake (без запуска)
docker buildx bake -f docker-bake.hcl

# Проверка
curl http://localhost:3000/api/hello
docker compose logs -f app
```

Особенности:
- подключение к БД задаётся переменными `DB_HOST/DB_PORT/DB_DATABASE/DB_USER/DB_PASSWORD` (в `compose.yaml` они уже прокинуты в `app`); локально без них по-прежнему читается `server/db.config.json`;
- `server/db.config.json` и `server/google.config.json` в образ не попадают (исключены `.dockerignore`);
- порт PostgreSQL наружу не публикуется — доступ только по внутренней сети Compose;
- Flyway CLI скачивается при первом старте в volume `flyway-cli`, поэтому контейнеру нужен доступ в интернет;
- данные БД хранятся в volume `pgdata`.

## Справка

### Скрипты сервера (`server/`)

| Команда | Действие |
|---|---|
| `npm run migrate` | применить миграции к БД (сборка + `dist/migrate.js`) |
| `npm run build` | скомпилировать TypeScript → `dist/` |
| `npm start` | запуск `dist/index.js` под nodemon (следит за `dist/`) |
| `npm run dev` | `tsc --watch` — пересборка при изменениях (запускать вместе с `npm start`) |

> Удобный dev-режим: в одном терминале `npm run dev`, во втором `npm start` — правки TS пересобираются и сервер перезапускается автоматически.

### REST API

| Метод и путь | Описание |
|---|---|
| `GET /api/gsheets` | список документов |
| `GET /api/gsheet/:id` | документ по id |
| `POST /api/gsheet` | создать документ (возвращает `{id}`) |
| `POST /api/gsheet/:id` | обновить документ |
| `DELETE /api/gsheet/:id` | удалить документ |
| `GET /api/users` | список пользователей |
| `GET /api/user/:id` | пользователь по id |
| `POST /api/user` | создать пользователя (возвращает `{id}`) |
| `POST /api/user/:id` | обновить пользователя |
| `DELETE /api/user/:id` | удалить пользователя |
| `GET /api/hours` | все записи рабочих часов |
| `GET /api/hour/:id` | запись по id |
| `POST /api/hour` | создать запись (возвращает `{id}`) |
| `POST /api/hour/:id` | обновить запись |
| `DELETE /api/hour/:id` | удалить запись |
| `GET /api/hours/document/:id` | часы документа (по убыванию месяца) |
| `GET /api/hours/user/:id` | часы пользователя (по убыванию месяца) |
| `POST /api/tool/show_users` | список сотрудников из Google-таблицы документа (`{id}`) |
| `POST /api/gsheet/update` | обновить должность сотрудника или создать его (`{name, position}`) |

Коллекция Bruno для ручной проверки — в папке `bruno/`.

### Конфигурационные файлы

| Файл | Что содержит | Коммитится? |
|---|---|---|
| `server/db.config.json` | креды PostgreSQL | нет (`.gitignore`), шаблон `db.config.example.json` |
| `server/google.config.json` | ключ сервисного аккаунта Google | нет (`.gitignore`), шаблон `google.config.example.json` |
