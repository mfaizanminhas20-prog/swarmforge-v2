"""
SWARMFORGE Python SDK
=====================
Drop-in client for connecting external multi-agent frameworks
(LangGraph, CrewAI, AutoGen, or custom Python workers) to SWARMFORGE.
"""

from __future__ import annotations

from typing import Any, Callable, Dict, List, Optional
import httpx


class SwarmClient:
    """Lightweight HTTP client for SWARMFORGE orchestration."""

    def __init__(
        self,
        base_url: str = "http://localhost:8000",
        api_key: Optional[str] = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.headers = {"Content-Type": "application/json"}
        if api_key:
            self.headers["X-API-Key"] = api_key

    def register_agent(
        self,
        agent_id: str,
        name: str,
        skills: List[str],
        endpoint_url: str,
        speed: float = 1.0,
        cost_per_unit: float = 2.0,
    ) -> Dict[str, Any]:
        """Register an external HTTP webhook agent with SWARMFORGE."""
        payload = {
            "id": agent_id,
            "name": name,
            "skills": skills,
            "endpoint_url": endpoint_url,
            "speed": speed,
            "cost_per_unit": cost_per_unit,
        }
        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                f"{self.base_url}/agents/register",
                json=payload,
                headers=self.headers,
            )
            resp.raise_for_status()
            return resp.json()

    def create_and_start_mission(
        self,
        mission: str,
        use_gemini: bool = True,
        use_remote_agents: bool = True,
    ) -> Dict[str, Any]:
        """Plan and immediately launch a mission."""
        with httpx.Client(timeout=30.0) as client:
            plan = client.post(
                f"{self.base_url}/mission",
                json={
                    "mission": mission,
                    "fixture": "demo_wide",
                    "use_gemini": use_gemini,
                    "use_remote_agents": use_remote_agents,
                },
                headers=self.headers,
            )
            plan.raise_for_status()
            start = client.post(
                f"{self.base_url}/mission/start",
                headers=self.headers,
            )
            start.raise_for_status()
            return {"plan": plan.json(), "start": start.json()}

    def get_state(self) -> Dict[str, Any]:
        with httpx.Client(timeout=10.0) as client:
            resp = client.get(f"{self.base_url}/state", headers=self.headers)
            resp.raise_for_status()
            return resp.json()
