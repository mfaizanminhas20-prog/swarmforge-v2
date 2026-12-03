"""
SWARMFORGE Simulated Annealing Scheduler
========================================
Refines a valid HEFT initial schedule using simulated annealing / neighborhood
search over task-to-agent assignments while strictly preserving DAG dependencies
and agent skill eligibility.
"""

from __future__ import annotations

import math
import random
from typing import Dict, List, Optional, Tuple

from .graph import DAG
from .heft import HEFTScheduler
from .models import Agent, Schedule, ScheduledTask, Task


class SimulatedAnnealingScheduler:
    """Simulated annealing + local search schedule optimizer."""

    def __init__(
        self,
        cost_weight: float = 0.12,
        iterations: int = 80,
        seed: int = 42,
    ) -> None:
        self.cost_weight = cost_weight
        self.iterations = iterations
        self.seed = seed
        self._heft = HEFTScheduler()

    def _evaluate_order_and_mapping(
        self,
        topo_order: List[str],
        task_map: Dict[str, Task],
        agent_choice: Dict[str, str],
        agent_map: Dict[str, Agent],
    ) -> Schedule:
        """Decode a topological task order + agent mapping into a valid Schedule."""
        agent_free: Dict[str, float] = {aid: 0.0 for aid in agent_map}
        end_of: Dict[str, float] = {}
        assignments: List[ScheduledTask] = []
        total_cost = 0.0

        for tid in topo_order:
            task = task_map[tid]
            aid = agent_choice.get(tid)
            agent = agent_map.get(aid) if aid else None
            if agent is None or not agent.available:
                continue

            dep_ready = max(
                (end_of[d] for d in (task.deps or []) if d in end_of),
                default=0.0,
            )
            start_t = max(agent_free[agent.id], dep_ready)
            dur = task.est_time / max(agent.speed, 0.1)
            end_t = start_t + dur
            total_cost += dur * agent.cost_per_unit

            assignments.append(
                ScheduledTask(
                    task_id=tid,
                    agent_id=agent.id,
                    start_time=start_t,
                    end_time=end_t,
                )
            )
            agent_free[agent.id] = end_t
            end_of[tid] = end_t

        makespan = max((a.end_time for a in assignments), default=0.0)
        return Schedule(assignments=assignments, makespan=makespan, total_cost=total_cost)

    def _score(self, schedule: Schedule) -> float:
        return schedule.makespan + self.cost_weight * schedule.total_cost

    def greedy_schedule(
        self,
        tasks: List[Task],
        agents: List[Agent],
        dag: Optional[DAG] = None,
    ) -> Schedule:
        """Compute an optimized schedule using HEFT + Simulated Annealing."""
        if not agents or not tasks:
            return Schedule(assignments=[], makespan=0.0, total_cost=0.0)

        rng = random.Random(self.seed)
        dag_obj = dag or DAG(tasks)
        topo_order = dag_obj.topological_sort()
        task_map: Dict[str, Task] = {t.id: t for t in tasks}
        agent_map: Dict[str, Agent] = {a.id: a for a in agents if a.available}
        if not agent_map:
            return Schedule(assignments=[], makespan=0.0, total_cost=0.0)

        # Eligible agents per task
        eligible_map: Dict[str, List[Agent]] = {}
        for t in tasks:
            eligible_map[t.id] = [
                a
                for a in agent_map.values()
                if not t.required_skill or t.required_skill in (a.skills or [])
            ]

        # Seed from HEFT
        initial_sched = self._heft.greedy_schedule(tasks, list(agent_map.values()), dag_obj)
        current_mapping: Dict[str, str] = {
            st.task_id: st.agent_id for st in initial_sched.assignments
        }
        for tid in topo_order:
            if tid not in current_mapping and eligible_map[tid]:
                current_mapping[tid] = eligible_map[tid][0].id

        # Order tasks by HEFT start time while preserving topological validity
        heft_start = {st.task_id: st.start_time for st in initial_sched.assignments}
        current_order = sorted(topo_order, key=lambda tid: (heft_start.get(tid, 0.0), tid))
        # Ensure topological validity
        pos = {tid: i for i, tid in enumerate(current_order)}
        valid_topo = True
        for tid in current_order:
            for dep in (task_map[tid].deps or []):
                if pos.get(dep, -1) > pos.get(tid, -1):
                    valid_topo = False
                    break
        if not valid_topo:
            current_order = list(topo_order)

        current_sched = self._evaluate_order_and_mapping(
            current_order, task_map, current_mapping, agent_map
        )
        best_sched = current_sched
        best_score = self._score(best_sched)
        curr_score = best_score

        swappable_tasks = [tid for tid in topo_order if len(eligible_map[tid]) > 1]
        if not swappable_tasks:
            return best_sched

        temp = 5.0
        cooling = 0.94

        for _ in range(self.iterations):
            tid = rng.choice(swappable_tasks)
            old_aid = current_mapping.get(tid)
            candidates = [a.id for a in eligible_map[tid] if a.id != old_aid]
            if not candidates:
                continue

            new_mapping = dict(current_mapping)
            new_mapping[tid] = rng.choice(candidates)
            cand_sched = self._evaluate_order_and_mapping(
                current_order, task_map, new_mapping, agent_map
            )
            cand_score = self._score(cand_sched)
            delta = cand_score - curr_score

            if delta < 0 or rng.random() < math.exp(-delta / max(temp, 0.05)):
                current_mapping = new_mapping
                current_sched = cand_sched
                curr_score = cand_score
                if cand_score < best_score:
                    best_sched = cand_sched
                    best_score = cand_score

            temp *= cooling

        return best_sched
