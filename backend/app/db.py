"""
SQLite Persistence Layer for SWARMFORGE
=======================================
Zero-config local SQLite storage for:
  - Completed / failed mission history & audit reports
  - Registered remote webhook agents (LangGraph, CrewAI, custom workers)
  - Workspace API keys (sf_live_...)
"""

from __future__ import annotations

import json
import secrets
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(__file__).resolve().parent.parent / "swarmforge.db"


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create tables if they do not exist."""
    with _get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS missions (
                mission_id TEXT PRIMARY KEY,
                mission TEXT NOT NULL,
                status TEXT NOT NULL,
                total_time REAL NOT NULL,
                actual_cost REAL NOT NULL,
                wasted_cost REAL NOT NULL,
                failures_recovered INTEGER NOT NULL,
                tasks_total INTEGER NOT NULL,
                source TEXT NOT NULL,
                report_json TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS registered_agents (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                skills_json TEXT NOT NULL,
                endpoint_url TEXT NOT NULL,
                speed REAL NOT NULL DEFAULT 1.0,
                cost_per_unit REAL NOT NULL DEFAULT 2.0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS api_keys (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                key_value TEXT NOT NULL UNIQUE,
                workspace TEXT NOT NULL DEFAULT 'default',
                plan_tier TEXT NOT NULL DEFAULT 'pro',
                rate_limit_rpm INTEGER NOT NULL DEFAULT 60,
                monthly_quota INTEGER NOT NULL DEFAULT 1000,
                usage_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS agent_metrics (
                agent_id TEXT PRIMARY KEY,
                agent_name TEXT NOT NULL,
                tasks_completed INTEGER NOT NULL DEFAULT 0,
                tasks_failed INTEGER NOT NULL DEFAULT 0,
                total_duration REAL NOT NULL DEFAULT 0.0,
                total_cost REAL NOT NULL DEFAULT 0.0,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS workspaces (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS webhooks (
                id TEXT PRIMARY KEY,
                workspace TEXT NOT NULL DEFAULT 'default',
                url TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS templates (
                id TEXT PRIMARY KEY,
                workspace TEXT NOT NULL DEFAULT 'default',
                name TEXT NOT NULL,
                mission TEXT NOT NULL,
                tasks_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS schedules (
                id TEXT PRIMARY KEY,
                workspace TEXT NOT NULL DEFAULT 'default',
                name TEXT NOT NULL,
                mission TEXT NOT NULL,
                interval_minutes INTEGER NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                last_run_at TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            "INSERT OR IGNORE INTO workspaces (id, name, created_at) VALUES ('default', 'Default Workspace', ?)",
            (datetime.now(timezone.utc).isoformat(),),
        )
        # Safe migrations for existing tables
        for tbl in ("missions", "registered_agents", "api_keys"):
            cols = [r[1] for r in conn.execute(f"PRAGMA table_info({tbl})").fetchall()]
            if "workspace" not in cols:
                conn.execute(f"ALTER TABLE {tbl} ADD COLUMN workspace TEXT NOT NULL DEFAULT 'default'")
        key_cols = [r[1] for r in conn.execute("PRAGMA table_info(api_keys)").fetchall()]
        if "plan_tier" not in key_cols:
            conn.execute("ALTER TABLE api_keys ADD COLUMN plan_tier TEXT NOT NULL DEFAULT 'pro'")
        if "rate_limit_rpm" not in key_cols:
            conn.execute("ALTER TABLE api_keys ADD COLUMN rate_limit_rpm INTEGER NOT NULL DEFAULT 60")
        if "monthly_quota" not in key_cols:
            conn.execute("ALTER TABLE api_keys ADD COLUMN monthly_quota INTEGER NOT NULL DEFAULT 1000")
        if "usage_count" not in key_cols:
            conn.execute("ALTER TABLE api_keys ADD COLUMN usage_count INTEGER NOT NULL DEFAULT 0")
        conn.commit()


def save_mission(record: Dict[str, Any]) -> None:
    init_db()
    with _get_conn() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO missions (
                mission_id, mission, status, total_time, actual_cost,
                wasted_cost, failures_recovered, tasks_total, source,
                report_json, workspace, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(record["mission_id"]),
                str(record["mission"]),
                str(record["status"]),
                float(record.get("total_time", 0.0)),
                float(record.get("actual_cost", 0.0)),
                float(record.get("wasted_cost", 0.0)),
                int(record.get("failures_recovered", 0)),
                int(record.get("tasks_total", 0)),
                str(record.get("source", "unknown")),
                json.dumps(record.get("report")) if record.get("report") else None,
                str(record.get("workspace", "default")),
                datetime.now(timezone.utc).isoformat(),
            ),
        )
        conn.commit()


def list_missions(limit: int = 30, workspace: Optional[str] = None) -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        if workspace:
            rows = conn.execute(
                """
                SELECT mission_id, mission, status, total_time, actual_cost,
                       wasted_cost, failures_recovered, tasks_total, source, workspace, created_at
                FROM missions
                WHERE workspace = ?
                ORDER BY rowid DESC
                LIMIT ?
                """,
                (workspace, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT mission_id, mission, status, total_time, actual_cost,
                       wasted_cost, failures_recovered, tasks_total, source, workspace, created_at
                FROM missions
                ORDER BY rowid DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
    return [dict(r) for r in rows]


def register_remote_agent(agent_data: Dict[str, Any]) -> Dict[str, Any]:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    skills = [str(s).strip().lower() for s in agent_data.get("skills", []) if str(s).strip()]
    with _get_conn() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO registered_agents (
                id, name, skills_json, endpoint_url, speed, cost_per_unit, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(agent_data["id"]),
                str(agent_data["name"]),
                json.dumps(skills),
                str(agent_data["endpoint_url"]),
                float(agent_data.get("speed", 1.0)),
                float(agent_data.get("cost_per_unit", 2.0)),
                now,
            ),
        )
        conn.commit()
    return {
        "id": str(agent_data["id"]),
        "name": str(agent_data["name"]),
        "skills": skills,
        "endpoint_url": str(agent_data["endpoint_url"]),
        "speed": float(agent_data.get("speed", 1.0)),
        "cost_per_unit": float(agent_data.get("cost_per_unit", 2.0)),
        "created_at": now,
    }


def list_remote_agents() -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name, skills_json, endpoint_url, speed, cost_per_unit, created_at FROM registered_agents ORDER BY rowid DESC"
        ).fetchall()
    result = []
    for r in rows:
        d = dict(r)
        d["skills"] = json.loads(d.pop("skills_json", "[]"))
        result.append(d)
    return result


def delete_remote_agent(agent_id: str) -> bool:
    init_db()
    with _get_conn() as conn:
        cur = conn.execute("DELETE FROM registered_agents WHERE id = ?", (agent_id,))
        conn.commit()
        return cur.rowcount > 0


PLAN_LIMITS = {
    "starter": {"rpm": 20, "quota": 200},
    "pro": {"rpm": 60, "quota": 2000},
    "agency": {"rpm": 240, "quota": 25000},
}


def create_api_key(label: str, plan_tier: str = "pro", workspace: str = "default") -> Dict[str, Any]:
    init_db()
    tier = plan_tier if plan_tier in PLAN_LIMITS else "pro"
    limits = PLAN_LIMITS[tier]
    key_id = f"key_{secrets.token_hex(4)}"
    key_value = f"sf_live_{secrets.token_urlsafe(24)}"
    now = datetime.now(timezone.utc).isoformat()
    with _get_conn() as conn:
        conn.execute(
            """
            INSERT INTO api_keys (id, label, key_value, workspace, plan_tier, rate_limit_rpm, monthly_quota, usage_count, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (key_id, label, key_value, workspace, tier, limits["rpm"], limits["quota"], now),
        )
        conn.commit()
    return {
        "id": key_id,
        "label": label,
        "key_value": key_value,
        "workspace": workspace,
        "plan_tier": tier,
        "rate_limit_rpm": limits["rpm"],
        "monthly_quota": limits["quota"],
        "usage_count": 0,
        "created_at": now,
    }


