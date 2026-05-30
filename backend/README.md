# Backend: AI Логопедическая платформа

FastAPI теперь обслуживает и API, и страницы приложения:

`Бала -> Сөз -> Аудио -> Speech-to-Text -> AI анализ -> Нәтиже -> Логопед`

## Запуск через Docker

```bash
cd backend
cp .env.example .env
docker compose up --build
```

Приложение доступно:

- frontend: `http://localhost:5173`
- API и Swagger: `http://localhost:8000/docs`

В compose осталась одна внешняя база данных: PostgreSQL. Redis удален, кэш работает in-memory внутри процесса FastAPI.

## Локальный запуск без Docker

Нужен PostgreSQL и Python 3.11+.

```bash
cd backend
cp .env.example .env
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload
```

## Основные endpoint'ы

```text
POST /api/children
GET  /api/children
GET  /api/children/{id}

GET  /api/words
GET  /api/words?age_group=4

POST /api/audio/upload
GET  /api/audio/history
GET  /api/audio/child/{child_id}
GET  /api/audio/{audio_id}/file
DELETE /api/audio/{audio_id}
GET  /api/analysis/child/{child_id}
GET  /api/reports/child/{child_id}
GET  /api/reports/child/{child_id}/html
GET  /api/dashboard
GET  /api/cache/status
DELETE /api/cache
```

## FastAPI frontend

HTML-страницы лежат в `app/templates/`, JS в `app/static/js/`.

Поддержаны маршруты:

- `/`
- `/diagnosis`
- `/dataset`
- `/dataset-history`
- `/results`
- `/recommendations`
- `/therapist`
- `/courses`

Старые `.php` URL оставлены как совместимые alias, но PHP-сервер больше не нужен.

## Быстрый тест

Создать ребенка:

```bash
curl -X POST http://localhost:8000/api/children \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Айша Нурланқызы","age":4,"parent_name":"Нурлан","disorder_type":"дислалия"}'
```

Получить seed-слова:

```bash
curl http://localhost:8000/api/words?age_group=4
```

Загрузить аудио:

```bash
curl -X POST http://localhost:8000/api/audio/upload \
  -F child_id=1 \
  -F word_id=1 \
  -F attempt_number=x1 \
  -F file=@sample.wav
```

Mock STT временно возвращает `мана`, а mock AI формирует accuracy, тип ошибки, риск и рекомендацию.
