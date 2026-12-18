# Развёртывание на сервере goodboy

Сервер: `goodboy` (ssh, пользователь `pavel`, входит в группу `docker`), Ubuntu 22.04, x86_64,
Docker 29.1.3 + Compose 2.40.3 — установка Docker не требуется.

⚠️ **Внимание:** порт **3000 на goodboy занят Grafana**, порт **5432 — существующим PostgreSQL**.
Приложение разворачиваем на **3001**, порт БД наружу не публикуем вообще.

Все команды ниже выполняются на сервере по ssh: `ssh goodboy`.

## 1. Каталог проекта

```bash
mkdir -p ~/work && cd ~/work
git clone https://github.com/ptucha/gsheet_worktime_report.git gsheet_worktime_report
cd gsheet_worktime_report
```

Репозиторий локально не коммитился — если он ещё не в git, скопируйте проект с рабочей машины:

```bash
# на рабочей машине
rsync -az --exclude node_modules --exclude dist --exclude .git \
  --exclude 'server/db.config.json' \
  ./ pavel@goodboy:work/gsheet_worktime_report/
# ключ Google копируется отдельно и требует chmod 644 (см. шаг 3)
rsync -az server/google.config.json pavel@goodboy:work/gsheet_worktime_report/server/
```

## 2. Переменные окружения

```bash
cp .env.example .env
```

Заполните `.env`:

```dotenv
POSTGRES_DB=worktime
POSTGRES_USER=worktime
POSTGRES_PASSWORD=<сгенерируйте: openssl rand -base64 24>
APP_PORT=3001          # 3000 на goodboy занята Grafana
```

## 3. Ключ сервисного аккаунта Google

```bash
cp server/google.config.example.json server/google.config.json
```

Скопируйте в него содержимое рабочего ключа (`client_email`, `private_key`) — файл в `.gitignore`,
в образ не попадает, монтируется в контейнер read-only.

⚠️ **Права:** внутри контейнера приложение работает под uid 1000 (`node`), поэтому файл должен быть
читаем для всех: `chmod 644 server/google.config.json` (и `600` из `docker cp`/`rsync` ломает доступ —
в логе будет `EACCES: permission denied, open '/app/server/google.config.json'`).

Не забудьте выдать сервисному аккаунту доступ (роль «Редактор») к нужным Google-таблицам.

## 4. Сборка и запуск

```bash
docker compose up --build -d
```

Что происходит:
- `db` — PostgreSQL 17 поднимается первым, ждём его `healthy`;
- `app` — собирается multi-stage образом (Vite-клиент + tsc-сервер + прод-зависимости),
  при старте скачивает Flyway CLI и применяет миграции;
- при первом старте контейнеру нужен доступ в интернет (скачивание Flyway CLI ~50 МБ).

## 5. Проверка

```bash
docker compose ps                     # оба сервиса healthy
docker compose logs app | tail -20    # «Миграции применены» и «Сервер работает на http://localhost:3000»

curl http://localhost:3001/api/hello  # {"message":"Привет с сервера Node.js!"}
curl http://localhost:3001/api/gsheets
```

Веб-интерфейс: `http://<IP_goodboy>:3001/`.

## 6. Обслуживание

```bash
docker compose logs -f app            # логи
docker compose restart app            # перезапуск приложения
docker compose down                   # остановить (данные в volume pgdata сохраняются)
docker compose up -d --build            # пересборка после изменений кода (см. раздел 7)

# Бэкап базы
docker compose exec db pg_dump -U worktime worktime | gzip > backup-$(date +%F).sql.gz
```

## 7. Обновление после внесения изменений

### Вариант A: через git (если проект клонирован)

```bash
ssh goodboy
cd ~/work/gsheet_worktime_report
git pull
docker compose up --build -d
```

### Вариант B: копирование с рабочей машины (rsync)

```bash
# на рабочей машине — из корня проекта
rsync -az --delete \
  --exclude node_modules --exclude dist --exclude .git \
  --exclude 'server/db.config.json' \
  --exclude 'server/google.config.json' \
  --exclude .env \
  ./ pavel@goodboy:work/gsheet_worktime_report/
```

Флаги важны:
- `--delete` удаляет на сервере файлы, которых уже нет в проекте (иначе остаются мёртвые view/роуты);
- исключения защищают `.env` и ключ Google — на сервере они живут только там и `rsync` их перезаписывать не должен.

Затем на сервере:

```bash
docker compose up --build -d
```

### Что произойдёт при обновлении

- `docker compose up --build` пересобирает образ только если изменился контекст сборки;
  неизменённые слои берутся из кэша, поэтому повторное обновление проходит быстро;
- контейнеры с изменившимся образом пересоздаются, остальные не трогаются;
- `db` не пересоздаётся: данные остаются в volume `pgdata`;
- при старте `app` применяет новые миграции Flyway из `server/migrations`
  (версия растёт: `Миграции применены. Версия схемы: N`);
- скачанный Flyway CLI лежит в volume `flyway-cli` и повторно не загружается.

### Проверка после обновления

```bash
docker compose ps                          # оба сервиса healthy
docker compose logs app | tail -20         # «Миграции применены» без ошибок
curl http://localhost:3001/api/hello
curl http://localhost:3001/api/gsheets
```

Если изменился клиент (`client/src`) — обновите страницу в браузере с `Ctrl+F5`:
имена бандлов в `client/dist` содержат хэш, но старый `index.html` может остаться в кэше браузера.

### Откат

```bash
# откатить код и пересобрать предыдущее состояние
git checkout <коммит>          # вариант A
# или заново отсортировать проект нужной версии через rsync   # вариант B
docker compose up --build -d
```

⚠️ **Откат миграций Flyway автоматически не откатывается.** Если обновление содержало новую миграцию,
откат кода без отката схемы может не совпасть с ожиданиями приложения. Перед рискованными изменениями
делайте бэкап:

```bash
docker compose exec db pg_dump -U worktime worktime | gzip > backup-before-update-$(date +%F).sql.gz
```

Восстановление:

```bash
gunzip -c backup-before-update-2026-12-18.sql.gz | docker compose exec -T db psql -U worktime -d worktime
```

### Если обновление прошло плохо

```bash
docker compose logs --tail=100 app         # смотреть ошибку
docker compose restart app                 # перезапуск без пересборки
docker compose down && docker compose up -d --build   # полный пересоздание
docker compose down -v                     # ❌ удалит volume pgdata — только со сбросом БД
```

## 8. Что учесть

- **Порт 3001 открыт всем интерфейсам** (`0.0.0.0`). Если нужен доступ только из локальной сети или
  только через reverse-proxy — поменяйте в `compose.yaml` на `"127.0.0.1:3001:3000"`.
- TLS нет: приложение работает по HTTP. Для прода лучше поставить reverse-proxy (nginx/traefik)
  с Let's Encrypt.
- Свободно на `/`: ~23 ГБ из 109 ГБ (79% занято). Следите за объёмом volume `pgdata` и образами:
  `docker system df`, чистка — `docker image prune`.
- На сервере уже есть контейнер `postgres` с портом 5432 — он не мешает: БД приложения живёт
  во внутренней сети Compose и наружу не публикуется.
