"""
BusinessASSITANT HQ — Yerel Web Kontrol Paneli Sunucusu
Sıfır dış bağımlılıkla (Python standart kütüphanesi) çalışır.
Kullanım: python dashboard/server.py [--port 8765]
"""

from __future__ import annotations

import argparse
import datetime
import json
import mimetypes
import os
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT_DIR = Path(__file__).resolve().parent.parent
COMPANY_DIR = ROOT_DIR / "company"
DELIVERABLES_DIR = COMPANY_DIR / "deliverables"
MEMORY_DIR = COMPANY_DIR / "memory"
STATIC_DIR = Path(__file__).resolve().parent / "static"

PROFILE_PATH = COMPANY_DIR / "profile.json"
AGENTS_PATH = COMPANY_DIR / "agents.json"
BOARD_PATH = COMPANY_DIR / "tasks" / "board.json"
ACTIVITY_PATH = COMPANY_DIR / "activity.json"
DECISIONS_PATH = MEMORY_DIR / "decisions.md"

DATA_LOCK = threading.Lock()


def now_iso() -> str:
    return datetime.datetime.now().astimezone().isoformat(timespec="seconds")


def read_json(path: Path, default):
    if not path.exists():
        return default
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return default


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(path.suffix + ".tmp")
    tmp_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp_path.replace(path)


def append_activity(agent: str, action: str, detail: str) -> None:
    activities = read_json(ACTIVITY_PATH, [])
    entry = {
        "id": f"act-{int(datetime.datetime.now().timestamp() * 1000)}",
        "agent": agent,
        "action": action,
        "detail": detail,
        "timestamp": now_iso(),
    }
    activities.insert(0, entry)
    write_json(ACTIVITY_PATH, activities[:100])


def list_deliverables() -> list[dict]:
    items: list[dict] = []
    if not DELIVERABLES_DIR.exists():
        return items
    for file_path in sorted(DELIVERABLES_DIR.rglob("*")):
        if not file_path.is_file() or file_path.name.startswith("."):
            continue
        rel = file_path.relative_to(ROOT_DIR).as_posix()
        dept = file_path.relative_to(DELIVERABLES_DIR).parts[0] if len(file_path.relative_to(DELIVERABLES_DIR).parts) > 1 else "genel"
        stat = file_path.stat()
        mtime = datetime.datetime.fromtimestamp(stat.st_mtime).astimezone().isoformat(timespec="seconds")
        items.append(
            {
                "name": file_path.name,
                "path": rel,
                "department": dept,
                "size": stat.st_size,
                "updatedAt": mtime,
            }
        )
    items.sort(key=lambda x: x["updatedAt"], reverse=True)
    return items


def resolve_safe_doc(rel_path: str) -> Path | None:
    if not rel_path:
        return None
    candidate = (ROOT_DIR / rel_path).resolve()
    allowed_roots = [DELIVERABLES_DIR.resolve(), MEMORY_DIR.resolve()]
    if any(candidate == root or root in candidate.parents for root in allowed_roots):
        if candidate.is_file():
            return candidate
    return None


