#!/usr/bin/env python3
"""Serve the host app and call core.planner.plan_order.

Static files come from the repo root, so /host/ and /data/ are both available.
POST /api/plan is the only dynamic route. It does not reimplement planning.

    python3 host/serve.py

Then open http://127.0.0.1:8787/host/
"""

from __future__ import annotations

import json
import sys
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from core.planner import load_catalog, solve_show  # noqa: E402

MAX_BODY = 8_000_000
MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
}


def resolve_under_root(url_path: str, root: Path = ROOT) -> Path | None:
    """Map a URL path to a file inside the repo, or None if it escapes."""
    path = unquote(urlparse(url_path).path)
    if path in ("", "/"):
        path = "/host/index.html"
    if path.endswith("/"):
        path += "index.html"
    relative = path.lstrip("/")
    if relative.startswith(".git") or "/.git" in f"/{relative}":
        return None
    candidate = (root / relative).resolve()
    root_resolved = root.resolve()
    if candidate != root_resolved and root_resolved not in candidate.parents:
        return None
    if "__pycache__" in candidate.parts or candidate.suffix == ".pyc":
        return None
    return candidate


def plan_from_payload(payload: object) -> dict:
    """Call solve_show. The GUI sends constraints; the catalog stays the file on disk."""
    if not isinstance(payload, dict):
        raise ValueError("Body must be a JSON object.")
    constraints = payload.get("constraints")
    if not isinstance(constraints, dict):
        raise ValueError("constraints object is required.")
    pace = constraints.get("pace", "midpoint")
    if pace not in ("midpoint", "max"):
        raise ValueError("pace must be midpoint or max.")
    for key in ("totalTimeS", "playersMin", "playersMax", "minRating"):
        value = constraints.get(key)
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"{key} must be a number.")
    if int(constraints["playersMin"]) > int(constraints["playersMax"]):
        raise ValueError("playersMin cannot be above playersMax.")
    catalog = payload.get("catalog")
    if catalog is None:
        catalog = load_catalog()
    elif not isinstance(catalog, dict) or not isinstance(catalog.get("games"), list):
        raise ValueError("catalog.games is required when a catalog is sent.")
    return solve_show(catalog, constraints)


class Handler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/favicon.ico":
            self._bytes(204, b"", "image/x-icon")
            return
        if parsed.path == "/api/health":
            self._json(200, {"ok": True, "planner": "core.planner.solve_show"})
            return
        if parsed.path == "/api/plan":
            self._json(405, {"error": "Use POST."})
            return
        self._file(parsed.path)

    def do_POST(self) -> None:
        if urlparse(self.path).path != "/api/plan":
            self._json(404, {"error": "Not found."})
            return
        length = int(self.headers.get("Content-Length", "0") or 0)
        if length <= 0 or length > MAX_BODY:
            self._json(400, {"error": "Request body is missing or too large."})
            return
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            plan = plan_from_payload(payload)
        except ValueError as error:
            self._json(400, {"error": str(error)})
            return
        except Exception:
            traceback.print_exc()
            self._json(500, {"error": "The planner could not build a plan."})
            return
        self._json(200, plan)

    def _file(self, url_path: str) -> None:
        candidate = resolve_under_root(url_path)
        if candidate is None or not candidate.is_file():
            message = b"Not found\n"
            self._bytes(404, message, "text/plain; charset=utf-8")
            return
        data = candidate.read_bytes()
        self._bytes(200, data, MIME.get(candidate.suffix.lower(), "application/octet-stream"))

    def _json(self, status: int, payload: dict) -> None:
        self._bytes(status, json.dumps(payload).encode("utf-8"), "application/json; charset=utf-8")

    def _bytes(self, status: int, data: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write("%s %s\n" % (self.address_string(), fmt % args))


def main() -> None:
    import os

    port = int(os.environ.get("PORT", "8787"))
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Host app: http://127.0.0.1:{port}/host/")
    print("Planner: POST /api/plan calls core.planner.solve_show")
    server.serve_forever()


if __name__ == "__main__":
    main()
