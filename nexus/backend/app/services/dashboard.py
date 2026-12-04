"""Сводка для главной панели и для NEXUS CORE."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..models import Approval, Finding, Job, Lead, Mission, Notification, Opportunity
from . import budget, finance


def overview(db: Session) -> dict:
    now = datetime.now(timezone.utc)
    week = now - timedelta(days=7)
    missions_by_status = dict(db.query(Mission.status, func.count()).group_by(Mission.status).all())
    leads_by_stage = dict(db.query(Lead.stage, func.count()).group_by(Lead.stage).all())
    reminders = (db.query(Lead).filter(Lead.next_action_at.isnot(None), Lead.next_action_at <= now + timedelta(days=1))
                 .order_by(Lead.next_action_at).limit(10).all())
    fin = finance.summary(db)
    return {
        "missions": missions_by_status,
        "active_missions": [{"id": m.id, "title": m.title, "status": m.status, "progress": m.progress}
                            for m in db.query(Mission).filter(Mission.status.in_(["pending", "running"])).order_by(Mission.id.desc()).limit(8)],
        "leads_total": sum(leads_by_stage.values()),
        "leads_by_stage": leads_by_stage,
        "leads_new_week": db.query(Lead).filter(Lead.created_at >= week).count(),
        "opportunities_total": db.query(Opportunity).filter(Opportunity.status != "rejected").count(),
        "top_opportunities": [{"id": o.id, "title": o.title, "score": float(o.score)}
                              for o in db.query(Opportunity).filter(Opportunity.status != "rejected").order_by(Opportunity.score.desc()).limit(5)],
        "findings_week": db.query(Finding).filter(Finding.created_at >= week).count(),
        "approvals_pending": db.query(Approval).filter_by(status="pending").count(),
        "notifications_unread": db.query(Notification).filter_by(read=False).count(),
        "failed_jobs_week": db.query(Job).filter(Job.status == "failed", Job.updated_at >= week).count(),
        "reminders": [{"lead_id": l.id, "name": l.company.name, "next_action": l.next_action,
                       "at": l.next_action_at.isoformat()} for l in reminders],
        "budget": budget.status(db),
        "recent_leads": [{"id": l.id, "name": l.company.name, "city": l.company.city, "category": l.company.category,
                          "stage": l.stage, "created_at": l.created_at.isoformat()}
                         for l in db.query(Lead).order_by(Lead.created_at.desc(), Lead.id.desc()).limit(6)],
        "recent_notifications": [{"id": n.id, "title": n.title, "level": n.level, "link": n.link, "read": n.read,
                                  "created_at": n.created_at.isoformat()}
                                 for n in db.query(Notification).order_by(Notification.id.desc()).limit(6)],
        "finance": {"actual": fin["actual"], "ai_cost_usd_total": fin["ai_cost_usd_total"]},
    }
