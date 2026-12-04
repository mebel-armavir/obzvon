from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import get_db
from ..deps import client_ip, current_session, current_user
from ..models import AuthSession, User
from ..security import SESSION_COOKIE, create_session, hash_password, limiter, validate_password_strength, verify_password
from ..services.audit import audit

router = APIRouter(prefix="/api/auth", tags=["auth"])
LOCK_AFTER, LOCK_MINUTES = 5, 15


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=200)


class PasswordIn(BaseModel):
    current_password: str = Field(max_length=200)
    new_password: str = Field(min_length=10, max_length=200)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = client_ip(request)
    if not limiter.allow(f"login:{ip}", 10, 300):
        raise HTTPException(429, "Слишком много попыток входа. Подождите 5 минут.")
    user = db.query(User).filter_by(email=body.email.strip().lower()).first()
    now = datetime.now(timezone.utc)
    if user and user.locked_until and (user.locked_until.replace(tzinfo=timezone.utc) if user.locked_until.tzinfo is None else user.locked_until) > now:
        raise HTTPException(423, "Учётная запись временно заблокирована после неудачных попыток.")
    if not user or not verify_password(body.password, user.password_hash):
        if user:
            user.failed_logins += 1
            if user.failed_logins >= LOCK_AFTER:
                user.locked_until, user.failed_logins = now + timedelta(minutes=LOCK_MINUTES), 0
        audit(db, "anonymous", "auth.login_failed", details={"email": body.email[:100]}, ip=ip)
        db.commit()
        raise HTTPException(401, "Неверный email или пароль")
    user.failed_logins, user.locked_until, user.last_login_at = 0, None, now
    token, s = create_session(db, user, ip, request.headers.get("user-agent"))
    audit(db, "owner", "auth.login", "user", user.id, ip=ip)
    db.commit()
    cfg = get_settings()
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="strict", secure=cfg.cookie_secure,
                        max_age=cfg.session_hours * 3600, path="/")
    return {"email": user.email, "csrf_token": s.csrf_token}


@router.post("/logout")
def logout(response: Response, s: AuthSession = Depends(current_session), db: Session = Depends(get_db)):
    s.revoked = True
    db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@router.get("/me")
def me(s: AuthSession = Depends(current_session), user: User = Depends(current_user)):
    return {"email": user.email, "role": user.role, "csrf_token": s.csrf_token}


@router.post("/password")
def change_password(body: PasswordIn, request: Request, s: AuthSession = Depends(current_session),
                    user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(400, "Текущий пароль неверен")
    if err := validate_password_strength(body.new_password):
        raise HTTPException(400, err)
    user.password_hash = hash_password(body.new_password)
    db.query(AuthSession).filter(AuthSession.user_id == user.id, AuthSession.id != s.id).update({"revoked": True})
    audit(db, "owner", "auth.password_changed", "user", user.id, ip=client_ip(request))
    db.commit()
    return {"ok": True}
