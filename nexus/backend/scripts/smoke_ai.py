"""Проверка реального подключения к Claude: один короткий запрос и один запрос с веб-поиском.
Запуск (после того как задан ANTHROPIC_API_KEY): python -m scripts.smoke_ai
Стоимость: примерно $0.01–0.05. Результаты и расход записываются в базу (раздел «Финансы → Расходы на ИИ»)."""
from app.ai import gateway
from app.bootstrap import bootstrap
from app.db import SessionLocal


def main() -> None:
    with SessionLocal() as db:
        bootstrap(db)
        r = gateway.call(db, agent_key="core", tier="economy", system="Отвечай одним словом.",
                         messages=[{"role": "user", "content": "Столица России?"}], purpose="smoke", max_tokens=200)
        print("1) Модель:", r.model, "| ответ:", r.text, "| токены:", r.input_tokens, r.output_tokens)
        r = gateway.call(db, agent_key="core", tier="standard", allow_web=True, purpose="smoke.web", max_tokens=2000,
                         system="Найди ответ в интернете и дай ссылку.",
                         messages=[{"role": "user", "content": "Какой сегодня официальный курс доллара ЦБ РФ?"}])
        print("2) Веб-поиск:", r.web_searches, "запрос(ов); источники:")
        for s in r.sources[:5]:
            print("   -", s["title"], s["url"], s.get("page_age") or "")
        print("   Ответ:", r.text[:500])


if __name__ == "__main__":
    main()
