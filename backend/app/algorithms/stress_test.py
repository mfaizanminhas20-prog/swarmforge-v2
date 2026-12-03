"""
SWARMFORGE Chaos Stress-Test Engine
===================================
Generates randomized valid DAGs and runs simulated mid-flight agent
failures through ReOptimizer to measure recovery rate & replan latency.
"""

from __future__ import annotations

import random
import time
from typing import Any, Dict, List

from .models import Agent, Task
from .reoptimizer import ReOptimizer
from .scheduler import GreedyScheduler


SKILLS_POOL = ["backend", "database", "security", "testing", "design", "research"]


def run_chaos_stress_test(num_runs: int = 25, seed: int = 123) -> Dict[str, Any]:
    """Run num_runs randomized DAG failure-recovery benchmarks."""
    rng = random.Random(seed)
    num_runs = max(5, min(100, int(num_runs)))

    scheduler = GreedyScheduler()
    reoptimizer = ReOptimizer(scheduler)

    recovered = 0
    replan_latencies_ms: List[float] = []
    overheads_pct: List[float] = []

    for run_idx in range(num_runs):
        # Build 5 resilient agents covering overlapping skills
        agents = [
            Agent(id="a1", name="Alpha", skills=["backend", "database", "security"], speed=1.1, cost_per_unit=2.4),
            Agent(id="a2", name="Beta", skills=["security", "testing", "backend"], speed=1.0, cost_per_unit=2.1),
            Agent(id="a3", name="Gamma", skills=["design", "research", "database"], speed=1.2, cost_per_unit=1.9),
            Agent(id="a4", name="Delta", skills=["testing", "design", "research"], speed=0.95, cost_per_unit=1.7),
            Agent(id="a5", name="Epsilon", skills=["backend", "security", "testing"], speed=1.15, cost_per_unit=2.6),
        ]

        # Build random valid DAG of 8-11 tasks
        n_tasks = rng.randint(8, 11)
        tasks: List[Task] = []
        for i in range(1, n_tasks + 1):
            tid = f"t{i}"
            deps = []
            if i > 1:
                possible = [f"t{j}" for j in range(1, i)]
                k = rng.randint(1, min(2, len(possible)))
                deps = rng.sample(possible, k)
            tasks.append(
                Task(
                    id=tid,
                    name=f"Subtask {i}",
                    required_skill=rng.choice(SKILLS_POOL),
                    est_time=float(rng.randint(2, 7)),
                    est_cost=float(rng.randint(5, 16)),
                    priority=rng.choice(["low", "medium", "high"]),
                    deps=deps,
                    status="blocked",
                )
            )

        base_sched = scheduler.greedy_schedule(tasks, agents)
        # Simulate killing one random agent mid-flight with remaining tasks
        victim = rng.choice(agents).id
        pending = tasks[2:]  # first 2 done, rest pending
        pending_ids = {t.id for t in pending}
        for t in pending:
            t.deps = [d for d in t.deps if d in pending_ids]

        t0 = time.perf_counter()
        new_sched = reoptimizer.replan(
            event_type="agent_failure",
            event_data={"agent_id": victim},
            current_tasks=pending,
            current_agents=agents,
            current_schedule=base_sched,
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        replan_latencies_ms.append(elapsed_ms)

        if len(new_sched.assignments) == len(pending):
            recovered += 1
            if base_sched.makespan > 0:
                overheads_pct.append(
                    max(0.0, (new_sched.makespan - base_sched.makespan) / base_sched.makespan * 100.0)
                )

    avg_ms = sum(replan_latencies_ms) / len(replan_latencies_ms) if replan_latencies_ms else 0.0
    avg_overhead = sum(overheads_pct) / len(overheads_pct) if overheads_pct else 0.0

    return {
        "total_runs": num_runs,
        "recovered_runs": recovered,
        "recovery_rate_pct": round((recovered / num_runs) * 100.0, 2),
        "avg_replan_ms": round(avg_ms, 3),
        "max_replan_ms": round(max(replan_latencies_ms, default=0.0), 3),
        "avg_makespan_overhead_pct": round(avg_overhead, 2),
    }
