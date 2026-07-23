from __future__ import annotations

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Protocol

from codex_mate.model_router import LocalResponsesRouter, ModelRouterError, SUPPORTED_RESPONSE_PATHS
from codex_mate.models import DeleteResult, DeleteStatus, SessionRef


class DeleteService(Protocol):
    def delete(self, session: SessionRef) -> DeleteResult: ...
    def undo(self, token: str) -> DeleteResult: ...
    def find_archived_thread_by_title(self, title: str) -> SessionRef | None: ...
    def export_markdown(self, session: SessionRef) -> dict[str, object]: ...
    def check_update(self) -> dict[str, object]: ...
    def update(self) -> dict[str, object]: ...
    def backend_status(self) -> dict[str, object]: ...
    def auth_enhancement_mode_status(self) -> dict[str, object]: ...
    def set_auth_enhancement_mode(self, mode: str) -> dict[str, object]: ...
    def provider_profile_status(self) -> dict[str, object]: ...
    def apply_provider_profile(self, profile: dict[str, object]) -> dict[str, object]: ...
    def model_router_providers(self) -> dict[str, object]: ...
    def save_model_router_provider(self, provider: dict[str, object]) -> dict[str, object]: ...
    def delete_model_router_provider(self, provider_id: str) -> dict[str, object]: ...
    def discover_model_router_provider(self, provider_id: str) -> dict[str, object]: ...
    def undo_model_router_provider(self) -> dict[str, object]: ...
    def move_thread_workspace(self, session: SessionRef, target_cwd: str) -> dict[str, object]: ...
    def move_thread_projectless(self, session: SessionRef) -> dict[str, object]: ...
    def thread_sort_key(self, session: SessionRef) -> dict[str, object]: ...
    def thread_sort_keys(self, sessions: list[SessionRef]) -> dict[str, object]: ...


class HelperServer(ThreadingHTTPServer):
    def __init__(
        self,
        host: str,
        port: int,
        service: DeleteService,
        model_router: LocalResponsesRouter | None = None,
    ):
        self.service = service
        self.model_router = model_router
        super().__init__((host, port), _Handler)

    @property
    def port(self) -> int:
        return int(self.server_address[1])

    def server_close(self) -> None:
        try:
            if self.model_router is not None:
                self.model_router.close()
        finally:
            super().server_close()


