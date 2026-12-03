import { MarkerType } from 'reactflow';

export const SKILL_VOCABULARY = [
  'backend',
  'database',
  'security',
  'testing',
  'design',
  'research',
  'planning',
  'writing',
];

/**
 * Format simulation seconds into clean terminal timestamp like [00:12.4]
 */
export function formatSimClock(t) {
  const safe = Number.isFinite(t) && t >= 0 ? t : 0;
  const mins = Math.floor(safe / 60);
  const secs = (safe % 60).toFixed(1).padStart(4, '0');
  return `${String(mins).padStart(2, '0')}:${secs}`;
}

/**
 * Compute topological layered positions (left-to-right) for any DAG.
 */
export function computeDagLayout(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) {
    return {};
  }

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const depthMemo = new Map();
  const visiting = new Set();

  function getDepth(tid) {
    if (depthMemo.has(tid)) return depthMemo.get(tid);
    if (visiting.has(tid)) return 0; // Guard against transient cycle
    visiting.add(tid);

    const task = taskMap.get(tid);
    const deps = Array.isArray(task?.deps) ? task.deps : [];
    let maxParentDepth = -1;
    for (const depId of deps) {
      if (taskMap.has(depId)) {
        maxParentDepth = Math.max(maxParentDepth, getDepth(depId));
      }
    }

    visiting.delete(tid);
    const depth = maxParentDepth + 1;
    depthMemo.set(tid, depth);
    return depth;
  }

  tasks.forEach((t) => getDepth(t.id));

  // Group tasks by depth column
  const columns = new Map();
  for (const task of tasks) {
    const col = depthMemo.get(task.id) ?? 0;
    if (!columns.has(col)) columns.set(col, []);
    columns.get(col).push(task);
  }

  // Sort within columns for deterministic clean ordering
  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
  const maxRows = Math.max(1, ...Array.from(columns.values()).map((arr) => arr.length));
  const X_GAP = 310;
  const Y_GAP = 148;
  const totalHeight = (maxRows - 1) * Y_GAP;

  const positions = {};
  for (const col of sortedCols) {
    const colTasks = columns.get(col);
    const colHeight = (colTasks.length - 1) * Y_GAP;
    const yOffset = (totalHeight - colHeight) / 2;

    colTasks.forEach((task, idx) => {
      positions[task.id] = {
        x: col * X_GAP + 32,
        y: yOffset + idx * Y_GAP + 28,
      };
    });
  }

  return positions;
}

/**
 * Convert tasks + runtime telemetry into React Flow nodes and animated edges.
 */
export function buildReactFlowGraph({
  tasks = [],
  agents = [],
  cpmDetails = {},
  criticalPath = [],
  simTime = 0,
  taskTimings = {},
  failedFlashMap = {},
}) {
  const positions = computeDagLayout(tasks);
  const agentMap = new Map(agents.map((a) => [a.id, a]));
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const criticalSet = new Set(criticalPath);

  const nodes = tasks.map((task) => {
    const cpm = cpmDetails?.[task.id] || null;
    const isCritical = Boolean(cpm?.critical ?? criticalSet.has(task.id));
    const timing = taskTimings?.[task.id] || {};
    const assignedAgent = task.agent_id ? agentMap.get(task.agent_id) : null;
    const flashInfo = failedFlashMap?.[task.id];

    // Calculate live progress %
    let progress = 0;
    const effectiveStatus = flashInfo ? 'failed' : task.status || 'blocked';

    if (task.status === 'done') {
      progress = 100;
    } else if (task.status === 'running') {
      const startT = timing.start_t ?? task.start_t ?? 0;
      const duration =
        timing.duration ??
        (timing.est_end_t != null ? timing.est_end_t - startT : null) ??
        (task.end_t != null && task.start_t != null ? task.end_t - task.start_t : null) ??
        task.est_time ??
        4;
      if (duration > 0) {
        progress = Math.min(99, Math.max(4, ((simTime - startT) / duration) * 100));
      } else {
        progress = 50;
      }
    }

    return {
      id: task.id,
      type: 'taskNode',
      position: positions[task.id] || { x: 40, y: 40 },
      draggable: true,
      data: {
        id: task.id,
        name: task.name,
        required_skill: task.required_skill,
        priority: task.priority || 'medium',
        status: effectiveStatus,
        rawStatus: task.status || 'blocked',
        agentId: task.agent_id || null,
        agentName: assignedAgent?.name || null,
        estTime: task.est_time,
        estCost: task.est_cost,
        progress,
        isCritical,
        floatSeconds: typeof cpm?.float === 'number' ? cpm.float : null,
        wastedCost: flashInfo?.wastedCost ?? null,
      },
    };
  });

  const edges = [];
  for (const task of tasks) {
    const deps = Array.isArray(task.deps) ? task.deps : [];
    for (const depId of deps) {
      const sourceTask = taskMap.get(depId);
      if (!sourceTask) continue;

      const targetRunning = task.status === 'running';
      const sourceRunning = sourceTask.status === 'running';
      const bothDone = sourceTask.status === 'done' && task.status === 'done';
      const sourceDoneTargetReady = sourceTask.status === 'done' && task.status === 'ready';
      const bothCritical =
        Boolean(cpmDetails?.[depId]?.critical ?? criticalSet.has(depId)) &&
        Boolean(cpmDetails?.[task.id]?.critical ?? criticalSet.has(task.id));

      let stroke = 'rgba(100, 116, 139, 0.45)';
      let strokeWidth = 1.6;
      let animated = false;
      let className = '';

      if (targetRunning || sourceRunning) {
        stroke = '#f59e0b';
        strokeWidth = 2.6;
        animated = true;
        className = 'edge-running';
      } else if (task.status === 'failed' || sourceTask.status === 'failed') {
        stroke = '#ef4444';
        strokeWidth = 2.2;
      } else if (bothDone) {
        stroke = '#10b981';
        strokeWidth = 2.1;
        className = 'edge-done';
      } else if (sourceDoneTargetReady) {
        stroke = '#22d3ee';
        strokeWidth = 2.2;
        animated = true;
        className = 'edge-running';
      } else if (bothCritical) {
        stroke = 'rgba(245, 158, 11, 0.7)';
        strokeWidth = 2.0;
        animated = true;
        className = 'edge-critical';
      }

      edges.push({
        id: `e-${depId}-${task.id}`,
        source: depId,
        target: task.id,
        type: 'smoothstep',
        animated,
        className,
        style: {
          stroke,
          strokeWidth,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: stroke,
          width: 16,
          height: 16,
        },
      });
    }
  }

  return { nodes, edges };
}

