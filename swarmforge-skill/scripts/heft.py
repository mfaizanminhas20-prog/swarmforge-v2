"""
SWARMFORGE HEFT Scheduler
=========================
Heterogeneous Earliest Finish Time (HEFT) list-scheduling algorithm:
  1. Compute upward rank (rank_u) in reverse topological order using
     average execution time across eligible agents.
  2. Sort tasks by decreasing upward rank (respecting dependencies).
  3. Assign each task to the eligible available agent that achieves the
     earliest finish time (EFT), breaking ties by lowest cost_per_unit.
"""

from __future__ import annotations

from typing import Dict, List, Optional, Set

from .graph import DAG
from .models import Agent, Schedule, ScheduledTask, Task


class HEFTScheduler:
    """Heterogeneous Earliest Finish Time (HEFT) scheduler."""

    def greedy_schedule(
        self,
        tasks: List[Task],
        agents: List[Agent],
        dag: Optional[DAG] = None,
    ) -> Schedule:
        """Compute a schedule using HEFT upward-rank + earliest-finish-time."""
        if not agents or not tasks:
            return Schedule(assignments=[], makespan=0.0, total_cost=0.0)

        task_map: Dict[str, Task] = {t.id: t for t in tasks}
        dag_obj = dag or DAG(tasks)
        topo_order = dag_obj.topological_sort()

        successors: Dict[str, List[str]] = {t.id: [] for t in tasks}
        for t in tasks:
            for dep in (t.deps or []):
                if dep in successors:
                    successors[dep].append(t.id)

        # Average execution cost across eligible agents for upward rank
        avg_cost: Dict[str, float] = {}
        for t in tasks:
            eligible = [
                a
                for a in agents
                if a.available and (not t.required_skill or t.required_skill in (a.skills or []))
            ]
            if eligible:
                avg_cost[t.id] = sum(t.est_time / max(a.speed, 0.1) for a in eligible) / len(eligible)
            else:
                avg_cost[t.id] = float(t.est_time)

        rank_u: Dict[str, float] = {}
        for tid in reversed(topo_order):
            max_succ_rank = max((rank_u[s] for s in successors[tid]), default=0.0)
            rank_u[tid] = avg_cost[tid] + max_succ_rank

        agent_free: Dict[str, float] = {a.id: 0.0 for a in agents}
        end_of: Dict[str, float] = {}
        finished: Set[str] = set()
        remaining: Set[str] = set(task_map.keys())
        scheduled_tasks: List[ScheduledTask] = []
        total_cost = 0.0

        while remaining:
            ready = [
                task_map[tid]
                for tid in remaining
                if all(dep in finished for dep in (task_map[tid].deps or []))
            ]
            if not ready:
                break

            # Highest upward rank first
            ready.sort(key=lambda t: (-rank_u.get(t.id, 0.0), t.id))

            progressed = False
            for task in ready:
                eligible = [
                    a
                    for a in agents
                    if a.available
                    and (not task.required_skill or task.required_skill in (a.skills or []))
                ]
                if not eligible:
                    continue

                dep_ready = max(
                    (end_of[d] for d in (task.deps or []) if d in end_of),
                    default=0.0,
                )

                best_agent: Optional[Agent] = None
                best_start = 0.0
                best_end = float("inf")
                best_cost = float("inf")

                for ag in eligible:
                    start_t = max(agent_free[ag.id], dep_ready)
                    dur = task.est_time / max(ag.speed, 0.1)
                    end_t = start_t + dur
                    cost = dur * ag.cost_per_unit
                    if (end_t < best_end - 1e-9) or (
                        abs(end_t - best_end) <= 1e-9 and cost < best_cost
                    ):
                        best_agent = ag
                        best_start = start_t
                        best_end = end_t
                        best_cost = cost

                if best_agent is None:
                    continue

                scheduled_tasks.append(
                    ScheduledTask(
                        task_id=task.id,
                        agent_id=best_agent.id,
                        start_time=best_start,
                        end_time=best_end,
                    )
                )
                total_cost += best_cost
                agent_free[best_agent.id] = best_end
                end_of[task.id] = best_end
                finished.add(task.id)
                remaining.remove(task.id)
                progressed = True
                break

            if not progressed:
                break

        makespan = max((st.end_time for st in scheduled_tasks), default=0.0)
        return Schedule(assignments=scheduled_tasks, makespan=makespan, total_cost=total_cost)