class _Handler(BaseHTTPRequestHandler):
    server: HelperServer
    protocol_version = "HTTP/1.1"

    def do_OPTIONS(self) -> None:
        self._send_json({"ok": True})

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0].rstrip("/")
        if (
            self.server.model_router is not None
            and path in {"/responses", "/v1/responses"}
            and self.headers.get("Upgrade", "").strip().lower() == "websocket"
        ):
            self._send_websocket_fallback()
            return
        if self.path == "/health":
            self._send_json({"ok": True})
            return
        if self.server.model_router is not None and self.path.split("?", 1)[0].rstrip("/") in {"/models", "/v1/models"}:
            self._send_json(self.server.model_router.models_payload())
            return
        self._send_json({"error": "not found"}, status=404)

    def _send_websocket_fallback(self) -> None:
        data = b'{"error":{"message":"WebSocket transport is unavailable; retry with HTTP/SSE."}}'
        self.send_response(426)
        self.send_header("Content-Type", "application/json")
        self.send_header("Connection", "close")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)
        self.close_connection = True

    def do_POST(self) -> None:
        if self.server.model_router is not None and self.path.split("?", 1)[0].rstrip("/") in SUPPORTED_RESPONSE_PATHS:
            self._proxy_model_response()
            return
        try:
            payload = self._read_json()
            if self.path == "/delete":
                session = SessionRef(session_id=str(payload.get("session_id", "")), title=str(payload.get("title", "")))
                self._send_json(self.server.service.delete(session).to_dict())
                return
            if self.path == "/undo":
                token = str(payload.get("undo_token", ""))
                self._send_json(self.server.service.undo(token).to_dict())
                return
            if self.path == "/archived-thread":
                session = self.server.service.find_archived_thread_by_title(str(payload.get("title", "")))
                self._send_json({"session_id": session.session_id, "title": session.title} if session else {"session_id": "", "title": ""})
                return
            if self.path == "/export-markdown":
                session = SessionRef(session_id=str(payload.get("session_id", "")), title=str(payload.get("title", "")))
                self._send_json(self.server.service.export_markdown(session))
                return
            if self.path == "/move-thread-workspace":
                session = SessionRef(session_id=str(payload.get("session_id", "")), title=str(payload.get("title", "")))
                self._send_json(self.server.service.move_thread_workspace(session, str(payload.get("target_cwd", ""))))
                return
            if self.path == "/move-thread-projectless":
                session = SessionRef(session_id=str(payload.get("session_id", "")), title=str(payload.get("title", "")))
                self._send_json(self.server.service.move_thread_projectless(session))
                return
            if self.path == "/thread-sort-key":
                session = SessionRef(session_id=str(payload.get("session_id", "")), title=str(payload.get("title", "")))
                self._send_json(self.server.service.thread_sort_key(session))
                return
            if self.path == "/thread-sort-keys":
                raw_sessions = payload.get("sessions", [])
                sessions = [
                    SessionRef(session_id=str(item.get("session_id", "")), title=str(item.get("title", "")))
                    for item in raw_sessions
                    if isinstance(item, dict) and item.get("session_id")
                ] if isinstance(raw_sessions, list) else []
                self._send_json(self.server.service.thread_sort_keys(sessions))
                return
            if self.path == "/check-update":
                self._send_json(self.server.service.check_update())
                return
            if self.path == "/update":
                self._send_json(self.server.service.update())
                return
            if self.path == "/backend/status":
                self._send_json(self.server.service.backend_status())
                return
            if self.path == "/auth-enhancement-mode/status":
                self._send_json(self.server.service.auth_enhancement_mode_status())
                return
            if self.path == "/auth-enhancement-mode/set":
                self._send_json(self.server.service.set_auth_enhancement_mode(str(payload.get("mode", ""))))
                return
            if self.path == "/provider-profile/status":
                self._send_json(self.server.service.provider_profile_status())
                return
            if self.path == "/provider-profile/apply":
                raw_profile = payload.get("profile", {})
                profile = raw_profile if isinstance(raw_profile, dict) else {}
                self._send_json(self.server.service.apply_provider_profile(profile))
                return
            if self.path == "/model-router/providers":
                self._send_json(self.server.service.model_router_providers())
                return
            if self.path == "/model-router/provider/save":
                raw_provider = payload.get("provider", {})
                provider = raw_provider if isinstance(raw_provider, dict) else {}
                self._send_json(self.server.service.save_model_router_provider(provider))
                return
            if self.path == "/model-router/provider/delete":
                self._send_json(self.server.service.delete_model_router_provider(str(payload.get("provider_id", ""))))
                return
            if self.path == "/model-router/provider/discover":
                self._send_json(self.server.service.discover_model_router_provider(str(payload.get("provider_id", ""))))
                return
            if self.path == "/model-router/provider/undo":
                self._send_json(self.server.service.undo_model_router_provider())
                return
            self._send_json({"error": "not found"}, status=404)
        except Exception as exc:
            result = DeleteResult(DeleteStatus.FAILED, str(payload.get("session_id", "")) if "payload" in locals() else "", str(exc))
            self._send_json(result.to_dict(), status=400)

    def log_message(self, format: str, *args: object) -> None:
        return

    def _read_json(self) -> dict[str, object]:
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode("utf-8") if length else "{}"
        return json.loads(raw)

    def _send_json(self, payload: dict[str, object], status: int = 200) -> None:
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _proxy_model_response(self) -> None:
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length) if length else b""
        try:
            upstream = self.server.model_router.forward(
                path=self.path,
                body=body,
                incoming_headers={key: value for key, value in self.headers.items()},
            )
        except ModelRouterError as exc:
            self._send_json(
                {
                    "error": {
                        "message": str(exc),
                        "type": "model_router_error",
                    }
                },
                status=exc.status,
            )
            return
        try:
            self.send_response(upstream.status_code)
            content_type = upstream.headers.get("Content-Type")
            self.send_header("Content-Type", content_type or "application/octet-stream")
            for name in (
                "cache-control",
                "openai-processing-ms",
                "x-request-id",
                "x-ratelimit-limit-requests",
                "x-ratelimit-remaining-requests",
                "x-ratelimit-reset-requests",
            ):
                value = upstream.headers.get(name)
                if value:
                    self.send_header(name, value)
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True
            for chunk in upstream.iter_content(chunk_size=8192):
                if not chunk:
                    continue
                try:
                    self.wfile.write(chunk)
                    self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError):
                    break
        finally:
            upstream.close()
