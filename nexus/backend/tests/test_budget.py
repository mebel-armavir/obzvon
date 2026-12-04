from decimal import Decimal

import pytest

from app.ai import gateway
from app.ai.pricing import cost_usd
from app.ai.providers import ProviderNotConfigured
from app.models import ApiUsage, Mission
from app.services import budget
from app.services import settings as st
from tests.conftest import text


def test_pricing():
    # 1M входных + 1M выходных токенов Sonnet 5.5 = $2 + $10
    assert cost_usd("anthropic", "claude-sonnet-5-5", 1_000_000, 1_000_000) == Decimal("12")
    assert cost_usd("anthropic", "claude-haiku-5-5", 1_000_000, 0, web_searches=3) == Decimal("0.13")
    assert cost_usd("ollama", "qwen", 10**9, 10**9) == 0
    # неизвестная модель считается по самой дорогой ставке
    assert cost_usd("anthropic", "unknown", 1_000_000, 0) == Decimal("10")


def test_no_provider_configured_is_honest_error(db):
    with pytest.raises(ProviderNotConfigured):
        gateway.call(db, agent_key="core", tier="standard", system="s", messages=[{"role": "user", "content": "hi"}])


def test_usage_recorded_and_daily_limit(db, provider):
    st.set_(db, "daily_budget_usd", 0.01)
    provider([text("ok", inp=1000, out=1000)])
    gateway.call(db, agent_key="core", tier="standard", system="s", messages=[{"role": "user", "content": "x"}])
    u = db.query(ApiUsage).one()
    assert float(u.cost_usd) == pytest.approx(0.012)  # 1000*2/1M + 1000*10/1M
    with pytest.raises(budget.BudgetBlocked, match="Дневной лимит"):
        gateway.call(db, agent_key="core", tier="standard", system="s", messages=[{"role": "user", "content": "x"}])
    # превышение лимита ставит фоновую работу на паузу
    assert st.get(db, "budget_paused") is True


def test_agent_limit(db, provider):
    from app.models import Agent
    a = db.query(Agent).filter_by(key="finance").one()
    a.settings.daily_limit_usd = Decimal("0.001")
    db.commit()
    provider([text("ok")])
    gateway.call(db, agent_key="finance", tier="economy", system="s", messages=[{"role": "user", "content": "x"}])
    with pytest.raises(budget.BudgetBlocked, match="агента"):
        gateway.call(db, agent_key="finance", tier="economy", system="s", messages=[{"role": "user", "content": "x"}])


def test_mission_budget_and_emergency(db, provider):
    m = Mission(title="t", description="d", budget_usd=Decimal("0.005"))
    db.add(m)
    db.commit()
    provider([text("ok")])
    gateway.call(db, agent_key="core", tier="standard", system="s", messages=[{"role": "user", "content": "x"}], mission=m)
    assert float(m.cost_usd) > 0.005
    with pytest.raises(budget.BudgetBlocked, match="миссии"):
        gateway.call(db, agent_key="core", tier="standard", system="s", messages=[{"role": "user", "content": "x"}], mission=m)
    st.set_(db, "emergency_stop", True)
    with pytest.raises(budget.BudgetBlocked, match="экстренная"):
        gateway.call(db, agent_key="core", tier="standard", system="s", messages=[{"role": "user", "content": "x"}])


def test_model_tiers(db, provider):
    p = provider([text("a"), text("b")])
    gateway.call(db, agent_key="core", tier="economy", system="s", messages=[{"role": "user", "content": "x"}])
    gateway.call(db, agent_key="core", tier="power", system="s", messages=[{"role": "user", "content": "x"}])
    assert [c["model"] for c in p.calls] == ["claude-haiku-5-5", "claude-opus-5-5"]
    assert [c["effort"] for c in p.calls] == ["low", "high"]


def test_unpause_in_new_period(db):
    st.set_(db, "budget_paused", True)
    budget.maybe_unpause(db)  # расходов нет — пауза снимается
    assert st.get(db, "budget_paused") is False
