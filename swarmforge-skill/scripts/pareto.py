"""
SWARMFORGE Multi-Objective Pareto Frontier Optimizer
====================================================
Computes the non-dominated Pareto-optimal trade-off curve between
Makespan (time) and Total Cost across multiple scheduling weights.
"""

from __future__ import annotations

from typing import Any, Dict, List

from .annealing import SimulatedAnnealingScheduler
from .fcfs import FCFSScheduler
from .heft import HEFTScheduler
from .models import Agent, Task
from .scheduler import GreedyScheduler


def compute_pareto_frontier(
    tasks: List[Task],
    agents: List[Agent],
) -> Dict[str, Any]:
    """
    Generate candidate schedules across multiple algorithms & cost weights,
    then extract the non-dominated Pareto frontier (minimizing makespan & cost).
    """
    if not tasks or not agents:
        return {"candidates": [], "frontier": []}

    candidates: List[Dict[str, Any]] = []

    def _add(label: str, algo: str, sched_fn: Any) -> None:
        try:
            t_copy = [Task.from_dict(t.to_dict()) for t in tasks]
            a_copy = [Agent.from_dict(a.to_dict()) for a in agents]
            sched = sched_fn(t_copy, a_copy)
            if sched and sched.assignments:
                candidates.append(
                    {
                        "label": label,
                        "algorithm": algo,
                        "makespan": round(float(sched.makespan), 3),
                        "total_cost": round(float(sched.total_cost), 3),
                    }
                )
        except Exception:
            pass

    _add("FCFS Baseline", "fcfs", FCFSScheduler().greedy_schedule)
    _add("Greedy Balanced", "greedy", GreedyScheduler().greedy_schedule)
    _add("HEFT (Fastest)", "heft", HEFTScheduler().greedy_schedule)

    for w, tag in [
        (0.0, "SA · Min Time"),
        (0.15, "SA · Balanced"),
        (0.5, "SA · Cost-Aware"),
        (1.5, "SA · Low Cost"),
        (3.5, "SA · Min Cost"),
    ]:
        sa = SimulatedAnnealingScheduler(cost_weight=w, iterations=65, seed=42)
        _add(tag, "annealing", sa.greedy_schedule)

    # Extract non-dominated Pareto frontier:
    # A candidate C is dominated if another D has D.makespan <= C.makespan
    # and D.total_cost <= C.total_cost with at least one strict inequality.
    frontier: List[Dict[str, Any]] = []
    for c in candidates:
        dominated = False
        for other in candidates:
            if other is c:
                continue
            if (
                other["makespan"] <= c["makespan"] + 1e-6
                and other["total_cost"] <= c["total_cost"] + 1e-6
                and (
                    other["makespan"] < c["makespan"] - 1e-6
                    or other["total_cost"] < c["total_cost"] - 1e-6
                )
            ):
                dominated = True
                break
        if not dominated:
            # Deduplicate identical (makespan, total_cost) points
            if not any(
                abs(f["makespan"] - c["makespan"]) < 1e-4
                and abs(f["total_cost"] - c["total_cost"]) < 1e-4
                for f in frontier
            ):
                frontier.append(c)

    frontier.sort(key=lambda x: (x["makespan"], x["total_cost"]))
    return {"candidates": candidates, "frontier": frontier}