def list_api_keys() -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT id, label, key_value, workspace, plan_tier, rate_limit_rpm, monthly_quota, usage_count, created_at FROM api_keys ORDER BY rowid DESC"
        ).fetchall()
    result = []
    for r in rows:
        d = dict(r)
        val = d["key_value"]
        d["masked_key"] = f"{val[:11]}...{val[-4:]}" if len(val) > 15 else val
        result.append(d)
    return result


def delete_api_key(key_id: str) -> bool:
    init_db()
    with _get_conn() as conn:
        cur = conn.execute("DELETE FROM api_keys WHERE id = ?", (key_id,))
        conn.commit()
        return cur.rowcount > 0


def verify_api_key(token: Optional[str]) -> bool:
    """Return True if token matches an active key in SQLite."""
    if not token:
        return False
    init_db()
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT 1 FROM api_keys WHERE key_value = ? LIMIT 1", (token,)
        ).fetchone()
    return row is not None


def get_and_increment_key_usage(token: Optional[str]) -> Optional[Dict[str, Any]]:
    """Verify API key, increment usage_count, and return key record + quota info."""
    if not token:
        return None
    init_db()
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT id, plan_tier, rate_limit_rpm, monthly_quota, usage_count FROM api_keys WHERE key_value = ? LIMIT 1",
            (token,),
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        if d["usage_count"] < d["monthly_quota"]:
            conn.execute(
                "UPDATE api_keys SET usage_count = usage_count + 1 WHERE id = ?",
                (d["id"],),
            )
            conn.commit()
        return d


