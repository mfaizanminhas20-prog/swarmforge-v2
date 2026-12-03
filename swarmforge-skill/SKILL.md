---
name: swarmforge-orchestrator
description: Fault-tolerant multi-agent DAG task decomposition, Critical Path Method (CPM) scheduling, HEFT/Simulated Annealing optimization, and live failure-recovery instructions for coding and autonomous agents.
---

# SWARMFORGE Multi-Agent Orchestrator & Failure-Recovery Skill

Use this skill whenever you need to coordinate multiple specialized subagents, tools, or parallel workflows on a complex objective—especially when tasks have dependencies, heterogeneous agent speeds/costs, or risk of mid-flight failure.

## Core Orchestration Workflow

### 1. Decompose into a Validated DAG
Break the objective into atomic subtasks `t1..tn`:
- Assign each task: `id`, `name`, `required_skill`, `est_time`, `est_cost`, `priority` (`high` | `medium` | `low`), and `deps` (prerequisite task IDs).
- **Cycle Invariant**: Dependencies may only reference earlier tasks. Reject any cycle via topological sort before dispatching work.

### 2. Compute Critical Path (CPM)
Before executing:
1. Run a forward pass to compute Early Start (`ES`) and Early Finish (`EF = ES + est_time`).
2. Run a backward pass to compute Late Finish (`LF`) and Late Start (`LS = LF - est_time`).
3. Compute `float = LS - ES`. Tasks with `float == 0` form the **Critical Path**—prioritize these to minimize total makespan.

### 3. Schedule Across Heterogeneous Agents (HEFT / Load-Balanced Greedy)
When assigning ready tasks to available agents (`skills`, `speed`, `cost_per_unit`):
- Filter agents to those possessing `task.required_skill` and `cost_per_unit <= max_budget` (if a budget cap is active).
- Rank ready tasks by **priority** (`high > medium > low`) and **CPM upward rank** (critical path tasks first).
- Pick the eligible agent that minimizes **Earliest Finish Time** (`max(agent_free, max_dep_end) + est_time / speed`), breaking ties by lowest cost.

### 4. Context Chaining (`dependency_outputs`)
- Store the concise output artifact of every completed task `tid`.
- Whenever a downstream task starts, inject `{ dep_id: output }` for all its `deps` so downstream agents build directly on upstream results without re-reading everything.

### 5. Fault-Tolerant Failure Recovery (Self-Healing)
If an agent crashes, times out, or fails retries:
1. **Isolate**: Mark ONLY the failed agent unavailable/dead. Never cancel healthy parallel agents that are running unrelated tasks.
2. **Preserve & Account**: Keep all `done` tasks intact. Record partial work on the interrupted task as `wasted_cost` and reset that task to `ready`.
3. **Replan Pending Work**: Filter dependencies of pending tasks to remaining incomplete task IDs, then re-run the scheduler across surviving eligible agents.
4. **Fail Cleanly on Skill Deficit**: If no surviving agent has the `required_skill` for a pending task, halt immediately and report the exact unassignable task IDs and missing skills rather than looping indefinitely.

### 6. Runtime Perturbation Rules
- **Budget Cut (`max_cost_per_unit`)**: Allow in-flight tasks to finish (zero wasted work), then exclude agents exceeding the cap from future assignments.
- **Dynamic Task Added**: Validate no unknown dependencies and no DAG cycles, then trigger an immediate replan of pending tasks.
- **Human Approval Gate**: For destructive or client-facing tasks (`deploy`, `publish`, `delete`, `payment`), pause before execution and require explicit user confirmation.
