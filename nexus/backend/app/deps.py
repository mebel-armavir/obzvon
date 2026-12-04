from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .db import get_db
from .models import AuthSession, User
from .security import CSRF_HEADER, SESSION_COOKIE, resolve_session

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "?"


def current_session(request: Request, db: Session = Depends(get_db)) -> AuthSession:
    s = resolve_session(db, request.cookies.get(SESSION_COOKIE))
    if s is None:
        raise HTTPException(401, "Требуется вход")
    # CSRF: изменяющие запросы обязаны прислать токен из сессии в заголовке.
    if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != s.csrf_token:
        raise HTTPException(403, "Неверный CSRF-токен")
    return s


def current_user(s: AuthSession = Depends(current_session), db: Session = Depends(get_db)) -> User:
    user = db.get(User, s.user_id)
    if user is None:
        raise HTTPException(401, "Требуется вход")
    return user


def owner(user: User = Depends(current_user)) -> User:
    if user.role != "owner":
        raise HTTPException(403, "Только владелец может выполнять это действие")
    return user
