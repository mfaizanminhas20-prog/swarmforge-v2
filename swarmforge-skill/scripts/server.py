"""
SWARMFORGE Free Local MCP Server (stdio JSON-RPC 2.0)
=====================================================
Zero-cost, zero-extra-dependency Model Context Protocol (MCP) server
that connects AI IDEs & agent clients (Claude Desktop, Cursor, Antigravity)
directly to your local SWARMFORGE orchestrator at http://localhost:8000.

Run directly:
    python mcp_server/server.py
"""

from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

BASE_URL = os.environ.get("SWARMFORGE_API_URL", "http://localhost:8000").rstrip("/")


def _http_json(method: str, path: str, body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    url = f"{BASE_URL}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="ignore")
        return {"error": f"HTTP {exc.code}: {detail}"}
    except Exception as exc:
        return {"error": str(exc)}


TOOLS = [
    {
        "name": "plan_mission",
        "description": "Decompose a natural-language mission into a validated DAG and compute an optimal schedule.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "mission": {"type": "string", "description": "Mission objective"},
                "use_gemini": {"type": "boolean", "default": True},
                "use_remote_agents": {"type": "boolean", "default": False},
            },
            "required": ["mission"],
        },
    },
    {
        "name": "start_mission",
        "description": "Start executing the currently planned SWARMFORGE mission.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "get_mission_state",
        "description": "Fetch live task statuses, agent states, CPM critical path, and cost metrics.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "compare_algorithms",
        "description": "Benchmark FCFS vs Greedy vs HEFT vs Simulated Annealing on a mission fixture.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "fixture": {"type": "string", "enum": ["demo_wide", "rest_api"], "default": "demo_wide"}
            },
        },
    },
    {
        "name": "register_remote_agent",
        "description": "Register an external HTTP/Webhook agent worker into SWARMFORGE.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "id": {"type": "string"},
                "name": {"type": "string"},
                "skills": {"type": "array", "items": {"type": "string"}},
                "endpoint_url": {"type": "string"},
                "speed": {"type": "number", "default": 1.0},
                "cost_per_unit": {"type": "number", "default": 2.0},
            },
            "required": ["id", "name", "skills", "endpoint_url"],
        },
    },
]


def _handle_tool_call(name: str, args: Dict[str, Any]) -> Dict[str, Any]:
    if name == "plan_mission":
        return _http_json(
            "POST",
            "/mission",
            {
                "mission": args.get("mission"),
                "fixture": "demo_wide",
                "use_gemini": args.get("use_gemini", True),
                "use_remote_agents": args.get("use_remote_agents", False),
            },
        )
    if name == "start_mission":
        return _http_json("POST", "/mission/start", {})
    if name == "get_mission_state":
        return _http_json("GET", "/state")
    if name == "compare_algorithms":
        fixture = args.get("fixture", "demo_wide")
        return _http_json("GET", f"/compare?fixture={fixture}")
    if name == "register_remote_agent":
        return _http_json("POST", "/agents/register", args)
    return {"error": f"Unknown tool: {name}"}


def _write_msg(msg: Dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(msg) + "\n")
    sys.stdout.flush()


def main() -> None:
    for line in sys.stdin:
        raw = line.strip()
        if not raw:
            continue
        try:
            req = json.loads(raw)
        except json.JSONDecodeError:
            continue

        req_id = req.get("id")
        method = req.get("method")
        params = req.get("params") or {}

        if method == "initialize":
            _write_msg(
                {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "protocolVersion": "2024-11-05",
                        "capabilities": {"tools": {}},
                        "serverInfo": {"name": "swarmforge-mcp", "version": "1.0.0"},
                    },
                }
            )
        elif method == "notifications/initialized":
            continue
        elif method == "tools/list":
            _write_msg({"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}})
        elif method == "tools/call":
            tool_name = params.get("name", "")
            tool_args = params.get("arguments") or {}
            result = _handle_tool_call(tool_name, tool_args)
            _write_msg(
                {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "content": [{"type": "text", "text": json.dumps(result, indent=2)}],
                        "isError": "error" in result,
                    },
                }
            )
        elif req_id is not None:
            _write_msg(
                {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "error": {"code": -32601, "message": f"Method not found: {method}"},
                }
            )


if __name__ == "__main__":
    main()
