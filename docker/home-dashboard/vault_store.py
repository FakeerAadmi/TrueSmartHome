"""Encrypted multi-profile password vault backed by SQLite (zero external deps)."""

import base64
import hashlib
import hmac
import os
import secrets
import sqlite3
import threading
import time

_SESSION_LOCK = threading.Lock()
_SESSIONS = {}  # token -> {"profile_id": int, "key": bytes, "exp": float}
SESSION_TTL = 1800


def _db(data_dir):
    os.makedirs(data_dir, exist_ok=True)
    conn = sqlite3.connect(os.path.join(data_dir, "vault.db"))
    conn.row_factory = sqlite3.Row
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS profiles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            salt BLOB NOT NULL,
            verifier BLOB NOT NULL,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS vault_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            profile_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            username TEXT NOT NULL DEFAULT '',
            url TEXT NOT NULL DEFAULT '',
            category TEXT NOT NULL DEFAULT 'Other',
            secret_ct TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            FOREIGN KEY(profile_id) REFERENCES profiles(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_vault_profile ON vault_items(profile_id);
    """)
    return conn


def _derive_key(pin: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", pin.encode("utf-8"), salt, 150_000, dklen=32)


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hmac.new(enc_key, nonce + counter.to_bytes(4, "big"), hashlib.sha256).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def _encrypt(key: bytes, plaintext: str) -> str:
    enc_key = hashlib.sha256(key + b"enc").digest()
    mac_key = hashlib.sha256(key + b"mac").digest()
    nonce = os.urandom(16)
    pt = plaintext.encode("utf-8")
    ks = _keystream(enc_key, nonce, len(pt))
    ct = bytes(a ^ b for a, b in zip(pt, ks))
    tag = hmac.new(mac_key, nonce + ct, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(nonce + tag + ct).decode("ascii")


def _decrypt(key: bytes, token_str: str) -> str:
    raw = base64.urlsafe_b64decode(token_str.encode("ascii"))
    nonce, tag, ct = raw[:16], raw[16:48], raw[48:]
    enc_key = hashlib.sha256(key + b"enc").digest()
    mac_key = hashlib.sha256(key + b"mac").digest()
    expected = hmac.new(mac_key, nonce + ct, hashlib.sha256).digest()
    if not hmac.compare_digest(tag, expected):
        raise ValueError("Decryption authentication failed")
    ks = _keystream(enc_key, nonce, len(ct))
    pt = bytes(a ^ b for a, b in zip(ct, ks))
    return pt.decode("utf-8")


def list_profiles(data_dir):
    conn = _db(data_dir)
    try:
        rows = conn.execute("SELECT id, name FROM profiles ORDER BY id ASC").fetchall()
        return [{"id": r["id"], "name": r["name"]} for r in rows]
    finally:
        conn.close()


def create_profile(data_dir, name: str, pin: str):
    name = (name or "").strip()
    if not name or len(pin or "") < 4:
        raise ValueError("Name and a PIN/passphrase (4+ chars) are required")
    salt = os.urandom(16)
    key = _derive_key(pin, salt)
    verifier = hashlib.sha256(key + b"verify").digest()
    conn = _db(data_dir)
    try:
        cur = conn.execute(
            "INSERT INTO profiles (name, salt, verifier, created_at) VALUES (?, ?, ?, ?)",
            (name, salt, verifier, int(time.time())),
        )
        conn.commit()
        pid = cur.lastrowid
    except sqlite3.IntegrityError:
        raise ValueError("Profile name already exists")
    finally:
        conn.close()

    token = secrets.token_urlsafe(24)
    with _SESSION_LOCK:
        _SESSIONS[token] = {"profile_id": pid, "key": key, "exp": time.time() + SESSION_TTL}
    return {"id": pid, "name": name, "token": token}


def unlock_profile(data_dir, profile_id: int, pin: str):
    conn = _db(data_dir)
    try:
        row = conn.execute("SELECT id, name, salt, verifier FROM profiles WHERE id = ?", (profile_id,)).fetchone()
        if not row:
            raise ValueError("Profile not found")
        key = _derive_key(pin or "", bytes(row["salt"]))
        verifier = hashlib.sha256(key + b"verify").digest()
        if not hmac.compare_digest(verifier, bytes(row["verifier"])):
            raise ValueError("Incorrect PIN or passphrase")
    finally:
        conn.close()

    token = secrets.token_urlsafe(24)
    with _SESSION_LOCK:
        _SESSIONS[token] = {"profile_id": profile_id, "key": key, "exp": time.time() + SESSION_TTL}
    return {"id": profile_id, "name": row["name"], "token": token}


def _get_session(token: str):
    if not token:
        return None
    now = time.time()
    with _SESSION_LOCK:
        sess = _SESSIONS.get(token)
        if not sess or sess["exp"] < now:
            _SESSIONS.pop(token, None)
            return None
        sess["exp"] = now + SESSION_TTL
        return sess


def lock_session(token: str):
    with _SESSION_LOCK:
        _SESSIONS.pop(token, None)


def list_items(data_dir, token: str):
    import json
    sess = _get_session(token)
    if not sess:
        raise PermissionError("Vault locked")
    conn = _db(data_dir)
    try:
        rows = conn.execute(
            "SELECT id, title, username, url, category, secret_ct, updated_at FROM vault_items WHERE profile_id = ? ORDER BY LOWER(title) ASC",
            (sess["profile_id"],),
        ).fetchall()
        items = []
        for r in rows:
            sec = json.loads(_decrypt(sess["key"], r["secret_ct"]))
            items.append({
                "id": r["id"],
                "title": r["title"],
                "username": r["username"],
                "url": r["url"],
                "category": r["category"],
                "password": sec.get("password", ""),
                "notes": sec.get("notes", ""),
                "updated_at": r["updated_at"],
            })
        return items
    finally:
        conn.close()


def upsert_item(data_dir, token: str, payload: dict):
    import json
    sess = _get_session(token)
    if not sess:
        raise PermissionError("Vault locked")
    title = (payload.get("title") or "").strip()
    if not title:
        raise ValueError("Title is required")
    username = (payload.get("username") or "").strip()
    url = (payload.get("url") or "").strip()
    category = (payload.get("category") or "Other").strip() or "Other"
    secret_ct = _encrypt(sess["key"], json.dumps({
        "password": payload.get("password") or "",
        "notes": payload.get("notes") or "",
    }))
    now = int(time.time())
    item_id = payload.get("id")
    conn = _db(data_dir)
    try:
        if item_id:
            conn.execute(
                "UPDATE vault_items SET title=?, username=?, url=?, category=?, secret_ct=?, updated_at=? WHERE id=? AND profile_id=?",
                (title, username, url, category, secret_ct, now, int(item_id), sess["profile_id"]),
            )
        else:
            cur = conn.execute(
                "INSERT INTO vault_items (profile_id, title, username, url, category, secret_ct, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (sess["profile_id"], title, username, url, category, secret_ct, now),
            )
            item_id = cur.lastrowid
        conn.commit()
        return {"id": item_id}
    finally:
        conn.close()


def delete_item(data_dir, token: str, item_id: int):
    sess = _get_session(token)
    if not sess:
        raise PermissionError("Vault locked")
    conn = _db(data_dir)
    try:
        conn.execute("DELETE FROM vault_items WHERE id = ? AND profile_id = ?", (int(item_id), sess["profile_id"]))
        conn.commit()
        return {"ok": True}
    finally:
        conn.close()
