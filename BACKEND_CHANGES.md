# Backend changes

- PHP frontend moved to FastAPI/Jinja templates in `backend/app/templates`.
- Static assets moved to `backend/app/static`.
- Small React widgets added in `backend/app/static/js/react-components.js` and source examples in `frontend/react/components`.
- Docker Compose now starts one app service plus PostgreSQL only.
- Redis service removed; cache is in-memory through `app/core/cache.py`.
- Legacy `.php` routes are kept as FastAPI aliases for compatibility.
