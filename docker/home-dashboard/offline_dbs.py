"""SQLite query helpers for the offline Bird ID, Movie, Jokes & Riddles, and Facts databases."""

import os
import sqlite3


def _connect(data_dir):
    db_path = os.path.join(data_dir, "offline_dbs.db")
    if not os.path.isfile(db_path):
        return None
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    return conn


def query_birds(data_dir, q="", region="", size="", habitat="", color="", limit=60):
    conn = _connect(data_dir)
    if not conn:
        return {"items": [], "total": 0}
    try:
        clauses, params = [], []
        if q:
            like = f"%{q}%"
            clauses.append("(common_name LIKE ? OR scientific_name LIKE ? OR marathi_name LIKE ? OR hindi_name LIKE ? OR field_marks LIKE ? OR call_desc LIKE ? OR family LIKE ?)")
            params.extend([like, like, like, like, like, like, like])
        if region and region != "All":
            clauses.append("region LIKE ?")
            params.append(f"%{region}%")
        if size and size != "All":
            clauses.append("size = ?")
            params.append(size)
        if habitat and habitat != "All":
            clauses.append("habitat = ?")
            params.append(habitat)
        if color and color != "All":
            clauses.append("colors LIKE ?")
            params.append(f"%{color}%")

        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        total = conn.execute(f"SELECT COUNT(*) FROM birds {where}", params).fetchone()[0]
        rows = conn.execute(
            f"SELECT * FROM birds {where} ORDER BY CASE WHEN region LIKE 'India%' THEN 0 ELSE 1 END, common_name ASC LIMIT ?",
            params + [limit],
        ).fetchall()
        return {"items": [dict(r) for r in rows], "total": total}
    finally:
        conn.close()


def query_movies(data_dir, q="", genre="", decade="", sort="rating", limit=48, offset=0):
    conn = _connect(data_dir)
    if not conn:
        return {"items": [], "total": 0}
    try:
        clauses, params = [], []
        if q:
            like = f"%{q}%"
            clauses.append("(title LIKE ? OR director LIKE ? OR cast_list LIKE ? OR overview LIKE ?)")
            params.extend([like, like, like, like])
        if genre and genre != "All":
            clauses.append("genre LIKE ?")
            params.append(f"%{genre}%")
        if decade and decade != "All":
            if decade == "classic":
                clauses.append("year BETWEEN 1950 AND 1979")
            else:
                try:
                    start_yr = int(decade)
                    clauses.append("year BETWEEN ? AND ?")
                    params.extend([start_yr, start_yr + 9])
                except ValueError:
                    pass

        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        order = "CASE WHEN rating IS NULL THEN 1 ELSE 0 END, rating DESC, year DESC"
        if sort == "year":
            order = "CASE WHEN year IS NULL THEN 1 ELSE 0 END, year DESC, rating DESC"
        elif sort == "title":
            order = "title ASC"

        total = conn.execute(f"SELECT COUNT(*) FROM movies {where}", params).fetchone()[0]
        rows = conn.execute(
            f"SELECT * FROM movies {where} ORDER BY {order} LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()
        return {"items": [dict(r) for r in rows], "total": total}
    finally:
        conn.close()


def query_jokes(data_dir, q="", kind="", category="", random_one=False, limit=30):
    conn = _connect(data_dir)
    if not conn:
        return {"items": [], "total": 0}
    try:
        clauses, params = [], []
        if q:
            like = f"%{q}%"
            clauses.append("(title LIKE ? OR prompt LIKE ? OR answer LIKE ?)")
            params.extend([like, like, like])
        if kind and kind != "all":
            clauses.append("kind = ?")
            params.append(kind)
        if category and category != "All":
            clauses.append("category = ?")
            params.append(category)

        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        total = conn.execute(f"SELECT COUNT(*) FROM jokes_riddles {where}", params).fetchone()[0]
        order = "RANDOM()" if random_one else "id ASC"
        lim = 1 if random_one else limit
        rows = conn.execute(
            f"SELECT * FROM jokes_riddles {where} ORDER BY {order} LIMIT ?",
            params + [lim],
        ).fetchall()
        return {"items": [dict(r) for r in rows], "total": total}
    finally:
        conn.close()


def query_facts(data_dir, q="", category="", random_one=False, limit=1000):
    conn = _connect(data_dir)
    if not conn:
        return {"items": [], "total": 0}
    try:
        clauses, params = [], []
        if q:
            clauses.append("fact LIKE ?")
            params.append(f"%{q}%")
        if category and category != "All":
            clauses.append("category = ?")
            params.append(category)

        where = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        total = conn.execute(f"SELECT COUNT(*) FROM facts {where}", params).fetchone()[0]
        order = "RANDOM()" if random_one else "id ASC"
        lim = 1 if random_one else limit
        rows = conn.execute(
            f"SELECT * FROM facts {where} ORDER BY {order} LIMIT ?",
            params + [lim],
        ).fetchall()
        return {"items": [dict(r) for r in rows], "total": total}
    finally:
        conn.close()