def record_agent_metric(
    agent_id: str,
    agent_name: str,
    success: bool,
    duration: float = 0.0,
    cost: float = 0.0,
) -> None:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    with _get_conn() as conn:
        conn.execute(
            """
            INSERT INTO agent_metrics (agent_id, agent_name, tasks_completed, tasks_failed, total_duration, total_cost, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(agent_id) DO UPDATE SET
                agent_name = excluded.agent_name,
                tasks_completed = tasks_completed + excluded.tasks_completed,
                tasks_failed = tasks_failed + excluded.tasks_failed,
                total_duration = total_duration + excluded.total_duration,
                total_cost = total_cost + excluded.total_cost,
                updated_at = excluded.updated_at
            """,
            (
                agent_id,
                agent_name,
                1 if success else 0,
                0 if success else 1,
                float(duration),
                float(cost),
                now,
            ),
        )
        conn.commit()


def list_agent_leaderboard() -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT agent_id, agent_name, tasks_completed, tasks_failed, total_duration, total_cost, updated_at FROM agent_metrics ORDER BY tasks_completed DESC"
        ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        total = d["tasks_completed"] + d["tasks_failed"]
        d["success_rate_pct"] = round((d["tasks_completed"] / total) * 100.0, 1) if total > 0 else 100.0
        d["avg_duration_s"] = round(d["total_duration"] / d["tasks_completed"], 2) if d["tasks_completed"] > 0 else 0.0
        d["total_cost"] = round(d["total_cost"], 2)
        out.append(d)
    return out


def list_workspaces() -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        rows = conn.execute("SELECT id, name, created_at FROM workspaces ORDER BY rowid ASC").fetchall()
    return [dict(r) for r in rows]


def create_workspace(name: str) -> Dict[str, Any]:
    init_db()
    ws_id = f"ws_{secrets.token_hex(3)}"
    now = datetime.now(timezone.utc).isoformat()
    with _get_conn() as conn:
        conn.execute(
            "INSERT INTO workspaces (id, name, created_at) VALUES (?, ?, ?)",
            (ws_id, name, now),
        )
        conn.commit()
    return {"id": ws_id, "name": name, "created_at": now}


def list_webhooks(workspace: str = "default") -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT id, workspace, url, created_at FROM webhooks WHERE workspace = ? ORDER BY rowid DESC",
            (workspace,),
        ).fetchall()
    return [dict(r) for r in rows]


