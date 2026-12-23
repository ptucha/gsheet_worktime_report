# gsheet_worktime_report

Приложение для учёта рабочих часов: Node.js + Express сервер (TypeScript), PostgreSQL, Vue 3 + Vuetify клиент, интеграция с Google Sheets API.

## Структура проекта

```
server/                 — API-сервер (Node.js + Express + TypeScript)
  migrations/           — SQL-миграции Flyway (схема БД)
  services/             — сервисы (Google API)
  db.config.json        — конфиг подключения к PostgreSQL (в .gitignore)
  gcp-oauth.keys.json   — OAuth-клиент Google (в .gitignore)
  .gdrive-server-credentials.json — refresh token пользователя Google (в .gitignore)
client/                 — веб-интерфейс (Vue 3 + Vuetify)
bruno/                  — коллекция REST-запросов для Bruno
```

## Быстрый старт

```bash
# 1. Сервер
cd server
cp db.config.example.json db.config.json     # затем отредактируйте
# положите в server/ OAuth-ключи Google (gcp-oauth.keys.json)
# авторизация Google выполняется один раз через кнопку на главной странице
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

Приложение обращается к Google-таблицам **от имени пользователя** (OAuth 2.0): сервер хранит `client_id`/`client_secret` и refresh token пользователя, по которому автоматически получает access token. Файлы создаются в Drive пользователя (у сервисных аккаунтов нет собственной квоты Drive).

### Шаг 1: создайте проект в Google Cloud

1. Откройте [Google Cloud Console](https://console.cloud.google.com/)
2. Создайте проект (или выберите существующий)

### Шаг 2: включите API и настройте OAuth consent screen

1. **APIs & Services → Library** — включите **Google Sheets API** и **Google Drive API**
2. **APIs & Services → OAuth consent screen** — настройте экран согласия (тип «Внешний»); в разделе **Data access** добавьте scopes:
   - `https://www.googleapis.com/auth/spreadsheets`
   - `https://www.googleapis.com/auth/spreadsheets.readonly`
   - `https://www.googleapis.com/auth/drive`

### Шаг 3: создайте OAuth-клиент

1. **APIs & Services → Credentials → Create Credentials → OAuth client ID**
2. Тип приложения — **Desktop app** (или Web, указав redirect URI)
3. Скачайте JSON-файл с ключами OAuth-клиента и положите его в `server/gcp-oauth.keys.json`

### Шаг 4: авторизуйтесь в Google

Запустите сервер, откройте главную страницу приложения и нажмите **«Авторизоваться в Google»** — либо перейдите по адресу `http://localhost:3000/api/auth/google`.

После согласия Google выдаст refresh token, который сервер сохранит в `server/.gdrive-server-credentials.json`.

> ⚠️ **Безопасность:** `gcp-oauth.keys.json` и `.gdrive-server-credentials.json` содержат секреты. Оба файла в `.gitignore`, никогда не коммитите их.

### Шаг 5: проверьте конфигурацию

```bash
cd server
node --experimental-strip-types check-google.ts
```

Скрипт проверит ключи и авторизацию. Для полной проверки доступа к конкретной таблице:

```bash
SPREADSHEET_ID=<id таблицы> node --experimental-strip-types check-google.ts
```

`SPREADSHEET_ID` — длинная часть URL таблицы:
`https://docs.google.com/spreadsheets/d/`**`1AbC...xyz`**`/edit`

Вывод должен показать название таблицы, URL и список листов.
Ошибка `insufficient authentication scopes` — refresh token выдан без нужного scope: добавьте его в Data access и переавторизуйтесь.

### Особенности авторизации

- Если OAuth consent screen в статусе **Testing**, refresh token живёт **7 дней** — для постоянной работы переведите приложение в **Production**.
- В dev-режиме клиент работает на `localhost:5173`; чтобы после авторизации вернуться на него, задайте `CLIENT_URL=http://localhost:5173` при запуске сервера.
- `GOOGLE_REDIRECT_URI` переопределяет redirect URI (по умолчанию для Desktop-клиента — `http://localhost:3000/api/auth/google/callback`).

---

## Развёртывание через Docker Compose

Стек из двух контейнеров: `db` (PostgreSQL) и `app` (Node.js, раздаёт API и собранный клиент, при старте применяет миграции Flyway).

```bash
# 1. Заполните переменные окружения
cp .env.example .env        # укажите POSTGRES_PASSWORD (обязательно) и при необходимости POSTGRES_DB/USER, APP_PORT

# 2. Положите OAuth-ключи Google (монтируются в контейнер read-only)
#    и файл с refresh token (создаётся после авторизации)
cp ~/Downloads/client_secret_*.json server/gcp-oauth.keys.json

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
- `server/db.config.json`, `server/gcp-oauth.keys.json` и `server/.gdrive-server-credentials.json` в образ не попадают (исключены `.dockerignore`) и монтируются в контейнер из `compose.yaml`;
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
| `POST /api/gsheet/:id/copy` | создать копию Google-таблицы документа (`{name?}`), очистить её и добавить запись в БД |
| `DELETE /api/gsheet/:id` | удалить документ |
| `GET /api/auth/google` | начало OAuth-авторизации Google |
| `GET /api/auth/google/callback` | callback OAuth-авторизации Google |
| `GET /api/auth/status` | статус авторизации Google (`{authorized}`) |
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
| `server/gcp-oauth.keys.json` | OAuth-клиент Google (`client_id`, `client_secret`) | нет (`.gitignore`) |
| `server/.gdrive-server-credentials.json` | refresh token пользователя Google | нет (`.gitignore`), создаётся при авторизации |
