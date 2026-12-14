"""Offline Markdown collections loader, renderer, and search for home.pi.local."""

import html
import os
import re

COLLECTIONS_DIR = os.environ.get("COLLECTIONS_DIR", "/mnt/storage/offline-internet/collections")

FMHY_LABELS = {
    "privacy": "Adblocking & Privacy",
    "ai": "AI & Tools",
    "android-iosguide": "Android & iOS",
    "audiopiracyguide": "Audio",
    "readingpiracyguide": "Books & Reading",
    "developer-tools": "Dev & Tools",
    "downloading": "Downloading",
    "edupiracyguide": "Educational",
    "gamingpiracyguide": "Gaming",
    "img-tools": "Image Tools",
    "linux-macos": "Linux & macOS",
    "miscguide": "Misc",
    "non-english": "Non-English",
    "social-media-tools": "Social Media",
    "storage": "Storage",
    "system-tools": "System Tools",
    "torrentpiracyguide": "Torrenting",
    "video-tools": "Video Tools",
    "videopiracyguide": "Streaming & Video",
    "beginners-guide": "Beginners Guide",
}


def _strip_frontmatter(text):
    if text.startswith("---"):
        end = text.find("\n---", 3)
        if end != -1:
            return text[end + 4:].lstrip()
    return text


def _inline_md(s):
    s = html.escape(s, quote=False)
    # Links [text](url)
    s = re.sub(
        r"\[([^\]]+)\]\((https?://[^)\s]+)\)",
        r'<a href="\2" target="_blank" rel="noopener noreferrer">\1</a>',
        s,
    )
    # Bold **text**
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    # Inline code `code`
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    return s


def render_markdown(md_text):
    text = _strip_frontmatter(md_text)
    out = []
    in_ul = False
    in_code = False
    for raw_line in text.splitlines():
        line = raw_line.rstrip()
        if line.strip().startswith("```"):
            if in_ul:
                out.append("</ul>")
                in_ul = False
            if not in_code:
                out.append("<pre><code>")
                in_code = True
            else:
                out.append("</code></pre>")
                in_code = False
            continue
        if in_code:
            out.append(html.escape(line))
            continue

        s = line.strip()
        if not s:
            if in_ul:
                out.append("</ul>")
                in_ul = False
            continue

        # Skip VitePress / HTML container tags like :::info or <details>
        if s.startswith(":::") or s.startswith("<!--") or s.startswith("<img ") or s.startswith("<p ") or s == "</p>":
            continue

        m = re.match(r"^(#{1,4})\s+(.+)$", s)
        if m:
            if in_ul:
                out.append("</ul>")
                in_ul = False
            lvl = min(len(m.group(1)) + 1, 5)
            title = re.sub(r"\s*\{#[^}]+\}\s*$", "", m.group(2)).strip()
            out.append(f"<h{lvl}>{_inline_md(title)}</h{lvl}>")
            continue

        if s.startswith(("* ", "- ", "+ ")):
            if not in_ul:
                out.append("<ul>")
                in_ul = True
            item = s[2:].strip()
            out.append(f"<li>{_inline_md(item)}</li>")
            continue

        if s.startswith("> "):
            if in_ul:
                out.append("</ul>")
                in_ul = False
            out.append(f"<blockquote>{_inline_md(s[2:].strip())}</blockquote>")
            continue

        if in_ul:
            out.append("</ul>")
            in_ul = False
        out.append(f"<p>{_inline_md(s)}</p>")

    if in_ul:
        out.append("</ul>")
    if in_code:
        out.append("</code></pre>")
    return "\n".join(out)


def list_collections():
    cols = []
    fmhy_docs_dir = os.path.join(COLLECTIONS_DIR, "fmhy", "docs")
    if os.path.isdir(fmhy_docs_dir):
        pages = []
        for fn in sorted(os.listdir(fmhy_docs_dir)):
            if fn.endswith(".md") and fn != "index.md":
                slug = fn[:-3]
                if slug in FMHY_LABELS or not slug.startswith("."):
                    pages.append({
                        "id": slug,
                        "title": FMHY_LABELS.get(slug, slug.replace("-", " ").title()),
                    })
        cols.append({"id": "fmhy", "title": "FMHY", "pages": pages})

    singles = [
        ("awesome-selfhosted", "Self-Hosted", os.path.join(COLLECTIONS_DIR, "awesome-selfhosted", "README.md")),
        ("awesome-privacy", "Privacy", os.path.join(COLLECTIONS_DIR, "awesome-privacy", "README.md")),
        ("awesome", "Awesome Lists", os.path.join(COLLECTIONS_DIR, "awesome", "readme.md")),
    ]
    for cid, title, path in singles:
        if os.path.isfile(path):
            cols.append({"id": cid, "title": title, "pages": [{"id": "readme", "title": title}]})

    tldr_dir = os.path.join(COLLECTIONS_DIR, "tldr", "pages", "common")
    if os.path.isdir(tldr_dir):
        cols.append({"id": "tldr", "title": "CLI Cheats", "pages": [{"id": "common", "title": "Common Commands"}]})
    return cols


