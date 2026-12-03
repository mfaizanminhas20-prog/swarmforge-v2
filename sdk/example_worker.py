"""
Example External Webhook Agent Worker (FastAPI)
===============================================
Run this on port 9001 and register it in SWARMFORGE's Integrations tab
(endpoint: http://localhost:9001/execute) to watch SWARMFORGE dispatch real
HTTP tasks to an external agent!

Run:
    uvicorn sdk.example_worker:app --port 9001
"""

from fastapi import FastAPI
from pydantic import BaseModel
from typing import Any, Dict

app = FastAPI(title="External SWARMFORGE Worker")


class TaskDispatch(BaseModel):
    mission_id: str
    mission: str
    task: Dict[str, Any]
    agent_id: str


@app.post("/execute")
async def execute_task(req: TaskDispatch) -> Dict[str, Any]:
    task_name = req.task.get("name", "task")
    skill = req.task.get("required_skill", "general")
    return {
        "status": "completed",
        "output": f"[External Worker {req.agent_id}] Executed '{task_name}' using {skill}",
    }
