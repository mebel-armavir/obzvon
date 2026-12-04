from app.models import Approval
from app.services import approvals, crm
from app.services import settings as st


def _lead(db):
    lead, _ = crm.upsert_lead(db, name="Колесо", city="Армавир", source_url="https://maps/1",
                              contacts=[{"kind": "phone", "value": "+7 918 111-22-33"}])
    db.commit()
    return lead


def test_whatsapp_link_flow(auth, db):
    lead = _lead(db)
    r = auth.post(f"/api/crm/leads/{lead.id}/outreach", json={"text": "Здравствуйте, у нас есть демо", "reason": "нет сайта"})
    assert r.status_code == 200
    aid = r.json()["approval_id"]
    pend = auth.get("/api/approvals").json()
    assert pend[0]["recipient"].startswith("Колесо") and pend[0]["consequences"] and pend[0]["contact_source"]
    r = auth.post(f"/api/approvals/{aid}/approve")
    assert r.status_code == 200 and r.json()["status"] == "executed"
    assert r.json()["result"]["link"].startswith("https://wa.me/79181112233?text=")
    # повторное подтверждение ничего не выполняет
    assert auth.post(f"/api/approvals/{aid}/approve").status_code == 409
    lead_d = auth.get(f"/api/crm/leads/{lead.id}").json()
    assert lead_d["stage"] == "contacted"
    assert any(a["kind"] == "message_sent" for a in lead_d["activities"])


def test_same_message_not_duplicated(db):
    lead = _lead(db)
    _, a1 = approvals.draft_outreach(db, lead=lead, text="Текст", reason="r")
    _, a2 = approvals.draft_outreach(db, lead=lead, text="Текст", reason="r")
    assert a1.id == a2.id and db.query(Approval).count() == 1


def test_reject(auth, db):
    lead = _lead(db)
    aid = auth.post(f"/api/crm/leads/{lead.id}/outreach", json={"text": "Привет, предложение"}).json()["approval_id"]
    assert auth.post(f"/api/approvals/{aid}/reject", json={"note": "не сейчас"}).json()["status"] == "rejected"
    assert auth.post(f"/api/approvals/{aid}/approve").status_code == 409
    assert auth.get(f"/api/crm/leads/{lead.id}").json()["stage"] == "proposal_ready"


def test_emergency_stop_blocks_external_actions(auth, db):
    lead = _lead(db)
    aid = auth.post(f"/api/crm/leads/{lead.id}/outreach", json={"text": "Привет, предложение"}).json()["approval_id"]
    assert auth.post("/api/emergency-stop", json={"active": True}).status_code == 200
    r = auth.post(f"/api/approvals/{aid}/approve")
    assert r.status_code == 409 and "Экстренная" in r.json()["detail"]
    assert db.get(Approval, aid).status == "pending"
    auth.post("/api/emergency-stop", json={"active": False})
    assert auth.post(f"/api/approvals/{aid}/approve").json()["status"] == "executed"


def test_whatsapp_api_not_configured_fails_visibly(auth, db):
    lead = _lead(db)
    aid = auth.post(f"/api/crm/leads/{lead.id}/outreach", json={"text": "Привет, предложение", "channel": "send_whatsapp"}).json()["approval_id"]
    r = auth.post(f"/api/approvals/{aid}/approve").json()
    assert r["status"] == "failed" and "WHATSAPP_TOKEN" in r["result"]["error"]


def test_no_contact_no_outreach(auth, db):
    lead, _ = crm.upsert_lead(db, name="Без телефона", city="X")
    db.commit()
    assert auth.post(f"/api/crm/leads/{lead.id}/outreach", json={"text": "Привет, предложение"}).status_code == 400


def test_emergency_stop_pauses_missions(auth, db):
    mid = auth.post("/api/missions", json={"title": "abc", "description": "def"}).json()["id"]
    r = auth.post("/api/emergency-stop", json={"active": True}).json()
    assert r["missions_stopped"] == 1
    assert auth.get(f"/api/missions/{mid}").json()["status"] == "paused"
    assert st.get(db, "emergency_stop") is True


def test_publish_site_requires_approval(auth, db, tmp_path):
    from app.models import Document
    d = Document(kind="site", title="Сайт", content="<!doctype html><title>x</title>")
    db.add(d)
    db.commit()
    aid = auth.post(f"/api/sites/{d.id}/publish").json()["approval_id"]
    assert db.get(Approval, aid).status == "pending"
    r = auth.post(f"/api/approvals/{aid}/approve").json()
    assert r["status"] == "executed" and r["result"]["path"].endswith(f"site-{d.id}")


def test_landline_not_used_for_whatsapp(auth, db):
    lead, _ = crm.upsert_lead(db, name="Городской", city="Тула", contacts=[{"kind": "phone", "value": "+7 (4872) 52-53-33"}])
    db.commit()
    r = auth.post(f"/api/crm/leads/{lead.id}/outreach", json={"text": "Привет, предложение"})
    assert r.status_code == 400 and "мобильный" in r.json()["detail"]
