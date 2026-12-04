"""Сканер бизнес-возможностей: прозрачная оценка идей.

Итоговый балл (0–100) = взвешенная сумма подоценок 1..5. Веса видны в интерфейсе:
  спрос 30%, низкие стартовые затраты 20%, скорость первых клиентов 20%, слабая конкуренция 15%, низкий риск 15%.
"""
from __future__ import annotations

import re

from sqlalchemy.orm import Session

from ..models import Opportunity

WEIGHTS = {"demand": 0.30, "low_cost": 0.20, "speed_to_first_client": 0.20, "low_competition": 0.15, "low_risk": 0.15}
WEIGHT_LABELS = {"demand": "Подтверждённый спрос", "low_cost": "Низкие стартовые затраты",
                 "speed_to_first_client": "Скорость первых клиентов", "low_competition": "Слабая конкуренция",
                 "low_risk": "Низкий риск"}


def compute_score(scores: dict) -> float:
    total = 0.0
    for k, w in WEIGHTS.items():
        v = max(1, min(5, int(scores.get(k, 1) or 1)))
        total += (v - 1) / 4 * w
    # Без подтверждений спроса со ссылками идея не может получить высокий балл.
    return round(total * 100, 1)


def dedupe_key(title: str) -> str:
    return re.sub(r"[^a-zа-я0-9]+", " ", title.lower().replace("ё", "е")).strip()[:200]


def save(db: Session, data: dict, mission_id: int | None = None) -> tuple[Opportunity, bool]:
    key = dedupe_key(data["title"])
    existing = db.query(Opportunity).filter_by(dedupe_key=key).first()
    scores = {k: max(1, min(5, int((data.get("scores") or {}).get(k, 1) or 1))) for k in WEIGHTS}
    evidence = [e for e in data.get("demand_evidence", []) if e.get("source_url")]
    if not evidence:
        scores["demand"] = 1  # спрос без источников не засчитывается
    fields = dict(
        title=data["title"][:300], description=data.get("description", ""), audience=data.get("audience", ""),
        problem=data.get("problem", ""), demand_evidence=evidence, competitors=data.get("competitors", []),
        business_model=data.get("business_model", ""), startup_cost=data.get("startup_cost", ""),
        revenue_estimate=data.get("revenue_estimate", ""), revenue_assumptions=data.get("revenue_assumptions", ""),
        difficulty=data.get("difficulty", "medium"), risks=data.get("risks", []), sources=data.get("sources", []),
        scores=scores, score=compute_score(scores),
    )
    if existing:
        for k, v in fields.items():
            setattr(existing, k, v)
        db.flush()
        return existing, False
    o = Opportunity(dedupe_key=key, mission_id=mission_id, **fields)
    db.add(o)
    db.flush()
    return o, True


def opp_dict(o: Opportunity) -> dict:
    return {c: getattr(o, c) for c in ("id", "title", "description", "audience", "problem", "demand_evidence",
                                       "competitors", "business_model", "startup_cost", "revenue_estimate",
                                       "revenue_assumptions", "difficulty", "risks", "sources", "scores", "status",
                                       "mission_id")} | {
        "score": float(o.score), "researched_on": o.researched_on.isoformat(), "created_at": o.created_at.isoformat()}