class HQRequestHandler(BaseHTTPRequestHandler):
    server_version = "BusinessAssistantHQ/1.0"

    def log_message(self, format: str, *args) -> None:
        # Keep console output concise
        pass

    def _send_json(self, payload, status: int = HTTPStatus.OK) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _send_error_json(self, message: str, status: int = HTTPStatus.BAD_REQUEST) -> None:
        self._send_json({"error": message}, status=status)

    def _read_body_json(self) -> dict | None:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 2_000_000:
            return None
        try:
            body = self.rfile.read(length).decode("utf-8")
            return json.loads(body)
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    def _serve_static(self, req_path: str) -> None:
        rel = "index.html" if req_path in ("", "/") else req_path.lstrip("/")
        target = (STATIC_DIR / rel).resolve()
        if STATIC_DIR.resolve() not in target.parents and target != STATIC_DIR.resolve():
            self.send_error(HTTPStatus.FORBIDDEN)
            return
        if not target.is_file():
            self.send_error(HTTPStatus.NOT_FOUND)
            return
        content_type, _ = mimetypes.guess_type(str(target))
        if not content_type:
            content_type = "application/octet-stream"
        if content_type.startswith("text/") or content_type in ("application/javascript", "application/json"):
            content_type += "; charset=utf-8"
        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/state":
            with DATA_LOCK:
                profile = read_json(PROFILE_PATH, {})
                agents = read_json(AGENTS_PATH, [])
                board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
                activity = read_json(ACTIVITY_PATH, [])
                deliverables = list_deliverables()
                decisions = DECISIONS_PATH.read_text(encoding="utf-8") if DECISIONS_PATH.exists() else ""
            self._send_json(
                {
                    "profile": profile,
                    "agents": agents,
                    "tasks": board.get("tasks", []),
                    "activity": activity,
                    "deliverables": deliverables,
                    "decisions": decisions,
                    "serverTime": now_iso(),
                }
            )
            return

        if path == "/api/deliverables/content":
            qs = parse_qs(parsed.query)
            rel_path = (qs.get("path") or [""])[0]
            doc = resolve_safe_doc(rel_path)
            if not doc:
                self._send_error_json("Dosya bulunamadı veya erişim izni yok.", HTTPStatus.NOT_FOUND)
                return
            try:
                content = doc.read_text(encoding="utf-8")
            except OSError:
                self._send_error_json("Dosya okunamadı.", HTTPStatus.INTERNAL_SERVER_ERROR)
                return
            mtime = datetime.datetime.fromtimestamp(doc.stat().st_mtime).astimezone().isoformat(timespec="seconds")
            self._send_json({"path": rel_path, "name": doc.name, "content": content, "updatedAt": mtime})
            return

        self._serve_static(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/tasks":
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        payload = self._read_body_json()
        if not isinstance(payload, dict) or not str(payload.get("title", "")).strip():
            self._send_error_json("Görev başlığı zorunludur.", HTTPStatus.BAD_REQUEST)
            return

        with DATA_LOCK:
            board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
            next_id = int(board.get("nextId", 101))
            task_id = f"T-{next_id}"
            board["nextId"] = next_id + 1

            status = payload.get("status", "todo")
            if status not in ("todo", "in_progress", "review", "done"):
                status = "todo"
            priority = payload.get("priority", "medium")
            if priority not in ("low", "medium", "high"):
                priority = "medium"
            assignee = str(payload.get("assignee", "ceo")).strip() or "ceo"
            tags_raw = payload.get("tags", [])
            if isinstance(tags_raw, str):
                tags = [t.strip() for t in tags_raw.split(",") if t.strip()]
            elif isinstance(tags_raw, list):
                tags = [str(t).strip() for t in tags_raw if str(t).strip()]
            else:
                tags = []

            ts = now_iso()
            task = {
                "id": task_id,
                "title": str(payload["title"]).strip(),
                "description": str(payload.get("description", "")).strip(),
                "assignee": assignee,
                "status": status,
                "priority": priority,
                "tags": tags,
                "deliverable": str(payload.get("deliverable", "")).strip(),
                "createdAt": ts,
                "updatedAt": ts,
            }
            board.setdefault("tasks", []).insert(0, task)
            write_json(BOARD_PATH, board)
            append_activity(assignee, f"Yeni görev oluşturuldu ({task_id})", task["title"])

        self._send_json(task, HTTPStatus.CREATED)

    def do_PATCH(self) -> None:
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/tasks/"):
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        task_id = parsed.path.removeprefix("/api/tasks/").strip()
        payload = self._read_body_json()
        if not isinstance(payload, dict):
            self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
            return

        with DATA_LOCK:
            board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
            tasks = board.get("tasks", [])
            target = next((t for t in tasks if t.get("id") == task_id), None)
            if not target:
                self._send_error_json("Görev bulunamadı.", HTTPStatus.NOT_FOUND)
                return

            old_status = target.get("status")
            for field in ("title", "description", "assignee", "deliverable"):
                if field in payload and payload[field] is not None:
                    target[field] = str(payload[field]).strip()
            if "status" in payload and payload["status"] in ("todo", "in_progress", "review", "done"):
                target["status"] = payload["status"]
            if "priority" in payload and payload["priority"] in ("low", "medium", "high"):
                target["priority"] = payload["priority"]
            if "tags" in payload:
                tags_raw = payload["tags"]
                if isinstance(tags_raw, str):
                    target["tags"] = [t.strip() for t in tags_raw.split(",") if t.strip()]
                elif isinstance(tags_raw, list):
                    target["tags"] = [str(t).strip() for t in tags_raw if str(t).strip()]

            target["updatedAt"] = now_iso()
            write_json(BOARD_PATH, board)

            if old_status != target.get("status"):
                status_labels = {
                    "todo": "Yapılacak",
                    "in_progress": "Devam Ediyor",
                    "review": "İncelemede",
                    "done": "Tamamlandı",
                }
                append_activity(
                    target.get("assignee", "coo"),
                    f"Görev durumu güncellendi ({task_id})",
                    f"{target['title']} → {status_labels.get(target['status'], target['status'])}",
                )

        self._send_json(target)

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/profile":
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        payload = self._read_body_json()
        if not isinstance(payload, dict):
            self._send_error_json("Geçersiz JSON verisi.", HTTPStatus.BAD_REQUEST)
            return

        with DATA_LOCK:
            profile = read_json(PROFILE_PATH, {})
            for field in ("companyName", "tagline", "founder", "mission", "brandVoice"):
                if field in payload and payload[field] is not None:
                    profile[field] = str(payload[field]).strip()
            if "activeFocus" in payload:
                raw_focus = payload["activeFocus"]
                if isinstance(raw_focus, str):
                    profile["activeFocus"] = [line.strip() for line in raw_focus.splitlines() if line.strip()]
                elif isinstance(raw_focus, list):
                    profile["activeFocus"] = [str(x).strip() for x in raw_focus if str(x).strip()]
            profile["updatedAt"] = now_iso()
            write_json(PROFILE_PATH, profile)
            append_activity("ceo", "Şirket profili güncellendi", profile.get("companyName", "BusinessASSITANT HQ"))

        self._send_json(profile)

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/tasks/"):
            self._send_error_json("Bilinmeyen uç nokta.", HTTPStatus.NOT_FOUND)
            return

        task_id = parsed.path.removeprefix("/api/tasks/").strip()
        with DATA_LOCK:
            board = read_json(BOARD_PATH, {"nextId": 101, "tasks": []})
            tasks = board.get("tasks", [])
            idx = next((i for i, t in enumerate(tasks) if t.get("id") == task_id), None)
            if idx is None:
                self._send_error_json("Görev bulunamadı.", HTTPStatus.NOT_FOUND)
                return
            removed = tasks.pop(idx)
            write_json(BOARD_PATH, board)
            append_activity(removed.get("assignee", "coo"), f"Görev silindi ({task_id})", removed.get("title", ""))

        self._send_json({"deleted": task_id})


def main() -> None:
    parser = argparse.ArgumentParser(description="BusinessASSITANT HQ Yerel Web Paneli")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", "8765")))
    args = parser.parse_args()

    server = ThreadingHTTPServer((args.host, args.port), HQRequestHandler)
    print(f"BusinessASSITANT HQ Paneli hazir: http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSunucu kapatiliyor...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
