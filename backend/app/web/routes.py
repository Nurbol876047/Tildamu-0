from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import RedirectResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.routes.reports import get_child_general_report
from app.core.config import settings
from app.core.database import get_db
from app.models.analysis import AnalysisResult
from app.models.audio import AudioRecord
from app.models.child import Child
from app.models.word import Word
from app.web.i18n import normalize_lang, strings

router = APIRouter(tags=["frontend"])
templates = Jinja2Templates(directory=str(settings.templates_dir))


@dataclass(frozen=True)
class NavItem:
    page: str
    href: str
    label_key: str
    icon: str


NAV_ITEMS = [
    NavItem("home", "/", "home", "home"),
    NavItem("diagnosis", "/diagnosis", "diagnosis", "activity"),
    NavItem("results", "/results", "results", "file-text"),
    NavItem("recommendations", "/recommendations", "recommendations", "book-open"),
    NavItem("therapist", "/therapist", "therapist", "stethoscope"),
    NavItem("courses", "/courses", "courses", "book"),
    NavItem("dataset", "/dataset", "dataset", "download"),
    NavItem("dataset_history", "/dataset-history", "dataset_history", "history"),
]

DATASET_WORDS = [
    {"phoneme": "", "ru": "мама", "kk": "ана", "en": "mother", "image": "/static/assets/img/preview_img_6215_661.jpg"},
    {"phoneme": "Р", "ru": "ракета", "kk": "ракета", "en": "rocket", "image": "/static/assets/img/rocket.png"},
    {"phoneme": "Р", "ru": "лев", "kk": "арыстан", "en": "lion", "image": "/static/assets/img/lion.png"},
    {"phoneme": "Л", "ru": "козлёнок", "kk": "лақ", "en": "kid", "image": "/static/assets/img/kid.png"},
    {"phoneme": "Л", "ru": "цветок", "kk": "гүл", "en": "flower", "image": "/static/assets/img/flower.png"},
    {"phoneme": "С", "ru": "часы", "kk": "сағат", "en": "clock", "image": "/static/assets/img/clock.png"},
    {"phoneme": "С", "ru": "кошка", "kk": "мысық", "en": "cat", "image": "/static/assets/img/cat.png"},
    {"phoneme": "Ш", "ru": "санки", "kk": "шана", "en": "sled", "image": "/static/assets/img/sled.png"},
    {"phoneme": "Ш", "ru": "ягнёнок", "kk": "қошақан", "en": "lamb", "image": "/static/assets/img/lamb.png"},
    {"phoneme": "Ж", "ru": "флаг", "kk": "жалау", "en": "flag", "image": "/static/assets/img/flag.png"},
    {"phoneme": "Ж", "ru": "виноград", "kk": "жүзім", "en": "grapes", "image": "/static/assets/img/grapes.png"},
    {"phoneme": "Қ", "ru": "заяц", "kk": "қоян", "en": "rabbit", "image": "/static/assets/img/rabbit.png"},
    {"phoneme": "Қ", "ru": "лебедь", "kk": "аққу", "en": "swan", "image": "/static/assets/img/swan.png"},
    {"phoneme": "Ғ", "ru": "космос", "kk": "ғарыш", "en": "space", "image": "/static/assets/img/space.png"},
    {"phoneme": "З", "ru": "закон", "kk": "заң", "en": "law", "image": "/static/assets/img/law.png"},
]

DIAGNOSIS_WORDS = [
    {"ru": "мама", "kk": "ана", "en": "mother"},
    {"ru": "солнце", "kk": "күн", "en": "sun"},
    {"ru": "рыба", "kk": "балық", "en": "fish"},
    {"ru": "цветок", "kk": "гүл", "en": "flower"},
    {"ru": "шарик", "kk": "шар", "en": "ball"},
    {"ru": "лампа", "kk": "шам", "en": "lamp"},
    {"ru": "жук", "kk": "қоңыз", "en": "beetle"},
    {"ru": "чашка", "kk": "кесе", "en": "cup"},
]


def page_context(request: Request, page: str, title: str, **extra: Any) -> dict[str, Any]:
    lang = normalize_lang(request.query_params.get("lang"))
    t = strings(lang)
    context: dict[str, Any] = {
        "request": request,
        "lang": lang,
        "t": t,
        "page": page,
        "page_title": title,
        "nav_items": NAV_ITEMS,
        "app_name": "TilDamu.kz",
    }
    context.update(extra)
    return context


def dashboard_stats(db: Session) -> dict[str, int]:
    total_children = int(db.scalar(select(func.count(Child.id))) or 0)
    total_audio = int(db.scalar(select(func.count(AudioRecord.id))) or 0)
    total_analysis = int(db.scalar(select(func.count(AnalysisResult.id))) or 0)
    avg_accuracy_raw = db.scalar(select(func.avg(AnalysisResult.accuracy)))
    return {
        "total_children": total_children,
        "total_audio": total_audio,
        "total_analysis": total_analysis,
        "avg_accuracy": round(float(avg_accuracy_raw or 0)),
    }