/**
 * Format raw WebSocket events into readable terminal log entries.
 */
export function formatEventToLog(ev, agentsMap = new Map(), tasksMap = new Map()) {
  if (!ev || !ev.type) return null;
  const timeStr = formatSimClock(ev.t ?? 0);
  const seqSuffix = typeof ev.seq === 'number' ? `#${ev.seq}` : '';

  const getAgentLabel = (aid) => {
    const a = agentsMap.get(aid);
    return a ? `${a.name} (${aid})` : aid || 'Agent';
  };
  const getTaskLabel = (tid) => {
    const t = tasksMap.get(tid);
    return t ? `${tid} "${t.name}"` : tid || 'Task';
  };

  switch (ev.type) {
    case 'plan_created':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'info',
        tag: 'PLAN',
        message: `Initial greedy schedule computed — makespan ${Number(ev.makespan ?? 0).toFixed(1)}s, est. cost $${Number(ev.total_cost ?? 0).toFixed(2)}`,
      };
    case 'mission_started':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'cyan',
        tag: 'LAUNCH',
        message: `Mission ${ev.mission_id || ''} started — spawning autonomous agent workers`,
      };
    case 'task_started':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'amber',
        tag: 'EXEC',
        message: `${getAgentLabel(ev.agent_id)} picked ${getTaskLabel(ev.task_id)} (est. ${Number(ev.duration ?? 0).toFixed(1)}s)`,
      };
    case 'task_done':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'emerald',
        tag: 'DONE',
        message: `${getAgentLabel(ev.agent_id)} completed ${getTaskLabel(ev.task_id)}`,
      };
    case 'task_failed':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'red',
        tag: 'ABORT',
        message: `Task ${ev.task_id} aborted on ${ev.agent_id} — wasted $${Number(ev.wasted_cost ?? ev.partial_cost ?? 0).toFixed(2)} — re-queuing`,
      };
    case 'agent_failed':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'red',
        tag: 'CRASH',
        message: `CRITICAL: ${getAgentLabel(ev.agent_id)} crashed!${ev.interrupted_task ? ` Interrupted ${ev.interrupted_task}` : ''}`,
      };
    case 'replanned':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'cyan',
        tag: 'REPLAN',
        message: `Dynamic re-optimization complete — ${ev.reassigned_task_ids?.length ?? 0} pending tasks reassigned, projected finish ${Number(ev.projected_finish_t ?? 0).toFixed(1)}s`,
      };
    case 'task_added':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'cyan',
        tag: 'SPAWN',
        message: `Injected dynamic task ${ev.task?.id || ''}: "${ev.task?.name || ''}" [${ev.task?.required_skill || ''}]`,
      };
    case 'speed_changed':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'info',
        tag: 'CLOCK',
        message: `Simulation clock speed adjusted to ${Number(ev.multiplier ?? 1).toFixed(2)}x`,
      };
    case 'mission_done':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'emerald',
        tag: 'SUCCESS',
        message: `Mission accomplished in ${Number(ev.total_time ?? ev.t ?? 0).toFixed(2)}s — actual cost $${Number(ev.actual_cost ?? 0).toFixed(2)}, recovered ${ev.failures_recovered ?? 0} failure(s)`,
      };
    case 'mission_failed':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'red',
        tag: 'FAILED',
        message: `Mission halted: ${ev.reason || 'Unassignable tasks remaining'}`,
      };
    case 'metrics':
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'info',
        tag: 'METRICS',
        message: `Telemetry update — makespan ${Number(ev.makespan ?? 0).toFixed(1)}s, cost $${Number(ev.total_cost ?? 0).toFixed(2)}`,
      };
    default:
      return {
        id: `ev-${ev.seq ?? Math.random()}`,
        time: timeStr,
        seq: seqSuffix,
        level: 'info',
        tag: String(ev.type).toUpperCase().slice(0, 8),
        message: JSON.stringify(ev),
      };
  }
}
