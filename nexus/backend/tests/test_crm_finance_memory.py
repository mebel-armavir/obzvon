import json

from app.models import Company, Lead
from app.services import crm, opportunities


def test_dedupe_by_phone_and_site(db):
    a, c1 = crm.upsert_lead(db, name="Колесо", city="Армавир", contacts=[{"kind": "phone", "value": "8 918 111 22 33"}])
    b, c2 = crm.upsert_lead(db, name="Шиномонтаж «Колесо»", city="Армавир", contacts=[{"kind": "whatsapp", "value": "+79181112233"}])
    assert c1 and not c2 and a.id == b.id
    s1, _ = crm.upsert_lead(db, name="Кухни", city="X", website="https://www.kuhni.ru/")
    s2, created = crm.upsert_lead(db, name="Кухни Юг", city="X", website="http://kuhni.ru/contacts")
    assert s1.id == s2.id and not created
    assert db.query(Company).count() == 2


def test_phone_normalization():
    assert crm.normalize_phone("8 (918) 123-45-67") == "+79181234567"
    assert crm.is_ru_mobile("+79181234567") and not crm.is_ru_mobile("+78612123456")
    assert crm.normalize_phone("123") is None


def test_import_obzvon(db, tmp_path):
    f = tmp_path / "leads.json"
    f.write_text(json.dumps([{"name": "Юмакс", "niche": "shinomontazh", "city": "Пенза", "address": "ул. 1", "phone": "+7 (8412) 72-88-44",
                              "source": "https://ya.ru/1", "url": "https://x/demos/yumaks/"}], ensure_ascii=False))
    assert crm.import_obzvon_leads(db, f) == {"created": 1, "updated": 0, "total": 1}
    assert crm.import_obzvon_leads(db, f)["updated"] == 1
    lead = db.query(Lead).one()
    assert lead.demo_url and lead.stage == "proposal_ready" and lead.company.category == "шиномонтаж"


def test_crm_api_filters_and_activity(auth):
    r = auth.post("/api/crm/leads", json={"name": "Салон", "city": "Краснодар", "contacts": [{"kind": "phone", "value": "+79001234567"}],
                                          "tags": ["vip"]})
    lid = r.json()["id"]
    auth.post("/api/crm/leads", json={"name": "Кухни", "city": "Армавир"})
    assert len(auth.get("/api/crm/leads", params={"city": "Краснодар"}).json()["items"]) == 1
    assert len(auth.get("/api/crm/leads", params={"tag": "vip"}).json()["items"]) == 1
    assert len(auth.get("/api/crm/leads", params={"q": "Кух"}).json()["items"]) == 1
    r = auth.patch(f"/api/crm/leads/{lid}", json={"stage": "negotiation", "next_action": "Позвонить", "next_action_at": "2026-12-05T10:00:00Z"})
    assert r.json()["stage_label"] == "Переговоры"
    assert auth.patch(f"/api/crm/leads/{lid}", json={"stage": "bogus"}).status_code == 400
    auth.post(f"/api/crm/leads/{lid}/activities", json={"kind": "note", "text": "Перезвонить вечером"})
    acts = auth.get(f"/api/crm/leads/{lid}").json()["activities"]
    assert [a["kind"] for a in acts][-1] == "note"
    assert auth.delete(f"/api/crm/leads/{lid}").status_code == 200


def test_opportunity_scoring_requires_evidence(db):
    data = {"title": "Сайты для СТО", "description": "d", "scores": {k: 5 for k in opportunities.WEIGHTS}, "demand_evidence": []}
    o, _ = opportunities.save(db, data)
    assert o.scores["demand"] == 1 and float(o.score) == 70.0
    data["demand_evidence"] = [{"text": "Запросы", "source_url": "https://wordstat.yandex.ru"}]
    o2, created = opportunities.save(db, data)
    assert not created and o2.id == o.id and float(o2.score) == 100.0


def test_opportunity_api(auth, db):
    o, _ = opportunities.save(db, {"title": "Идея", "description": "d", "scores": {}})
    db.commit()
    assert auth.patch(f"/api/opportunities/{o.id}", json={"status": "rejected"}).json()["status"] == "rejected"
    pid = auth.post(f"/api/opportunities/{o.id}/project").json()["project_id"]
    assert auth.get("/api/projects").json()[0]["id"] == pid
    assert auth.post(f"/api/opportunities/{o.id}/validate").json()["kind"] == "research"


def test_finance_separation_and_csv(auth):
    auth.post("/api/finance/transactions", json={"kind": "income", "amount": 9900, "occurred_on": "2026-12-01", "description": "Сайт"})
    auth.post("/api/finance/transactions", json={"kind": "income", "nature": "forecast", "amount": 100000, "occurred_on": "2026-12-31"})
    csv = "date;amount;description\n01.12.2026;-1500;Хостинг\n02.12.2026;4990;Сайт Старт\nплохая;строка;x\n".encode()
    r = auth.post("/api/finance/import", files={"file": ("bank.csv", csv, "text/csv")}).json()
    assert r["created"] == 2 and len(r["errors"]) == 1
    assert auth.post("/api/finance/import", files={"file": ("bank.csv", csv, "text/csv")}).json()["skipped_duplicates"] == 2
    s = auth.get("/api/finance").json()
    assert s["actual"] == {"income": 14890.0, "expense": 1500.0, "profit": 13390.0}  # прогноз не смешан с фактом
    assert s["forecast"]["income"] == 100000.0
    assert auth.post("/api/finance/transactions", json={"kind": "income", "amount": -5, "occurred_on": "2026-12-01"}).status_code == 422


def test_memory_dedupe_edit_delete(auth):
    r = auth.post("/api/memory", json={"kind": "preference", "title": "Тон", "content": "Пишу клиентам на «вы»."})
    mid = r.json()["id"]
    assert auth.post("/api/memory", json={"kind": "preference", "title": "x", "content": "пишу клиентам на «вы»"}).json()["duplicate"]
    assert auth.patch(f"/api/memory/{mid}", json={"content": "Пишу клиентам на «вы», коротко."}).status_code == 200
    assert auth.get("/api/memory", params={"q": "коротко"}).json()["items"][0]["id"] == mid
    assert auth.delete(f"/api/memory/{mid}").status_code == 200
    assert auth.get("/api/memory").json()["items"] == []