def add_webhook(url: str, workspace: str = "default") -> Dict[str, Any]:
    init_db()
    wh_id = f"wh_{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with _get_conn() as conn:
        conn.execute(
            "INSERT INTO webhooks (id, workspace, url, created_at) VALUES (?, ?, ?, ?)",
            (wh_id, workspace, url, now),
        )
        conn.commit()
    return {"id": wh_id, "workspace": workspace, "url": url, "created_at": now}


def delete_webhook(wh_id: str) -> bool:
    init_db()
    with _get_conn() as conn:
        cur = conn.execute("DELETE FROM webhooks WHERE id = ?", (wh_id,))
        conn.commit()
        return cur.rowcount > 0


def save_template(name: str, mission: str, tasks: List[Dict[str, Any]], workspace: str = "default") -> Dict[str, Any]:
    init_db()
    tpl_id = f"tpl_{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with _get_conn() as conn:
        conn.execute(
            "INSERT INTO templates (id, workspace, name, mission, tasks_json, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (tpl_id, workspace, name, mission, json.dumps(tasks), now),
        )
        conn.commit()
    return {"id": tpl_id, "workspace": workspace, "name": name, "mission": mission, "tasks": tasks, "created_at": now}


def list_templates(workspace: str = "default") -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        rows = conn.execute(
            "SELECT id, workspace, name, mission, tasks_json, created_at FROM templates WHERE workspace = ? ORDER BY rowid DESC",
            (workspace,),
        ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["tasks"] = json.loads(d.pop("tasks_json", "[]"))
        out.append(d)
    return out


def get_template(tpl_id: str) -> Optional[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        row = conn.execute(
            "SELECT id, workspace, name, mission, tasks_json, created_at FROM templates WHERE id = ?",
            (tpl_id,),
        ).fetchone()
    if not row:
        return None
    d = dict(row)
    d["tasks"] = json.loads(d.pop("tasks_json", "[]"))
    return d


def delete_template(tpl_id: str) -> bool:
    init_db()
    with _get_conn() as conn:
        cur = conn.execute("DELETE FROM templates WHERE id = ?", (tpl_id,))
        conn.commit()
        return cur.rowcount > 0


def create_schedule(name: str, mission: str, interval_minutes: int, workspace: str = "default") -> Dict[str, Any]:
    init_db()
    sid = f"sch_{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with _get_conn() as conn:
        conn.execute(
            "INSERT INTO schedules (id, workspace, name, mission, interval_minutes, enabled, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)",
            (sid, workspace, name, mission, max(1, int(interval_minutes)), now),
        )
        conn.commit()
    return {
        "id": sid,
        "workspace": workspace,
        "name": name,
        "mission": mission,
        "interval_minutes": max(1, int(interval_minutes)),
        "enabled": True,
        "last_run_at": None,
        "created_at": now,
    }


def list_schedules(workspace: Optional[str] = None) -> List[Dict[str, Any]]:
    init_db()
    with _get_conn() as conn:
        if workspace:
            rows = conn.execute(
                "SELECT id, workspace, name, mission, interval_minutes, enabled, last_run_at, created_at FROM schedules WHERE workspace = ? ORDER BY rowid DESC",
                (workspace,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, workspace, name, mission, interval_minutes, enabled, last_run_at, created_at FROM schedules ORDER BY rowid DESC"
            ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["enabled"] = bool(d["enabled"])
        out.append(d)
    return out


def mark_schedule_ran(sid: str) -> None:
    init_db()
    now = datetime.now(timezone.utc).isoformat()
    with _get_conn() as conn:
        conn.execute("UPDATE schedules SET last_run_at = ? WHERE id = ?", (now, sid))
        conn.commit()


def delete_schedule(sid: str) -> bool:
    init_db()
    with _get_conn() as conn:
        cur = conn.execute("DELETE FROM schedules WHERE id = ?", (sid,))
        conn.commit()
        return cur.rowcount > 0