def latest_report(db: Session) -> Any | None:
    child = db.scalar(
        select(Child)
        .join(AudioRecord, AudioRecord.child_id == Child.id)
        .join(AnalysisResult, AnalysisResult.audio_id == AudioRecord.id)
        .order_by(AnalysisResult.created_at.desc())
        .limit(1)
    )
    if not child:
        return None
    return get_child_general_report(child.id, db)


@router.get("/")
@router.get("/index.php")
def home(request: Request, db: Session = Depends(get_db)):
    stats = dashboard_stats(db)
    return templates.TemplateResponse(
        request,
        "home.html",
        page_context(request, "home", strings(normalize_lang(request.query_params.get("lang")))["home"], stats=stats),
    )


@router.get("/diagnosis")
@router.get("/diagnosis.php")
def diagnosis(request: Request):
    return templates.TemplateResponse(
        request,
        "diagnosis.html",
        page_context(request, "diagnosis", "Диагностика", words=DIAGNOSIS_WORDS),
    )


@router.get("/dataset")
@router.get("/dataset.php")
def dataset(request: Request):
    return templates.TemplateResponse(
        request,
        "dataset.html",
        page_context(request, "dataset", "Датасет", words=DATASET_WORDS),
    )


@router.get("/dataset-history")
@router.get("/dataset-history.php")
def dataset_history(request: Request):
    return templates.TemplateResponse(
        request,
        "dataset_history.html",
        page_context(request, "dataset_history", "История датасета"),
    )


@router.get("/results")
@router.get("/results.php")
def results(request: Request, child_id: int | None = None, db: Session = Depends(get_db)):
    report = get_child_general_report(child_id, db) if child_id else latest_report(db)
    children = list(db.scalars(select(Child).order_by(Child.created_at.desc()).limit(20)))
    return templates.TemplateResponse(
        request,
        "results.html",
        page_context(request, "results", "Результаты", report=report, children=children),
    )


@router.get("/recommendations")
@router.get("/recommendations.php")
def recommendations(request: Request, db: Session = Depends(get_db)):
    report = latest_report(db)
    return templates.TemplateResponse(
        request,
        "recommendations.html",
        page_context(request, "recommendations", "Рекомендации", report=report),
    )


@router.get("/therapist")
@router.get("/therapist.php")
def therapist(request: Request, db: Session = Depends(get_db)):
    children = list(
        db.scalars(
            select(Child)
            .options(joinedload(Child.audio_records).joinedload(AudioRecord.analysis_result))
            .order_by(Child.created_at.desc())
            .limit(24)
        )
        .unique()
    )
    return templates.TemplateResponse(
        request,
        "therapist.html",
        page_context(request, "therapist", "Панель логопеда", stats=dashboard_stats(db), children=children),
    )


@router.get("/courses")
@router.get("/courses.php")
def courses(request: Request, created: bool = False):
    return templates.TemplateResponse(
        request,
        "courses.html",
        page_context(request, "courses", "Курсы", created=created, courses=demo_courses()),
    )


@router.get("/course-create")
@router.get("/course-create.php")
def course_create(request: Request):
    return templates.TemplateResponse(request, "course_create.html", page_context(request, "courses", "Создать курс"))


@router.post("/course-store")
@router.post("/course-store.php")
def course_store(
    title: str = Form(...),
    description: str = Form(""),
    content: str = Form(""),
):
    _ = {"title": title, "description": description, "content": content}
    return RedirectResponse("/courses?created=1", status_code=303)


@router.get("/admin-users")
@router.get("/admin-users.php")
def admin_users(request: Request):
    return templates.TemplateResponse(request, "admin_users.html", page_context(request, "admin_users", "Пользователи"))


@router.get("/login")
@router.get("/login.php")
def login(request: Request):
    return templates.TemplateResponse(request, "login.html", page_context(request, "login", "Вход"))


@router.get("/register")
@router.get("/register.php")
def register(request: Request):
    return templates.TemplateResponse(request, "login.html", page_context(request, "login", "Регистрация", register=True))


@router.get("/logout")
@router.get("/logout.php")
def logout():
    return RedirectResponse("/", status_code=303)


@router.get("/favicon.ico", include_in_schema=False)
def favicon():
    return RedirectResponse("/static/assets/img/tdm.png", status_code=307)


def demo_courses() -> list[dict[str, Any]]:
    return [
        {
            "title": "Артикуляционная разминка",
            "description": "Короткие упражнения перед записью и домашней практикой.",
            "difficulty": "Легко",
            "lessons_count": 5,
            "target_sounds": "Р, Л",
        },
        {
            "title": "Чёткие свистящие",
            "description": "Слова и игровые повторы для звуков С, З, Ш.",
            "difficulty": "Средне",
            "lessons_count": 7,
            "target_sounds": "С, З, Ш",
        },
    ]


def asset_exists(path: str) -> bool:
    return (Path(settings.static_dir) / path).exists()
