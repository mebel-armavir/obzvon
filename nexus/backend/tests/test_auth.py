from tests.conftest import PASSWORD


def test_requires_login(client):
    assert client.get("/api/dashboard").status_code == 401
    assert client.get("/api/health").json() == {"ok": True}


def test_login_logout_and_csrf(client):
    r = client.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD})
    assert r.status_code == 200
    token = r.json()["csrf_token"]
    assert "httponly" in r.headers["set-cookie"].lower() and "samesite=strict" in r.headers["set-cookie"].lower()
    assert client.get("/api/dashboard").status_code == 200
    # Без CSRF-токена изменяющие запросы запрещены
    assert client.post("/api/conversations").status_code == 403
    assert client.post("/api/conversations", headers={"x-csrf-token": "wrong"}).status_code == 403
    assert client.post("/api/conversations", headers={"x-csrf-token": token}).status_code == 200
    assert client.post("/api/auth/logout", headers={"x-csrf-token": token}).status_code == 200
    assert client.get("/api/dashboard").status_code == 401


def test_wrong_password_and_lockout(client):
    for _ in range(5):
        assert client.post("/api/auth/login", json={"email": "owner@example.com", "password": "nope"}).status_code == 401
    r = client.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD})
    assert r.status_code == 423


def test_login_rate_limit(client):
    codes = [client.post("/api/auth/login", json={"email": f"x{i}@e.com", "password": "x"}).status_code for i in range(12)]
    assert 429 in codes


def test_change_password(auth):
    assert auth.post("/api/auth/password", json={"current_password": PASSWORD, "new_password": "short"}).status_code == 422
    assert auth.post("/api/auth/password", json={"current_password": "bad", "new_password": "new-pass-4567"}).status_code == 400
    assert auth.post("/api/auth/password", json={"current_password": PASSWORD, "new_password": "new-pass-4567"}).status_code == 200


def test_security_headers(client):
    r = client.get("/api/health")
    assert r.headers["x-content-type-options"] == "nosniff"


def test_pbkdf2_fallback_matches_openssl_and_verifies(monkeypatch):
    import hashlib

    from app import security
    assert security._pbkdf2_sha256(b"pw", b"salt", 1000) == hashlib.pbkdf2_hmac("sha256", b"pw", b"salt", 1000, 32)
    real = hashlib.pbkdf2_hmac
    monkeypatch.delattr(hashlib, "scrypt")
    monkeypatch.delattr(hashlib, "pbkdf2_hmac")
    assert security._pbkdf2_sha256(b"pw", b"salt", 1000) == real("sha256", b"pw", b"salt", 1000, 32)  # чистый Python
    monkeypatch.setattr(security, "PBKDF2_ITERS", 2000)
    h = security.hash_password("Parol-12345")
    assert h.startswith("pbkdf2_sha256$2000$")
    assert security.verify_password("Parol-12345", h) and not security.verify_password("Parol-12346", h)
    monkeypatch.undo()
    assert security.verify_password("Parol-12345", h)  # хеш с iPad проверяется и на компьютере
