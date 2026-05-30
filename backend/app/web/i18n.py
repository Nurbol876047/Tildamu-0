TRANSLATIONS: dict[str, dict[str, str]] = {
    "ru": {
        "home": "Главная",
        "diagnosis": "Диагностика",
        "results": "Результаты",
        "recommendations": "Рекомендации",
        "therapist": "Для логопеда",
        "courses": "Курсы",
        "dataset": "Датасет",
        "dataset_history": "История датасета",
        "subtitle": "AI диагностика речевых нарушений",
        "footer": "© 2026 TilDamu.kz. Профессиональная помощь в развитии речи детей.",
    },
    "kk": {
        "home": "Басты бет",
        "diagnosis": "Диагностика",
        "results": "Нәтижелер",
        "recommendations": "Ұсыныстар",
        "therapist": "Логопедке",
        "courses": "Курстар",
        "dataset": "Датасет",
        "dataset_history": "Датасет тарихы",
        "subtitle": "Сөйлеу бұзылыстарын AI диагностикасы",
        "footer": "© 2026 TilDamu.kz. Балалардың сөйлеу дамуына кәсіби көмек.",
    },
    "en": {
        "home": "Home",
        "diagnosis": "Diagnosis",
        "results": "Results",
        "recommendations": "Exercises",
        "therapist": "Therapist Panel",
        "courses": "Courses",
        "dataset": "Dataset",
        "dataset_history": "Dataset History",
        "subtitle": "AI speech disorder diagnosis",
        "footer": "© 2026 TilDamu.kz. Professional speech development support for children.",
    },
}


def normalize_lang(value: str | None) -> str:
    return value if value in TRANSLATIONS else "ru"


def strings(lang: str) -> dict[str, str]:
    return TRANSLATIONS.get(lang, TRANSLATIONS["ru"])
