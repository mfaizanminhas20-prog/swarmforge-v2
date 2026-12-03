"""
FastAPI application for SWARMFORGE mission orchestration.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Literal, Optional, Union
import uuid

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from app import db
from app.algorithms.annealing import SimulatedAnnealingScheduler
from app.algorithms.cpm import CPM
from app.algorithms.fcfs import FCFSScheduler
from app.algorithms.heft import HEFTScheduler
from app.algorithms.models import Agent, Schedule, Task
from app.algorithms.pareto import compute_pareto_frontier
from app.algorithms.scheduler import GreedyScheduler
from app.algorithms.stress_test import run_chaos_stress_test
from app.decomposer import decompose, decompose_mission
from app.events import ConnectionManager
from app.exceptions import Conflict, NotFound, ValidationError
from app.executor import Engine
from app.state import MissionState, SimClock

# Load environment configuration
load_dotenv()

logger = logging.getLogger("swarmforge")
logging.basicConfig(level=logging.INFO)

FIXTURES_DIR = Path(__file__).resolve().parent.parent / "fixtures"

# ---------------------------------------------------------------------------
# FastAPI Initialization & CORS
# ---------------------------------------------------------------------------

app = FastAPI(
    title="SWARMFORGE API",
    description="Dynamic Multi-Agent Task Allocation, Scheduling & Failure-Recovery System",
    version="1.0.0",
)

# CORS configuration: default to "*" per repo invariants
cors_env = os.getenv("CORS_ORIGINS", "*")
if cors_env.strip() == "*":
    allow_origins = ["*"]
else:
    allow_origins = [o.strip() for o in cors_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


_key_rate_windows: Dict[str, List[float]] = defaultdict(list)


@app.middleware("http")
async def api_key_middleware(request: Request, call_next: Any) -> Any:
    """
    Optional X-API-Key + Rate-Limit & Quota enforcement when SWARM_REQUIRE_AUTH=true.
    """
    if os.getenv("SWARM_REQUIRE_AUTH", "false").lower() == "true":
        protected_prefixes = ("/mission", "/event", "/agents/register")
        if request.url.path.startswith(protected_prefixes):
            token = request.headers.get("X-API-Key")
            key_info = db.get_and_increment_key_usage(token)
            if not key_info:
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Missing or invalid X-API-Key header"},
                )
            if key_info["usage_count"] >= key_info["monthly_quota"]:
                return JSONResponse(
                    status_code=402,
                    content={"detail": f"Monthly quota ({key_info['monthly_quota']}) exceeded for {key_info['plan_tier']} plan"},
                )
            now = time.monotonic()
            win = [t for t in _key_rate_windows[key_info["id"]] if now - t < 60.0]
            if len(win) >= key_info["rate_limit_rpm"]:
                return JSONResponse(
                    status_code=429,
                    content={"detail": f"Rate limit ({key_info['rate_limit_rpm']} rpm) exceeded"},
                )
            win.append(now)
            _key_rate_windows[key_info["id"]] = win
    return await call_next(request)

# ---------------------------------------------------------------------------
# Global State & Connection Manager
# ---------------------------------------------------------------------------

manager = ConnectionManager()
current_engine: Optional[Engine] = None
task_start_times: Dict[str, float] = {}
task_end_times: Dict[str, float] = {}
db.init_db()


async def on_engine_event(event: Dict[str, Any]) -> None:
    """Subscriber for engine events: updates task execution times and broadcasts to WebSockets."""
    ev_type = event.get("type")
    t_val = event.get("t")
    tid = event.get("task_id")

    if ev_type == "task_started" and tid is not None:
        if t_val is not None:
            task_start_times[tid] = float(t_val)
        if current_engine and tid in current_engine.state.tasks:
            task = current_engine.state.tasks[tid]
            if t_val is not None:
                setattr(task, "start_t", float(t_val))
            setattr(task, "agent_id", event.get("agent_id"))
    elif ev_type == "task_done" and tid is not None:
        if t_val is not None:
            task_end_times[tid] = float(t_val)
        if current_engine and tid in current_engine.state.tasks:
            task = current_engine.state.tasks[tid]
            if t_val is not None:
                setattr(task, "end_t", float(t_val))
            if event.get("output"):
                setattr(task, "output", event.get("output"))
            aid = event.get("agent_id")
            if aid and aid in current_engine.state.agents:
                ag = current_engine.state.agents[aid]
                dur = max(0.0, float(t_val or 0.0) - float(task_start_times.get(tid, 0.0)))
                db.record_agent_metric(
                    agent_id=aid,
                    agent_name=ag.name,
                    success=True,
                    duration=dur,
                    cost=dur * ag.cost_per_unit,
                )
    elif ev_type == "task_failed" and tid is not None and current_engine is not None:
        aid = event.get("agent_id")
        if aid and aid in current_engine.state.agents:
            ag = current_engine.state.agents[aid]
            db.record_agent_metric(
                agent_id=aid,
                agent_name=ag.name,
                success=False,
                duration=0.0,
                cost=float(event.get("wasted_cost", 0.0)),
            )
    elif ev_type in ("mission_done", "mission_failed") and current_engine is not None:
        st = current_engine.state
        db.save_mission(
            {
                "mission_id": st.mission_id,
                "mission": st.mission,
                "status": "done" if ev_type == "mission_done" else "failed",
                "total_time": round(float(event.get("t", current_engine.clock.now())), 2),
                "actual_cost": round(float(event.get("actual_cost", st.actual_cost)), 2),
                "wasted_cost": round(float(event.get("wasted_cost", st.wasted_cost)), 2),
                "failures_recovered": int(event.get("failures_recovered", st.failures_recovered)),
                "tasks_total": len(st.tasks),
                "source": getattr(current_engine, "fixture_name", "unknown"),
                "workspace": getattr(current_engine, "workspace_id", "default"),
            }
        )
        # Fire registered completion webhooks asynchronously
        ws_id = getattr(current_engine, "workspace_id", "default")
        hooks = db.list_webhooks(ws_id)
        if hooks:
            import httpx

            summary_text = (
                f"[SWARMFORGE] Mission '{st.mission}' {st.status.upper()} "
                f"in {round(float(event.get('t', current_engine.clock.now())), 2)}s "
                f"(${round(float(event.get('actual_cost', st.actual_cost)), 2)})"
            )

            async def _notify_hooks() -> None:
                async with httpx.AsyncClient(timeout=8.0) as client:
                    for h in hooks:
                        try:
                            await client.post(
                                h["url"],
                                json={
                                    "text": summary_text,
                                    "content": summary_text,
                                    "event": ev_type,
                                    "mission_id": st.mission_id,
                                    "mission": st.mission,
                                    "status": st.status,
                                    "total_time": round(float(event.get("t", current_engine.clock.now())), 2),
                                    "actual_cost": round(float(event.get("actual_cost", st.actual_cost)), 2),
                                },
                            )
                        except Exception:
                            pass

            asyncio.create_task(_notify_hooks())

    await manager.broadcast(event)


def get_snapshot(engine: Optional[Engine]) -> Dict[str, Any]:
    """
    Generate the full snapshot representing current mission execution state.
    Used by GET /state and sent on WebSocket connection.
    """
    if engine is None:
        return {
            "type": "snapshot",
            "mission": None,
            "status": "idle",
            "failed_reason": None,
            "t": 0.0,
            "sim_time": 0.0,
            "seq": 0,
            "last_seq": 0,
            "agents": [],
            "tasks": [],
            "current_schedule": None,
            "critical_path": [],
            "cpm_details": {},
            "events": [],
            "event_log": [],
        }

    t = round(engine.clock.now(), 2)
    last_seq = engine._seq - 1 if engine._seq > 1 else 0

    # Build agent list
    agents: List[Dict[str, Any]] = []
    for aid, agent in engine.state.agents.items():
        st = "dead" if aid in engine.state.dead else engine.agent_status.get(aid, "idle")
        agents.append(
            {
                "id": agent.id,
                "name": agent.name,
                "skills": list(agent.skills),
                "speed": agent.speed,
                "cost_per_unit": agent.cost_per_unit,
                "status": st,
                "current_task": agent.current_task,
                "tasks_done": engine.tasks_done.get(aid, 0),
                "endpoint_url": getattr(agent, "endpoint_url", None),
            }
        )

    # Build task assignment lookup
    asgn_map: Dict[str, Any] = {}
    if engine.state.current_schedule and hasattr(engine.state.current_schedule, "assignments"):
        for asgn in engine.state.current_schedule.assignments:
            asgn_map[asgn.task_id] = asgn

    # Build task list
    tasks: List[Dict[str, Any]] = []
    for tid, task in engine.state.tasks.items():
        asgn = asgn_map.get(tid)
        assigned_agent = (
            engine.state.running.get(tid)
            or getattr(task, "agent_id", None)
            or (asgn.agent_id if asgn else None)
        )
        start_t = (
            task_start_times.get(tid)
            or getattr(task, "start_t", None)
            or (asgn.start_time if asgn else None)
        )
        end_t = (
            task_end_times.get(tid)
            or getattr(task, "end_t", None)
            or (asgn.end_time if asgn else None)
        )

        tasks.append(
            {
                "id": task.id,
                "name": task.name,
                "required_skill": task.required_skill,
                "deps": list(task.deps),
                "priority": task.priority,
                "status": task.status,
                "agent_id": assigned_agent,
                "start_t": start_t,
                "end_t": end_t,
                "output": getattr(task, "output", None),
                "dependency_outputs": getattr(task, "dependency_outputs", {}),
            }
        )

    # Compute CPM critical path & details
    tasks_list = list(engine.state.tasks.values())
    if tasks_list:
        try:
            cpm = CPM(tasks_list)
            critical_path = cpm.compute_critical_path()
            cpm_details = cpm.get_details()
        except Exception:
            critical_path = []
            cpm_details = {}
    else:
        critical_path = []
        cpm_details = {}

    recent_events = engine.state.event_log[-200:]

    return {
        "type": "snapshot",
        "mission": engine.state.mission,
        "status": engine.state.status,
        "paused": getattr(engine, "_paused", False),
        "failed_reason": engine.state.failed_reason,
        "t": t,
        "sim_time": t,
        "seq": last_seq,
        "last_seq": last_seq,
        "agents": agents,
        "tasks": tasks,
        "current_schedule": (
            engine.state.current_schedule.to_dict()
            if engine.state.current_schedule and hasattr(engine.state.current_schedule, "to_dict")
            else engine.state.current_schedule
        ),
        "critical_path": critical_path,
        "cpm_details": cpm_details,
        "events": recent_events,
        "event_log": recent_events,
    }


def _load_fixture_json(filename: str) -> Any:
    file_path = FIXTURES_DIR / filename
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail=f"Fixture file '{filename}' not found")
    with open(file_path, "r", encoding="utf-8") as f:
        return json.load(f)


# ---------------------------------------------------------------------------
# Request Models
# ---------------------------------------------------------------------------


class MissionCreateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    mission: Optional[str] = None
    fixture: Optional[Literal["demo_wide", "rest_api"]] = None
    use_gemini: bool = False
    use_remote_agents: bool = False
    workspace: str = "default"
    template_id: Optional[str] = None
    max_mission_cost: Optional[float] = None


class TemplateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)
    mission: str
    tasks: List[Dict[str, Any]]
    workspace: str = "default"


class ScheduleRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)
    mission: str
    interval_minutes: int = Field(default=60, ge=1, le=10080)
    workspace: str = "default"


class WorkspaceRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)


class WebhookRequest(BaseModel):
    url: str
    workspace: str = "default"


class RemoteAgentRequest(BaseModel):
    id: str
    name: str
    skills: List[str]
    endpoint_url: str
    speed: float = Field(default=1.0, ge=0.2, le=5.0)
    cost_per_unit: float = Field(default=2.0, ge=0.1, le=50.0)


class ApiKeyRequest(BaseModel):
    label: str = Field(default="External Integration", min_length=1, max_length=64)
    plan_tier: Literal["starter", "pro", "agency"] = "pro"
    workspace: str = "default"


class EventRequestBody(BaseModel):
    model_config = ConfigDict(extra="allow")

    type: Literal["agent_failure", "budget_cut", "task_added"]
    agent_id: Optional[str] = None
    new_budget: Optional[float] = None
    task: Optional[Union[Dict[str, Any], Task]] = None


class SpeedRequestBody(BaseModel):
    multiplier: float = Field(..., ge=0.25, le=4.0)


# ---------------------------------------------------------------------------
# REST Routes
# ---------------------------------------------------------------------------


@app.post("/mission")
async def create_mission(req: MissionCreateRequest) -> Dict[str, Any]:
    """
    Create and initialize a new mission.
    Cleanly cancels any previously active mission's workers.
    """
    global current_engine, task_start_times, task_end_times

    # Cleanly cancel prior mission execution if active
    if current_engine is not None:
        await current_engine.finish()
        current_engine = None

    task_start_times.clear()
    task_end_times.clear()

    if req.template_id:
        tpl = db.get_template(req.template_id)
        if not tpl:
            raise HTTPException(status_code=404, detail="Template not found")
        agents_data = _load_fixture_json("agents_default.json")
        agents_list = agents_data if isinstance(agents_data, list) else agents_data.get("agents", [])
        agents_dict = {a["id"]: Agent.from_dict(a) for a in agents_list}
        tasks_dict = {}
        for td in tpl["tasks"]:
            t_obj = Task.from_dict(td)
            if td.get("requires_approval"):
                setattr(t_obj, "requires_approval", True)
            tasks_dict[t_obj.id] = t_obj
        mission_name = req.mission or tpl["mission"]
        source = f"template:{tpl['name']}"
    elif req.use_gemini:
        if req.fixture == "rest_api":
            agents_data = _load_fixture_json("rest_api.json")["agents"]
            agents_dict = {a["id"]: Agent.from_dict(a) for a in agents_data}
            mission_name = req.mission or "Build and validate a secure REST API"
        else:
            agents_data = _load_fixture_json("agents_default.json")
            agents_list = agents_data if isinstance(agents_data, list) else agents_data.get("agents", [])
            agents_dict = {a["id"]: Agent.from_dict(a) for a in agents_list}
            mission_name = req.mission or "Build and launch a SaaS MVP"

        tasks, dynamic_agents, source = await decompose_mission(
            mission=mission_name,
            fallback_agents=list(agents_dict.values()),
        )
        agents_dict = {a.id: a for a in dynamic_agents}
        if req.use_remote_agents:
            for ra in db.list_remote_agents():
                ag = Agent.from_dict(
                    {
                        "id": ra["id"],
                        "name": ra["name"],
                        "skills": ra["skills"],
                        "speed": ra["speed"],
                        "cost_per_unit": ra["cost_per_unit"],
                        "available": True,
                        "current_task": None,
                    }
                )
                setattr(ag, "endpoint_url", ra["endpoint_url"])
                agents_dict[ag.id] = ag
        tasks_dict = {t.id: t for t in tasks}
    else:
        if req.fixture is None:
            raise HTTPException(
                status_code=422,
                detail="fixture must be specified when use_gemini is false",
            )

        # Load fixture data
        if req.fixture == "rest_api":
            data = _load_fixture_json("rest_api.json")
            tasks_dict = {t["id"]: Task.from_dict(t) for t in data["tasks"]}
            agents_dict = {a["id"]: Agent.from_dict(a) for a in data["agents"]}
            mission_name = req.mission or data.get("mission", "Build and validate a secure REST API")
            source = "rest_api"
        elif req.fixture == "demo_wide":
            data = _load_fixture_json("demo_wide.json")
            agents_data = _load_fixture_json("agents_default.json")
            tasks_dict = {t["id"]: Task.from_dict(t) for t in data["tasks"]}
            agents_list = agents_data if isinstance(agents_data, list) else agents_data.get("agents", [])
            agents_dict = {a["id"]: Agent.from_dict(a) for a in agents_list}
            mission_name = req.mission or data.get("mission", "Build and launch a SaaS MVP")
            source = "demo_wide"
        else:
            raise HTTPException(status_code=422, detail=f"Unsupported fixture: {req.fixture}")

    mission_id = f"mission-{uuid.uuid4().hex[:6]}"
    state = MissionState(
        mission_id=mission_id,
        mission=mission_name,
        tasks=tasks_dict,
        agents=agents_dict,
    )
    engine = Engine(state=state)
    engine.fixture_name = source
    engine.max_mission_cost = req.max_mission_cost
    setattr(engine, "workspace_id", req.workspace or "default")
    engine.add_event_listener(on_engine_event)

    schedule = await engine.create_initial_plan()
    tasks_list = list(state.tasks.values())
    cpm = CPM(tasks_list)
    critical_path = cpm.compute_critical_path()
    cpm_details = cpm.get_details()

    current_engine = engine

    return {
        "mission_id": mission_id,
        "mission": mission_name,
        "tasks": [t.to_dict() for t in state.tasks.values()],
        "agents": [a.to_dict() for a in state.agents.values()],
        "schedule": schedule.to_dict(),
        "critical_path": critical_path,
        "cpm_details": cpm_details,
        "makespan": schedule.makespan,
        "total_cost": schedule.total_cost,
        "source": source,
    }


@app.post("/mission/start")
async def start_mission() -> Dict[str, Any]:
    """Start execution of the current mission."""
    global current_engine
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No mission found")

    if current_engine.state.status == "running":
        raise HTTPException(status_code=409, detail="Mission is already running")

    if current_engine.state.status in ("done", "failed"):
        raise HTTPException(
            status_code=409,
            detail=f"Cannot start mission in '{current_engine.state.status}' state",
        )

    await current_engine.start()
    return {
        "status": "running",
        "mission_id": current_engine.state.mission_id,
        "message": "Mission started",
    }


@app.post("/mission/pause")
async def pause_mission() -> Dict[str, Any]:
    """Pause running mission workers."""
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No mission found")
    await current_engine.pause()
    return {"status": "paused", "paused": True}


@app.post("/mission/resume")
async def resume_mission() -> Dict[str, Any]:
    """Resume paused mission workers."""
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No mission found")
    await current_engine.resume()
    return {"status": "running", "paused": False}


@app.post("/mission/step")
async def step_mission() -> Dict[str, Any]:
    """Advance paused mission by a single simulation tick."""
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No mission found")
    await current_engine.step_once()
    return {"status": "stepped", "t": round(current_engine.clock.now(), 2)}


@app.get("/history")
async def get_history(workspace: Optional[str] = Query(default=None)) -> Dict[str, Any]:
    """Return list of completed/failed mission runs from SQLite."""
    return {"runs": db.list_missions(limit=30, workspace=workspace)}


@app.get("/workspaces")
async def get_workspaces() -> Dict[str, Any]:
    return {"workspaces": db.list_workspaces()}


@app.post("/workspaces")
async def add_workspace(req: WorkspaceRequest) -> Dict[str, Any]:
    return {"workspace": db.create_workspace(req.name.strip())}


@app.get("/webhooks")
async def get_webhooks(workspace: str = Query(default="default")) -> Dict[str, Any]:
    return {"webhooks": db.list_webhooks(workspace)}


@app.post("/webhooks")
async def register_webhook(req: WebhookRequest) -> Dict[str, Any]:
    return {"webhook": db.add_webhook(req.url.strip(), req.workspace)}


@app.delete("/webhooks/{wh_id}")
async def remove_webhook(wh_id: str) -> Dict[str, Any]:
    if not db.delete_webhook(wh_id):
        raise HTTPException(status_code=404, detail="Webhook not found")
    return {"status": "deleted", "id": wh_id}


@app.post("/webhooks/test")
async def test_webhook(req: WebhookRequest) -> Dict[str, Any]:
    """Send a test payload to verify Slack/Discord/n8n/Zapier connectivity."""
    import httpx

    msg = "[SWARMFORGE] Test notification — webhook connected successfully."
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.post(
                req.url.strip(),
                json={
                    "text": msg,
                    "content": msg,
                    "event": "webhook_test",
                    "workspace": req.workspace,
                },
            )
            return {"ok": resp.status_code < 400, "status_code": resp.status_code}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Webhook unreachable: {exc}")


@app.post("/tasks/{task_id}/approve")
async def approve_task_endpoint(task_id: str) -> Dict[str, Any]:
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No active mission")
    await current_engine.approve_task(task_id, approved=True)
    return {"status": "approved", "task_id": task_id}


@app.post("/tasks/{task_id}/reject")
async def reject_task_endpoint(task_id: str) -> Dict[str, Any]:
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No active mission")
    await current_engine.approve_task(task_id, approved=False)
    return {"status": "rejected", "task_id": task_id}


@app.post("/tasks/{task_id}/toggle-approval")
async def toggle_task_approval(task_id: str) -> Dict[str, Any]:
    if current_engine is None or task_id not in current_engine.state.tasks:
        raise HTTPException(status_code=404, detail="Task not found")
    task = current_engine.state.tasks[task_id]
    new_val = not bool(getattr(task, "requires_approval", False))
    setattr(task, "requires_approval", new_val)
    return {"task_id": task_id, "requires_approval": new_val}


@app.get("/templates")
async def get_templates(workspace: str = Query(default="default")) -> Dict[str, Any]:
    return {"templates": db.list_templates(workspace)}


@app.post("/templates")
async def create_template(req: TemplateRequest) -> Dict[str, Any]:
    return {
        "template": db.save_template(
            name=req.name.strip(),
            mission=req.mission,
            tasks=req.tasks,
            workspace=req.workspace,
        )
    }


@app.delete("/templates/{tpl_id}")
async def remove_template(tpl_id: str) -> Dict[str, Any]:
    if not db.delete_template(tpl_id):
        raise HTTPException(status_code=404, detail="Template not found")
    return {"status": "deleted", "id": tpl_id}


@app.get("/schedules")
async def get_schedules(workspace: str = Query(default="default")) -> Dict[str, Any]:
    return {"schedules": db.list_schedules(workspace)}


@app.post("/schedules")
async def add_schedule(req: ScheduleRequest) -> Dict[str, Any]:
    return {
        "schedule": db.create_schedule(
            name=req.name.strip(),
            mission=req.mission,
            interval_minutes=req.interval_minutes,
            workspace=req.workspace,
        )
    }


@app.delete("/schedules/{sched_id}")
async def remove_schedule(sched_id: str) -> Dict[str, Any]:
    if not db.delete_schedule(sched_id):
        raise HTTPException(status_code=404, detail="Schedule not found")
    return {"status": "deleted", "id": sched_id}


async def _cron_scheduler_loop() -> None:
    """Zero-cost background scheduler that triggers due recurring missions."""
    from datetime import datetime, timezone

    while True:
        await asyncio.sleep(30.0)
        try:
            if current_engine is not None and current_engine.state.status == "running":
                continue
            now = datetime.now(timezone.utc)
            for sch in db.list_schedules():
                if not sch.get("enabled"):
                    continue
                due = False
                if not sch.get("last_run_at"):
                    due = True
                else:
                    last = datetime.fromisoformat(sch["last_run_at"])
                    if (now - last).total_seconds() >= sch["interval_minutes"] * 60:
                        due = True
                if due:
                    db.mark_schedule_ran(sch["id"])
                    await create_mission(
                        MissionCreateRequest(
                            mission=sch["mission"],
                            fixture="demo_wide",
                            use_gemini=True,
                            workspace=sch["workspace"],
                        )
                    )
                    await start_mission()
                    break
        except Exception as exc:
            logger.debug("Cron loop tick error: %s", exc)


@app.on_event("startup")
async def _start_background_cron() -> None:
    asyncio.create_task(_cron_scheduler_loop())


@app.post("/agents/register")
async def register_agent(req: RemoteAgentRequest) -> Dict[str, Any]:
    """Register an external HTTP/Webhook worker agent (LangGraph, CrewAI, custom)."""
    saved = db.register_remote_agent(req.model_dump())
    return {"status": "registered", "agent": saved}


@app.get("/agents/registered")
async def get_registered_agents() -> Dict[str, Any]:
    """List all registered remote webhook agents."""
    return {"agents": db.list_remote_agents()}


@app.delete("/agents/registered/{agent_id}")
async def remove_registered_agent(agent_id: str) -> Dict[str, Any]:
    """Unregister a remote webhook agent."""
    deleted = db.delete_remote_agent(agent_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Agent '{agent_id}' not found")
    return {"status": "deleted", "agent_id": agent_id}


@app.post("/keys")
async def generate_api_key(req: ApiKeyRequest) -> Dict[str, Any]:
    """Generate a new tiered workspace API key for external SDK / webhook integrations."""
    key_obj = db.create_api_key(req.label, plan_tier=req.plan_tier, workspace=req.workspace)
    return {"status": "created", "key": key_obj}


@app.get("/agents/leaderboard")
async def agent_leaderboard() -> Dict[str, Any]:
    """Return historical agent reliability, latency, and cost leaderboard."""
    return {"agents": db.list_agent_leaderboard()}


@app.get("/keys")
async def get_api_keys() -> Dict[str, Any]:
    """List workspace API keys (masked)."""
    return {"keys": db.list_api_keys()}


@app.delete("/keys/{key_id}")
async def revoke_api_key(key_id: str) -> Dict[str, Any]:
    """Revoke an API key."""
    if not db.delete_api_key(key_id):
        raise HTTPException(status_code=404, detail="API key not found")
    return {"status": "revoked", "id": key_id}


@app.post("/agents/{agent_id}/heartbeat")
async def agent_heartbeat(agent_id: str) -> Dict[str, Any]:
    """Receive live heartbeat from a remote webhook worker."""
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No active mission")
    current_engine.record_heartbeat(agent_id)
    return {"status": "ok", "agent_id": agent_id}


@app.get("/compare/pareto")
async def compare_pareto(
    fixture: Optional[str] = Query(default="demo_wide"),
) -> Dict[str, Any]:
    """Return the multi-objective Time vs. Cost Pareto frontier."""
    target = fixture or "demo_wide"
    if target == "rest_api":
        data = _load_fixture_json("rest_api.json")
        init_tasks = [Task.from_dict(t) for t in data["tasks"]]
        init_agents = [Agent.from_dict(a) for a in data["agents"]]
    else:
        data = _load_fixture_json("demo_wide.json")
        agents_data = _load_fixture_json("agents_default.json")
        init_tasks = [Task.from_dict(t) for t in data["tasks"]]
        agents_list = (
            agents_data if isinstance(agents_data, list) else agents_data.get("agents", [])
        )
        init_agents = [Agent.from_dict(a) for a in agents_list]

    return {
        "fixture": target,
        **compute_pareto_frontier(init_tasks, init_agents),
    }


@app.post("/benchmark/stress-test")
async def benchmark_stress_test(
    runs: int = Query(default=25, ge=5, le=100),
) -> Dict[str, Any]:
    """Run randomized DAG chaos failure-recovery stress test."""
    return run_chaos_stress_test(num_runs=runs)


@app.post("/event")
async def post_event(req: EventRequestBody) -> Dict[str, Any]:
    """Submit a dynamic runtime event (agent_failure, budget_cut, task_added)."""
    global current_engine
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No active mission")

    payload = req.model_dump(exclude_unset=False)
    try:
        await current_engine.handle_event(payload)
    except NotFound as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Conflict as e:
        raise HTTPException(status_code=409, detail=str(e))
    except (ValidationError, ValueError) as e:
        raise HTTPException(status_code=422, detail=str(e))

    return {"status": "ok", "event": payload}


@app.post("/speed")
async def set_speed(body: SpeedRequestBody) -> Dict[str, Any]:
    """Update execution speed multiplier between 0.25 and 4.0."""
    global current_engine
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No active mission")

    try:
        await current_engine.set_speed(body.multiplier)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    return {"multiplier": body.multiplier, "status": "ok"}


@app.get("/state")
async def get_state() -> Dict[str, Any]:
    """Return complete state snapshot."""
    return get_snapshot(current_engine)


@app.get("/report")
async def get_report() -> Dict[str, Any]:
    """Return final mission report."""
    global current_engine
    if current_engine is None:
        raise HTTPException(status_code=404, detail="No mission exists")

    state = current_engine.state
    total_time = round(current_engine.clock.now(), 2)
    actual_cost = round(state.actual_cost, 2)
    wasted_cost = round(state.wasted_cost, 2)
    tasks_completed = len(state.done)
    tasks_total = len(state.tasks)

    return {
        "mission_id": state.mission_id,
        "mission": state.mission,
        "status": state.status,
        "total_time": total_time,
        "total_cost": actual_cost,
        "actual_cost": actual_cost,
        "wasted_cost": wasted_cost,
        "tasks_completed": tasks_completed,
        "tasks_done": tasks_completed,
        "tasks_total": tasks_total,
        "failures_recovered": state.failures_recovered,
        "failed_reason": state.failed_reason,
        "event_log": list(state.event_log),
    }


@app.get("/")
async def root() -> Dict[str, str]:
    """Friendly root endpoint pointing to API docs and React dashboard."""
    return {
        "service": "SWARMFORGE API",
        "status": "ok",
        "docs": "http://localhost:8000/docs",
        "frontend": "http://localhost:5173",
        "websocket": "ws://localhost:8000/ws",
    }


@app.get("/health")
async def health() -> Dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok"}


@app.get("/compare")
async def compare(
    fixture: Optional[str] = Query(default="demo_wide"),
) -> Dict[str, Any]:
    """
    Compare greedy algorithm metrics against FCFS baseline.
    Accepts ?fixture=demo_wide when no mission is active yet (per AGENTS.md invariant).
    When a mission is active, compares schedules using the mission's initial tasks
    and full initial roster (unaffected by later agent kills).
    """
    global current_engine

    if current_engine is not None and getattr(current_engine.state, "initial_tasks", None):
        target_fixture = getattr(current_engine, "fixture_name", "mission")
        init_tasks = [Task.from_dict(t.to_dict()) for t in current_engine.state.initial_tasks]
        init_agents = [
            Agent(
                id=a.id,
                name=a.name,
                skills=list(a.skills),
                speed=a.speed,
                cost_per_unit=a.cost_per_unit,
                available=True,
                current_task=None,
            )
            for a in current_engine.state.initial_agents
        ]
    else:
        target_fixture = fixture or "demo_wide"
        if target_fixture == "rest_api":
            data = _load_fixture_json("rest_api.json")
            init_tasks = [Task.from_dict(t) for t in data["tasks"]]
            init_agents = [Agent.from_dict(a) for a in data["agents"]]
        elif target_fixture == "demo_wide":
            data = _load_fixture_json("demo_wide.json")
            agents_data = _load_fixture_json("agents_default.json")
            init_tasks = [Task.from_dict(t) for t in data["tasks"]]
            agents_list = (
                agents_data if isinstance(agents_data, list) else agents_data.get("agents", [])
            )
            init_agents = [Agent.from_dict(a) for a in agents_list]
        else:
            raise HTTPException(status_code=404, detail=f"Fixture {target_fixture} not found")

    # Run GreedyScheduler
    greedy_scheduler = GreedyScheduler()
    greedy_tasks = [Task.from_dict(t.to_dict()) for t in init_tasks]
    greedy_agents = [Agent.from_dict(a.to_dict()) for a in init_agents]
    greedy_sched = greedy_scheduler.greedy_schedule(greedy_tasks, greedy_agents)

    # Run FCFSScheduler
    fcfs_scheduler = FCFSScheduler()
    fcfs_tasks = [Task.from_dict(t.to_dict()) for t in init_tasks]
    fcfs_agents = [Agent.from_dict(a.to_dict()) for a in init_agents]
    fcfs_sched = fcfs_scheduler.greedy_schedule(fcfs_tasks, fcfs_agents)

    # Run HEFTScheduler
    heft_scheduler = HEFTScheduler()
    heft_tasks = [Task.from_dict(t.to_dict()) for t in init_tasks]
    heft_agents = [Agent.from_dict(a.to_dict()) for a in init_agents]
    heft_sched = heft_scheduler.greedy_schedule(heft_tasks, heft_agents)

    # Run SimulatedAnnealingScheduler
    sa_scheduler = SimulatedAnnealingScheduler()
    sa_tasks = [Task.from_dict(t.to_dict()) for t in init_tasks]
    sa_agents = [Agent.from_dict(a.to_dict()) for a in init_agents]
    sa_sched = sa_scheduler.greedy_schedule(sa_tasks, sa_agents)

    time_pct = (
        round((fcfs_sched.makespan - greedy_sched.makespan) / fcfs_sched.makespan * 100, 2)
        if fcfs_sched.makespan > 0
        else 0.0
    )
    cost_pct = (
        round((fcfs_sched.total_cost - greedy_sched.total_cost) / fcfs_sched.total_cost * 100, 2)
        if fcfs_sched.total_cost > 0
        else 0.0
    )
    heft_time_pct = (
        round((fcfs_sched.makespan - heft_sched.makespan) / fcfs_sched.makespan * 100, 2)
        if fcfs_sched.makespan > 0
        else 0.0
    )
    heft_cost_pct = (
        round((fcfs_sched.total_cost - heft_sched.total_cost) / fcfs_sched.total_cost * 100, 2)
        if fcfs_sched.total_cost > 0
        else 0.0
    )
    sa_time_pct = (
        round((fcfs_sched.makespan - sa_sched.makespan) / fcfs_sched.makespan * 100, 2)
        if fcfs_sched.makespan > 0
        else 0.0
    )
    sa_cost_pct = (
        round((fcfs_sched.total_cost - sa_sched.total_cost) / fcfs_sched.total_cost * 100, 2)
        if fcfs_sched.total_cost > 0
        else 0.0
    )

    return {
        "fixture": target_fixture,
        "greedy": {
            "makespan": greedy_sched.makespan,
            "total_cost": greedy_sched.total_cost,
            "assignments": [a.to_dict() for a in greedy_sched.assignments],
        },
        "fcfs": {
            "makespan": fcfs_sched.makespan,
            "total_cost": fcfs_sched.total_cost,
            "assignments": [a.to_dict() for a in fcfs_sched.assignments],
        },
        "heft": {
            "makespan": heft_sched.makespan,
            "total_cost": heft_sched.total_cost,
            "assignments": [a.to_dict() for a in heft_sched.assignments],
        },
        "annealing": {
            "makespan": sa_sched.makespan,
            "total_cost": sa_sched.total_cost,
            "assignments": [a.to_dict() for a in sa_sched.assignments],
        },
        "improvement": {
            "time_pct": time_pct,
            "cost_pct": cost_pct,
        },
        "heft_improvement": {
            "time_pct": heft_time_pct,
            "cost_pct": heft_cost_pct,
        },
        "annealing_improvement": {
            "time_pct": sa_time_pct,
            "cost_pct": sa_cost_pct,
        },
    }


# ---------------------------------------------------------------------------
# WebSocket Endpoint
# ---------------------------------------------------------------------------


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """
    WebSocket endpoint for real-time mission telemetry.
    Sends full snapshot on connect, then streams every engine event.
    """
    await manager.connect(websocket)
    snapshot = get_snapshot(current_engine)
    await websocket.send_json(snapshot)

    try:
        while True:
            # Keep socket alive and await incoming ping/text or disconnect
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception:
        manager.disconnect(websocket)
