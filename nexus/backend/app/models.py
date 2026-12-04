"""Схема базы данных NEXUS AI.

Все таблицы имеют временные метки, внешние ключи и индексы на часто фильтруемые поля.
Изменения схемы делаются только через миграции Alembic (папка alembic/).
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


Money = Numeric(14, 6)


# ───────────────────────────── Пользователи и доступ ─────────────────────────────

class User(TimestampMixin, Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), default="owner")  # owner / viewer
    failed_logins: Mapped[int] = mapped_column(Integer, default=0)
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuthSession(TimestampMixin, Base):
    __tablename__ = "auth_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    csrf_token: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ip: Mapped[str | None] = mapped_column(String(64))
    user_agent: Mapped[str | None] = mapped_column(String(300))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


# ───────────────────────────── Агенты ─────────────────────────────

class Agent(TimestampMixin, Base):
    __tablename__ = "agents"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(50), unique=True)
    name: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(Text)
    settings: Mapped[AgentSetting | None] = relationship(back_populates="agent", uselist=False, cascade="all, delete-orphan")


class AgentSetting(TimestampMixin, Base):
    __tablename__ = "agent_settings"
    id: Mapped[int] = mapped_column(primary_key=True)
    agent_id: Mapped[int] = mapped_column(ForeignKey("agents.id", ondelete="CASCADE"), unique=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    model_tier: Mapped[str] = mapped_column(String(20), default="standard")  # economy / standard / power
    daily_limit_usd: Mapped[Decimal] = mapped_column(Money, default=Decimal("1.0"))
    max_iterations: Mapped[int] = mapped_column(Integer, default=8)
    agent: Mapped[Agent] = relationship(back_populates="settings")


# ───────────────────────────── Проекты, миссии, задачи ─────────────────────────────

class Project(TimestampMixin, Base):
    __tablename__ = "projects"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="active", index=True)  # active / done / archived
    opportunity_id: Mapped[int | None] = mapped_column(ForeignKey("opportunities.id", ondelete="SET NULL", use_alter=True, name="fk_project_opportunity"))


MISSION_STATUSES = ("pending", "running", "paused", "awaiting_approval", "completed", "failed", "cancelled")


class Mission(TimestampMixin, Base):
    __tablename__ = "missions"
    __table_args__ = (CheckConstraint(f"status in {MISSION_STATUSES}", name="ck_mission_status"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    kind: Mapped[str] = mapped_column(String(40), default="general")  # general / client_hunt / opportunity_scan / research / council / site
    status: Mapped[str] = mapped_column(String(30), default="pending", index=True)
    progress: Mapped[int] = mapped_column(Integer, default=0)
    agents: Mapped[list] = mapped_column(JSON, default=list)
    plan: Mapped[dict | None] = mapped_column(JSON)
    result_summary: Mapped[str | None] = mapped_column(Text)
    error: Mapped[str | None] = mapped_column(Text)
    budget_usd: Mapped[Decimal] = mapped_column(Money, default=Decimal("1.0"))
    cost_usd: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    origin: Mapped[str] = mapped_column(String(20), default="owner")  # owner / schedule / chat
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    steps: Mapped[list[MissionStep]] = relationship(back_populates="mission", cascade="all, delete-orphan", order_by="MissionStep.position")


class MissionStep(TimestampMixin, Base):
    __tablename__ = "mission_steps"
    id: Mapped[int] = mapped_column(primary_key=True)
    mission_id: Mapped[int] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer)
    agent_key: Mapped[str] = mapped_column(String(50))
    instruction: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending/running/done/failed/skipped
    output: Mapped[str | None] = mapped_column(Text)
    error: Mapped[str | None] = mapped_column(Text)
    cost_usd: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    mission: Mapped[Mission] = relationship(back_populates="steps")


class Task(TimestampMixin, Base):
    """Задача — единица работы агента (шаг миссии, вызов из чата, эксперт совета)."""
    __tablename__ = "tasks"
    id: Mapped[int] = mapped_column(primary_key=True)
    agent_key: Mapped[str] = mapped_column(String(50), index=True)
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    step_id: Mapped[int | None] = mapped_column(ForeignKey("mission_steps.id", ondelete="CASCADE"))
    instruction: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    error: Mapped[str | None] = mapped_column(Text)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class TaskResult(TimestampMixin, Base):
    __tablename__ = "task_results"
    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), index=True)
    content: Mapped[str] = mapped_column(Text)
    data: Mapped[dict | None] = mapped_column(JSON)
    tool_calls: Mapped[list] = mapped_column(JSON, default=list)


class Job(TimestampMixin, Base):
    """Очередь фоновых задач (вместо Redis/Celery — транзакционная очередь в PostgreSQL)."""
    __tablename__ = "jobs"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(40), index=True)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20), default="queued", index=True)  # queued/running/done/failed/cancelled
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, default=2)
    run_after: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    locked_by: Mapped[str | None] = mapped_column(String(80))
    error: Mapped[str | None] = mapped_column(Text)
    dedupe_key: Mapped[str | None] = mapped_column(String(120), unique=True)


# ───────────────────────────── Исследования и возможности ─────────────────────────────

class Opportunity(TimestampMixin, Base):
    __tablename__ = "opportunities"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    audience: Mapped[str] = mapped_column(Text, default="")
    problem: Mapped[str] = mapped_column(Text, default="")
    demand_evidence: Mapped[list] = mapped_column(JSON, default=list)  # [{text, source_url}]
    competitors: Mapped[list] = mapped_column(JSON, default=list)
    business_model: Mapped[str] = mapped_column(Text, default="")
    startup_cost: Mapped[str] = mapped_column(Text, default="")
    revenue_estimate: Mapped[str] = mapped_column(Text, default="")
    revenue_assumptions: Mapped[str] = mapped_column(Text, default="")
    difficulty: Mapped[str] = mapped_column(String(20), default="medium")
    risks: Mapped[list] = mapped_column(JSON, default=list)
    sources: Mapped[list] = mapped_column(JSON, default=list)  # [{title, url, published, checked_at}]
    scores: Mapped[dict] = mapped_column(JSON, default=dict)  # подоценки 1..5
    score: Mapped[float] = mapped_column(Numeric(5, 2), default=0)
    status: Mapped[str] = mapped_column(String(20), default="new", index=True)  # new/saved/rejected/validating/project
    researched_on: Mapped[date] = mapped_column(Date, default=lambda: utcnow().date())
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="SET NULL"))
    dedupe_key: Mapped[str] = mapped_column(String(200), index=True)


class ResearchSource(TimestampMixin, Base):
    __tablename__ = "research_sources"
    __table_args__ = (UniqueConstraint("mission_id", "url", name="uq_source_mission_url"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(500), default="")
    url: Mapped[str] = mapped_column(String(1000))
    published: Mapped[str | None] = mapped_column(String(80))  # page_age из поиска, если есть
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    reliability: Mapped[str | None] = mapped_column(String(20))  # high/medium/low
    query: Mapped[str | None] = mapped_column(Text)


class Finding(TimestampMixin, Base):
    """Фактический вывод исследования с источником и оценкой достоверности."""
    __tablename__ = "findings"
    id: Mapped[int] = mapped_column(primary_key=True)
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), index=True)
    topic: Mapped[str] = mapped_column(String(300), default="")
    claim: Mapped[str] = mapped_column(Text)
    source_title: Mapped[str] = mapped_column(String(500), default="")
    source_url: Mapped[str] = mapped_column(String(1000))
    published: Mapped[str | None] = mapped_column(String(80))
    checked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    confidence: Mapped[str] = mapped_column(String(20), default="medium")
    kind: Mapped[str] = mapped_column(String(30), default="market")  # market / trend / competitor
    verified_by_search: Mapped[bool] = mapped_column(Boolean, default=False)


class Competitor(TimestampMixin, Base):
    __tablename__ = "competitors"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(300))
    website: Mapped[str | None] = mapped_column(String(500))
    niche: Mapped[str] = mapped_column(String(200), default="")
    products: Mapped[str] = mapped_column(Text, default="")
    prices: Mapped[str] = mapped_column(Text, default="")
    strengths: Mapped[str] = mapped_column(Text, default="")
    weaknesses: Mapped[str] = mapped_column(Text, default="")
    opportunity: Mapped[str] = mapped_column(Text, default="")
    sources: Mapped[list] = mapped_column(JSON, default=list)
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="SET NULL"))


# ───────────────────────────── CRM ─────────────────────────────

LEAD_STAGES = (
    "found", "researched", "verified", "proposal_ready", "awaiting_approval",
    "contacted", "replied", "negotiation", "won", "lost",
)


class Company(TimestampMixin, Base):
    __tablename__ = "companies"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(300), index=True)
    website: Mapped[str | None] = mapped_column(String(500))
    category: Mapped[str] = mapped_column(String(200), default="", index=True)
    city: Mapped[str] = mapped_column(String(120), default="", index=True)
    address: Mapped[str] = mapped_column(String(500), default="")
    source_url: Mapped[str] = mapped_column(String(1000), default="")
    dedupe_key: Mapped[str] = mapped_column(String(300), unique=True)
    contacts: Mapped[list[Contact]] = relationship(back_populates="company", cascade="all, delete-orphan")


class Contact(TimestampMixin, Base):
    __tablename__ = "contacts"
    __table_args__ = (UniqueConstraint("company_id", "kind", "value", name="uq_contact"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # phone/whatsapp/email/telegram/site/vk
    value: Mapped[str] = mapped_column(String(300))
    source_url: Mapped[str] = mapped_column(String(1000), default="")
    is_public: Mapped[bool] = mapped_column(Boolean, default=True)
    company: Mapped[Company] = relationship(back_populates="contacts")


class Lead(TimestampMixin, Base):
    """Потенциальный клиент / сделка в CRM."""
    __tablename__ = "leads"
    __table_args__ = (CheckConstraint(f"stage in {LEAD_STAGES}", name="ck_lead_stage"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    company_id: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="CASCADE"), unique=True)
    stage: Mapped[str] = mapped_column(String(30), default="found", index=True)
    score: Mapped[int] = mapped_column(Integer, default=0)  # 0..100
    score_reason: Mapped[str] = mapped_column(Text, default="")
    needs: Mapped[str] = mapped_column(Text, default="")
    offered_service: Mapped[str] = mapped_column(Text, default="")
    estimated_value: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    next_action: Mapped[str] = mapped_column(Text, default="")
    next_action_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    notes: Mapped[str] = mapped_column(Text, default="")
    demo_url: Mapped[str | None] = mapped_column(String(500))
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="SET NULL"))
    company: Mapped[Company] = relationship()
    activities: Mapped[list[CrmActivity]] = relationship(back_populates="lead", cascade="all, delete-orphan", order_by="CrmActivity.created_at")


class CrmActivity(TimestampMixin, Base):
    __tablename__ = "crm_activities"
    id: Mapped[int] = mapped_column(primary_key=True)
    lead_id: Mapped[int] = mapped_column(ForeignKey("leads.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30))  # note/stage/message_drafted/message_sent/reply/call/reminder
    text: Mapped[str] = mapped_column(Text)
    actor: Mapped[str] = mapped_column(String(50), default="owner")
    lead: Mapped[Lead] = relationship(back_populates="activities")


class Proposal(TimestampMixin, Base):
    """Коммерческое предложение / сообщение клиенту."""
    __tablename__ = "proposals"
    id: Mapped[int] = mapped_column(primary_key=True)
    lead_id: Mapped[int | None] = mapped_column(ForeignKey("leads.id", ondelete="CASCADE"), index=True)
    channel: Mapped[str] = mapped_column(String(30), default="whatsapp")
    title: Mapped[str] = mapped_column(String(300), default="")
    text: Mapped[str] = mapped_column(Text)
    reason: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="draft")  # draft/awaiting_approval/sent/rejected
    created_by: Mapped[str] = mapped_column(String(50), default="owner")


# ───────────────────────────── Подтверждения ─────────────────────────────

APPROVAL_STATUSES = ("pending", "approved", "rejected", "executed", "failed", "expired")


class Approval(TimestampMixin, Base):
    __tablename__ = "approvals"
    __table_args__ = (CheckConstraint(f"status in {APPROVAL_STATUSES}", name="ck_approval_status"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    action_type: Mapped[str] = mapped_column(String(40), index=True)  # send_whatsapp/send_email/publish_site/...
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    consequences: Mapped[str] = mapped_column(Text)
    recipient: Mapped[str] = mapped_column(String(300), default="")
    channel: Mapped[str] = mapped_column(String(30), default="")
    contact_source: Mapped[str] = mapped_column(String(1000), default="")
    reason: Mapped[str] = mapped_column(Text, default="")
    cost_estimate: Mapped[str] = mapped_column(String(100), default="")
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    requested_by: Mapped[str] = mapped_column(String(50), default="system")
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    executed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    result: Mapped[dict | None] = mapped_column(JSON)
    proposal_id: Mapped[int | None] = mapped_column(ForeignKey("proposals.id", ondelete="SET NULL"))
    lead_id: Mapped[int | None] = mapped_column(ForeignKey("leads.id", ondelete="SET NULL"))
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="SET NULL"))


# ───────────────────────────── Финансы ─────────────────────────────

class FinanceTransaction(TimestampMixin, Base):
    """Финансовая операция. nature разделяет реальные деньги, прогнозы и гипотезы — они никогда не суммируются вместе."""
    __tablename__ = "finance_transactions"
    __table_args__ = (
        CheckConstraint("kind in ('income','expense')", name="ck_fin_kind"),
        CheckConstraint("nature in ('actual','expected','forecast','hypothetical')", name="ck_fin_nature"),
        CheckConstraint("amount >= 0", name="ck_fin_amount"),
        Index("ix_fin_nature_date", "nature", "occurred_on"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(10))
    nature: Mapped[str] = mapped_column(String(15), default="actual")
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(3), default="RUB")
    category: Mapped[str] = mapped_column(String(100), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    occurred_on: Mapped[date] = mapped_column(Date)
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"), index=True)
    lead_id: Mapped[int | None] = mapped_column(ForeignKey("leads.id", ondelete="SET NULL"))
    source: Mapped[str] = mapped_column(String(20), default="manual")  # manual/csv/api_usage
    import_hash: Mapped[str | None] = mapped_column(String(64), unique=True)


class Expense(TimestampMixin, Base):
    """Регулярные расходы (подписки, хостинг) — из них формируются ожидаемые платежи."""
    __tablename__ = "expenses"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(3), default="RUB")
    period: Mapped[str] = mapped_column(String(20), default="monthly")  # monthly/yearly/once
    next_due: Mapped[date | None] = mapped_column(Date)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"))


class ApiUsage(Base):
    __tablename__ = "api_usage"
    __table_args__ = (Index("ix_usage_agent_time", "agent_key", "created_at"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    provider: Mapped[str] = mapped_column(String(30))
    model: Mapped[str] = mapped_column(String(80))
    agent_key: Mapped[str] = mapped_column(String(50), default="core")
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="SET NULL"), index=True)
    purpose: Mapped[str] = mapped_column(String(100), default="")
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_read_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_write_tokens: Mapped[int] = mapped_column(Integer, default=0)
    web_searches: Mapped[int] = mapped_column(Integer, default=0)
    cost_usd: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    success: Mapped[bool] = mapped_column(Boolean, default=True)
    error: Mapped[str | None] = mapped_column(Text)


# ───────────────────────────── Память, документы, уведомления ─────────────────────────────

class Memory(TimestampMixin, Base):
    __tablename__ = "memory"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(30), index=True)  # preference/goal/project/research/decision/client/lesson/agent_log
    title: Mapped[str] = mapped_column(String(300))
    content: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(1000), default="owner")
    tags: Mapped[list] = mapped_column(JSON, default=list)
    content_hash: Mapped[str] = mapped_column(String(64), unique=True)
    pinned: Mapped[bool] = mapped_column(Boolean, default=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[str] = mapped_column(String(50), default="owner")


class Document(TimestampMixin, Base):
    __tablename__ = "documents"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(30), index=True)  # daily_report/weekly_report/mission_report/council_report/site/proposal
    title: Mapped[str] = mapped_column(String(300))
    content: Mapped[str] = mapped_column(Text)
    data: Mapped[dict | None] = mapped_column(JSON)
    mission_id: Mapped[int | None] = mapped_column(ForeignKey("missions.id", ondelete="SET NULL"))
    project_id: Mapped[int | None] = mapped_column(ForeignKey("projects.id", ondelete="SET NULL"))
    period: Mapped[str | None] = mapped_column(String(30), index=True)


class Notification(TimestampMixin, Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    level: Mapped[str] = mapped_column(String(10), default="info")  # info/warning/error
    title: Mapped[str] = mapped_column(String(300))
    body: Mapped[str] = mapped_column(Text, default="")
    link: Mapped[str | None] = mapped_column(String(300))
    read: Mapped[bool] = mapped_column(Boolean, default=False, index=True)


class Automation(TimestampMixin, Base):
    __tablename__ = "automations"
    id: Mapped[int] = mapped_column(primary_key=True)
    key: Mapped[str] = mapped_column(String(50), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    schedule: Mapped[str] = mapped_column(String(100), default="")
    config: Mapped[dict] = mapped_column(JSON, default=dict)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_status: Mapped[str | None] = mapped_column(String(20))
    last_error: Mapped[str | None] = mapped_column(Text)
    run_count: Mapped[int] = mapped_column(Integer, default=0)
    error_count: Mapped[int] = mapped_column(Integer, default=0)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    actor: Mapped[str] = mapped_column(String(60))  # owner / agent:<key> / system / worker
    action: Mapped[str] = mapped_column(String(80), index=True)
    entity: Mapped[str | None] = mapped_column(String(60))
    entity_id: Mapped[int | None] = mapped_column(Integer)
    details: Mapped[dict | None] = mapped_column(JSON)
    ip: Mapped[str | None] = mapped_column(String(64))


class SystemSetting(TimestampMixin, Base):
    __tablename__ = "system_settings"
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[dict | list | str | int | float | bool | None] = mapped_column(JSON)


class Conversation(TimestampMixin, Base):
    __tablename__ = "conversations"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(300), default="Новый разговор")
    messages: Mapped[list[ChatMessage]] = relationship(back_populates="conversation", cascade="all, delete-orphan", order_by="ChatMessage.id")


class ChatMessage(TimestampMixin, Base):
    __tablename__ = "chat_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"), index=True)
    role: Mapped[str] = mapped_column(String(15))  # user / assistant
    content: Mapped[str] = mapped_column(Text)
    meta: Mapped[dict | None] = mapped_column(JSON)  # источники, вызовы инструментов, стоимость
    conversation: Mapped[Conversation] = relationship(back_populates="messages")