def get_doc(col, doc):
    if col == "fmhy":
        safe = os.path.basename(doc or "beginners-guide")
        path = os.path.join(COLLECTIONS_DIR, "fmhy", "docs", f"{safe}.md")
        if not os.path.isfile(path):
            return None
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            return {"col": col, "doc": safe, "title": FMHY_LABELS.get(safe, safe), "html": render_markdown(f.read())}

    if col == "awesome-selfhosted":
        path = os.path.join(COLLECTIONS_DIR, "awesome-selfhosted", "README.md")
    elif col == "awesome-privacy":
        path = os.path.join(COLLECTIONS_DIR, "awesome-privacy", "README.md")
    elif col == "awesome":
        path = os.path.join(COLLECTIONS_DIR, "awesome", "readme.md")
    elif col == "tldr":
        safe = os.path.basename(doc or "")
        if safe and safe != "common":
            for sub in ("common", "linux", "osx"):
                p = os.path.join(COLLECTIONS_DIR, "tldr", "pages", sub, f"{safe}.md")
                if os.path.isfile(p):
                    with open(p, "r", encoding="utf-8", errors="replace") as f:
                        return {"col": "tldr", "doc": safe, "title": safe, "html": render_markdown(f.read())}
            return None
        # Return popular starter commands index
        popular = ["ffmpeg", "git", "docker", "curl", "ssh", "rsync", "tar", "grep", "find", "rg", "tmux", "python"]
        items = "".join(f'<li><a href="#" data-tldr="{cmd}"><strong>{cmd}</strong></a></li>' for cmd in popular)
        return {"col": "tldr", "doc": "common", "title": "CLI Cheats (Search any command above)", "html": f"<p>Popular offline command cheat sheets:</p><ul>{items}</ul>"}
    else:
        return None

    if not os.path.isfile(path):
        return None
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        return {"col": col, "doc": "readme", "title": col, "html": render_markdown(f.read())}


def search_collections(query, limit=60):
    q = (query or "").strip().lower()
    if len(q) < 2:
        return []
    hits = []

    def scan_file(col, doc, label, fpath):
        if len(hits) >= limit:
            return
        try:
            with open(fpath, "r", encoding="utf-8", errors="replace") as f:
                for line in f:
                    if q in line.lower():
                        clean = re.sub(r"[#*_`]", "", line).strip()
                        if not clean or clean.startswith(":::"):
                            continue
                        hits.append({"col": col, "doc": doc, "label": label, "snippet": clean[:220]})
                        if len(hits) >= limit:
                            return
        except Exception:
            pass

    fmhy_docs = os.path.join(COLLECTIONS_DIR, "fmhy", "docs")
    if os.path.isdir(fmhy_docs):
        for fn in sorted(os.listdir(fmhy_docs)):
            if fn.endswith(".md"):
                slug = fn[:-3]
                scan_file("fmhy", slug, f"FMHY · {FMHY_LABELS.get(slug, slug)}", os.path.join(fmhy_docs, fn))

    for cid, label, rel in [
        ("awesome-selfhosted", "Self-Hosted", "awesome-selfhosted/README.md"),
        ("awesome-privacy", "Privacy", "awesome-privacy/README.md"),
        ("awesome", "Awesome Lists", "awesome/readme.md"),
    ]:
        p = os.path.join(COLLECTIONS_DIR, rel)
        if os.path.isfile(p):
            scan_file(cid, "readme", label, p)

    tldr_common = os.path.join(COLLECTIONS_DIR, "tldr", "pages", "common")
    if os.path.isdir(tldr_common) and len(hits) < limit:
        for fn in sorted(os.listdir(tldr_common)):
            if fn.endswith(".md") and q in fn[:-3].lower():
                cmd = fn[:-3]
                hits.append({"col": "tldr", "doc": cmd, "label": f"TLDR · {cmd}", "snippet": f"CLI cheat sheet for `{cmd}`"})
                if len(hits) >= limit:
                    break

    return hits
