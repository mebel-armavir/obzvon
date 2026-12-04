def test_dashboard_and_sections(auth):
    d = auth.get("/api/dashboard").json()
    assert d["ai"]["anthropic_configured"] is False and len(d["ai_cost_daily"]) == 15
    for path in ["/api/agents", "/api/missions", "/api/opportunities", "/api/research", "/api/competitors", "/api/crm/leads",
                 "/api/finance", "/api/finance/transactions", "/api/usage", "/api/memory", "/api/documents", "/api/notifications",
                 "/api/automation", "/api/settings", "/api/audit", "/api/approvals", "/api/sites", "/api/projects", "/api/conversations"]:
        assert auth.get(path).status_code == 200, path
    agents = auth.get("/api/agents").json()
    assert len(agents) == 16 and {a["key"] for a in agents} >= {"core", "hunter", "council_critic"}


def test_settings_validation(auth):
    assert auth.patch("/api/settings", json={"daily_budget_usd": 5}).json()["settings"]["daily_budget_usd"] == 5.0
    assert auth.patch("/api/settings", json={"emergency_stop": True}).status_code == 400  # только через отдельную кнопку
    assert auth.patch("/api/settings", json={"daily_report_time": "25:00"}).status_code == 400
    assert auth.patch("/api/settings", json={"timezone": "Mars/Base"}).status_code == 400
    assert auth.patch("/api/settings", json={"niches": ["кухни", " ", "окна"]}).json()["settings"]["niches"] == ["кухни", "окна"]
    assert auth.patch("/api/settings", json={"research_interval_hours": True}).status_code == 400


def test_agent_settings(auth):
    assert auth.patch("/api/agents/hunter", json={"model_tier": "economy", "daily_limit_usd": 0.5}).status_code == 200
    a = next(x for x in auth.get("/api/agents").json() if x["key"] == "hunter")
    assert a["model"] == "claude-haiku-5-5" and a["daily_limit_usd"] == 0.5
    assert auth.patch("/api/agents/hunter", json={"model_tier": "ultra"}).status_code == 422


def test_audit_log_records_actions(auth):
    auth.post("/api/emergency-stop", json={"active": True})
    actions = [a["action"] for a in auth.get("/api/audit").json()]
    assert "emergency_stop" in actions and "auth.login" in actions


def test_input_validation(auth):
    assert auth.post("/api/missions", json={"title": "x", "description": "y"}).status_code == 422
    assert auth.post("/api/missions", json={"title": "abc", "description": "def", "budget_usd": 1000}).status_code == 422
    assert auth.post("/api/crm/hunt", json={"niche": "кухни", "city": "Армавир", "count": 500}).status_code == 422


def test_dashboard_agent_states_are_honest(auth, db):
    from app.models import Task
    d = auth.get("/api/dashboard").json()
    # ИИ в тестах не подключён по ключу → агенты честно «не в сети»
    assert d["core_state"] in ("offline", "ready")
    assert d["agents"]["total"] >= 16 and "recent_activity" in d and "recent_leads" in d
    db.add(Task(agent_key="hunter", instruction="Найти компании", status="running"))
    db.commit()
    agents = {a["key"]: a for a in auth.get("/api/agents").json()}
    assert agents["hunter"]["busy"] and agents["hunter"]["last_task"]["status"] == "running"
    assert auth.get("/api/dashboard").json()["recent_activity"][0]["agent"] == "Искатель клиентов"


def test_finance_tx_date_filter_and_model_costs(auth):
    for d in ("2026-01-10", "2026-03-10"):
        auth.post("/api/finance/transactions", json={"kind": "income", "nature": "actual", "amount": 100, "category": "x", "occurred_on": d})
    assert len(auth.get("/api/finance/transactions?date_from=2026-02-01").json()) == 1
    assert "ai_cost_by_model" in auth.get("/api/finance").json()
