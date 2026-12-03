import React, { useEffect, useMemo, useRef } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useEdgesState,
  useNodesState,
} from 'reactflow';
import 'reactflow/dist/style.css';
import {
  Plus,
  Clock,
  AlertOctagon,
  Pause,
  Play,
  StepForward,
} from 'lucide-react';
import TaskNode from './TaskNode';
import { buildReactFlowGraph, formatSimClock } from '../utils/dagLayout';

const nodeTypes = {
  taskNode: TaskNode,
};

const SPEED_STOPS = [0.5, 1.0, 2.0, 4.0];

export default function DagCanvas({
  mission,
  missionStatus,
  isPaused,
  failedReason,
  tasks,
  agents,
  cpmDetails,
  criticalPath,
  simTime,
  taskTimings,
  failedFlashMap,
  speedMultiplier,
  onChangeSpeed,
  onOpenAddTask,
  onPause,
  onResume,
  onStep,
  onSelectTask,
  pendingApprovals = [],
  onApproveTask,
  budgetAlert,
  onSaveTemplate,
}) {
  const rfInstanceRef = useRef(null);

  const { nodes: computedNodes, edges: computedEdges } = useMemo(
    () =>
      buildReactFlowGraph({
        tasks,
        agents,
        cpmDetails,
        criticalPath,
        simTime,
        taskTimings,
        failedFlashMap,
      }),
    [tasks, agents, cpmDetails, criticalPath, simTime, taskTimings, failedFlashMap]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState(computedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(computedEdges);

  useEffect(() => {
    setNodes((prev) => {
      const prevMap = new Map(prev.map((n) => [n.id, n]));
      return computedNodes.map((cn) => {
        const existing = prevMap.get(cn.id);
        if (existing) {
          return {
            ...existing,
            data: cn.data,
            position: prev.length === computedNodes.length ? existing.position : cn.position,
          };
        }
        return cn;
      });
    });
  }, [computedNodes, setNodes]);

  useEffect(() => {
    setEdges(computedEdges);
  }, [computedEdges, setEdges]);

  const taskIdsKey = tasks.map((t) => t.id).join(',');
  useEffect(() => {
    if (rfInstanceRef.current && tasks.length > 0) {
      const id = setTimeout(() => {
        rfInstanceRef.current?.fitView({ padding: 0.16, duration: 250 });
      }, 120);
      return () => clearTimeout(id);
    }
  }, [taskIdsKey, missionStatus, tasks.length]);

  const doneCount = tasks.filter((t) => t.status === 'done').length;
  const runningTasks = tasks.filter((t) => t.status === 'running');

  return (
    <section className="sf-panel relative flex flex-col w-full lg:w-[60%] h-full rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#222733]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Execution DAG
            </h2>
            {tasks.length > 0 && (
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {doneCount}/{tasks.length}
              </span>
            )}
          </div>
          {mission && (
            <p className="text-[11px] text-slate-400 truncate max-w-[260px]">
              {mission}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-md bg-[#171B24] border border-[#262C3A] px-2 py-1 text-[11px] font-mono text-slate-300 tabular-nums">
            <Clock className="h-3 w-3 text-slate-400" />
            <span>{formatSimClock(simTime)}s</span>
          </div>

          <div className="hidden xl:flex items-center rounded-md bg-[#171B24] border border-[#262C3A] p-0.5">
            {SPEED_STOPS.map((stop) => (
              <button
                key={stop}
                type="button"
                onClick={() => onChangeSpeed(stop)}
                className={`rounded px-1.5 py-0.5 text-[10px] font-mono font-medium transition-colors ${
                  Math.abs(speedMultiplier - stop) < 0.01
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {stop}x
              </button>
            ))}
          </div>

          {missionStatus === 'running' && (
            <>
              <button
                type="button"
                onClick={isPaused ? onResume : onPause}
                className="inline-flex items-center gap-1 rounded-md bg-[#171B24] hover:bg-[#222733] border border-[#262C3A] px-2 py-1 text-[11px] font-medium text-slate-200"
              >
                {isPaused ? (
                  <>
                    <Play className="h-3 w-3 text-emerald-400" />
                    <span className="hidden sm:inline">Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="h-3 w-3 text-amber-400" />
                    <span className="hidden sm:inline">Pause</span>
                  </>
                )}
              </button>

              {isPaused && (
                <button
                  type="button"
                  onClick={onStep}
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-500/20 border border-indigo-500/40 px-2 py-1 text-[11px] font-medium text-indigo-300"
                >
                  <StepForward className="h-3 w-3" />
                  <span>Step</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenAddTask}
                className="inline-flex items-center gap-1 rounded-md bg-[#171B24] hover:bg-[#222733] border border-[#262C3A] px-2 py-1 text-[11px] font-medium text-slate-200"
              >
                <Plus className="h-3 w-3 text-indigo-400" />
                <span className="hidden sm:inline">Add Task</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Execution & Activity Strip */}
      {tasks.length > 0 && (
        <div className="px-3.5 py-1.5 border-b border-[var(--sf-border)] sf-inset border-x-0 border-t-0 flex items-center justify-between gap-2 text-[11px]">
          <div className="truncate font-mono sf-text">
            {missionStatus === 'done' ? (
              <span className="text-emerald-500 font-medium">
                Completed all {tasks.length} tasks — select any node to inspect details
              </span>
            ) : missionStatus === 'failed' ? (
              <span className="text-rose-500 font-medium">Halted: {failedReason}</span>
            ) : runningTasks.length > 0 ? (
              <span className="text-amber-500 font-medium">
                Active:{' '}
                {runningTasks
                  .map((t) => `${t.id} (${t.agent_id || '?'})`)
                  .join(' · ')}
              </span>
            ) : (
              <span className="sf-muted">
                {isPaused ? 'Paused — click Step or Resume' : 'Ready to execute'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => rfInstanceRef.current?.fitView({ padding: 0.16, duration: 250 })}
            className="shrink-0 rounded sf-card px-2 py-0.5 text-[10px] font-mono sf-muted hover:opacity-85"
          >
            Fit DAG
          </button>
          <button
            type="button"
            onClick={() => {
              const name = window.prompt('Save workflow as template name:');
              if (name?.trim()) onSaveTemplate?.(name.trim());
            }}
            className="shrink-0 rounded sf-card px-2 py-0.5 text-[10px] font-mono sf-muted hover:opacity-85"
          >
            Save Template
          </button>
        </div>
      )}

      {/* Hard Budget Kill-Switch Banner */}
      {budgetAlert && (
        <div className="mx-3 mt-2 rounded-md bg-rose-500/15 border border-rose-500/45 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-rose-300">
            Budget kill-switch triggered: actual cost{' '}
            <strong className="font-mono">${budgetAlert.actual_cost}</strong> reached limit{' '}
            <strong className="font-mono">${budgetAlert.max_mission_cost}</strong>
          </span>
          <button
            type="button"
            onClick={onResume}
            className="rounded bg-amber-600 hover:bg-amber-500 px-2.5 py-1 text-[11px] font-semibold text-white shrink-0"
          >
            Override & Resume
          </button>
        </div>
      )}

      {/* Human-in-the-Loop Approval Banner */}
      {pendingApprovals.length > 0 && (
        <div className="mx-3 mt-2 rounded-md bg-amber-500/15 border border-amber-500/45 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-amber-300">
            Approval required for task{' '}
            <strong className="font-mono">{pendingApprovals[0]}</strong> before execution
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onApproveTask?.(pendingApprovals[0], true)}
              className="rounded bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => onApproveTask?.(pendingApprovals[0], false)}
              className="rounded bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Reject
            </button>
          </div>
        </div>
      )}

      {/* Mission Failed Banner */}
      {missionStatus === 'failed' && failedReason && (
        <div className="mx-3 mt-3 rounded-md bg-rose-500/10 border border-rose-500/40 px-3 py-2 flex items-center gap-2 text-xs text-rose-200">
          <AlertOctagon className="h-4 w-4 text-rose-400 shrink-0" />
          <span>
            <strong className="font-semibold">Mission Failed:</strong> {failedReason}
          </span>
        </div>
      )}

      {/* Canvas */}
      {tasks.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
          <p className="text-sm font-medium text-slate-200">No active DAG</p>
          <p className="text-xs text-slate-500 max-w-sm mt-1">
            Enter a mission objective above and click Launch to decompose tasks and
            schedule execution.
          </p>
        </div>
      ) : (
        <div className="relative flex-1 min-h-[260px]">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={(_, node) => onSelectTask?.(node.id)}
            onInit={(instance) => {
              rfInstanceRef.current = instance;
              setTimeout(() => instance.fitView({ padding: 0.16 }), 100);
            }}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.16 }}
            minZoom={0.1}
            maxZoom={1.7}
            proOptions={{ hideAttribution: true }}
          >
            <Background color="var(--sf-grid)" gap={20} size={1} />
            <Controls showInteractive={false} />
            <MiniMap
              pannable
              zoomable
              nodeColor={(node) => {
                const st = node?.data?.status;
                if (st === 'done') return '#10b981';
                if (st === 'running') return '#f59e0b';
                if (st === 'failed') return '#ef4444';
                if (st === 'ready') return '#6366f1';
                return '#475569';
              }}
              maskColor="color-mix(in srgb, var(--sf-canvas) 78%, transparent)"
            />
          </ReactFlow>
        </div>
      )}
    </section>
  );
}
