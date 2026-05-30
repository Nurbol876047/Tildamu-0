# AI Логопедическая платформа анализа речи детей

Готовая demo-система:

`Ребенок говорит слово -> аудио загружается -> FastAPI анализирует -> выводится результат -> логопед видит ошибки`

## Состав

- `backend/` — единое приложение FastAPI: API, HTML-страницы, React-компоненты, SQLAlchemy 2.0, PostgreSQL, Alembic, Pydantic v2, mock STT/AI.
- `backend/app/templates/` — страницы, перенесенные с PHP на FastAPI/Jinja.
- `backend/app/static/js/react-components.js` — небольшие React-компоненты для карточек на главной.
- `backend/docker-compose.yml` — приложение и одна внешняя база данных PostgreSQL.

Redis и PHP/MariaDB слой убраны из запуска. Кэш работает in-memory внутри FastAPI.

## Запуск

```bash
cd backend
cp .env.example .env
docker compose up --build
```

Frontend доступен на двух адресах одного FastAPI-приложения:

- `http://localhost:5173`
- `http://localhost:8000`

Swagger: `http://localhost:8000/docs`

## Страницы

- `http://localhost:5173/`
- `http://localhost:5173/diagnosis`
- `http://localhost:5173/dataset`
- `http://localhost:5173/dataset-history`
- `http://localhost:5173/results`
- `http://localhost:5173/therapist`

Legacy-ссылки вида `/diagnosis.php`, `/dataset.php`, `/results.php` также открываются через FastAPI.

## Seed-данные

4 жас: `мама`, `ата`, `апа`, `су`, `доп`

5 жас: `кітап`, `бала`, `мектеп`, `алма`, `қала`

6 жас: `дәрігер`, `қарындаш`, `ойыншық`, `көбелек`, `жаңбыр`

## Mock AI

Сейчас `speech_to_text_service.py` возвращает `мана`.

`analysis_service.py` сравнивает ожидаемое слово с распознанным, генерирует:

- `recognized_word`
- `accuracy`
- `mistake_type`
- `risk_level`
- `recommendation`

Логика риска:

- `>85` — `төмен`
- `60-85` — `орташа`
- `<60` — `жоғары`
