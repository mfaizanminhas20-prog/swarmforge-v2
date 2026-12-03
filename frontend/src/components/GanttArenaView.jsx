import React, { useState } from 'react';
import { Clock, ShieldCheck, Play, Loader2, Minus, Plus } from 'lucide-react';

const LANE_COLORS = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-violet-500',
];

export function LiveGanttView({
  agents = [],
  tasks = [],
  schedule,
  simTime = 0,
  cpmDetails = {},
}) {
  const [zoom, setZoom] = useState(1);
  const assignments = schedule?.assignments || [];
  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  const maxTime = Math.max(
    10,
    schedule?.makespan || 0,
    ...assignments.map((a) => a.end_time || 0),
    simTime + 2
  );
  const playheadPct = Math.min(100, Math.max(0, (simTime / maxTime) * 100));
  const plotWidth = Math.max(720, Math.round(900 * zoom));

  if (assignments.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-slate-500 text-xs p-8">
        <Clock className="h-7 w-7 text-slate-600 mb-2" />
        <p className="font-medium text-slate-300">No schedule active</p>
        <p className="mt-1">Launch a mission to view the live agent swimlanes.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] sf-muted">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <span>Live simulation</span>
          <span className="font-mono tabular-nums">{simTime.toFixed(1)}s</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Zoom out timeline"
            onClick={() => setZoom((value) => Math.max(0.75, Number((value - 0.25).toFixed(2))))}
            disabled={zoom <= 0.75}
            className="sf-card rounded p-1.5 sf-muted disabled:opacity-40"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-12 text-center font-mono text-[10px] sf-muted tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in timeline"
            onClick={() => setZoom((value) => Math.min(2, Number((value + 0.25).toFixed(2))))}
            disabled={zoom >= 2}
            className="sf-card rounded p-1.5 sf-muted disabled:opacity-40"
          >
            <Plus className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="sf-card rounded px-2 py-1 text-[10px] sf-muted"
          >
            Fit
          </button>
        </div>
      </div>

      <div className="overflow-x-auto custom-scrollbar pb-2">
        <div style={{ minWidth: `${plotWidth}px` }} className="space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-mono sf-muted tabular-nums px-1">
            <span>0.0s</span>
            <span>{(maxTime * 0.25).toFixed(1)}s</span>
            <span>{(maxTime * 0.5).toFixed(1)}s</span>
            <span>{(maxTime * 0.75).toFixed(1)}s</span>
            <span>{maxTime.toFixed(1)}s</span>
          </div>

          <div className="relative space-y-2.5 sf-card rounded-lg p-3.5">
            <div
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-px bg-indigo-500"
              style={{ left: `${playheadPct}%` }}
            />

            {agents.map((agent, idx) => {
              const agentAsgns = assignments.filter((a) => a.agent_id === agent.id);
              const isDead = agent.status === 'dead';
              const defaultBar = LANE_COLORS[idx % LANE_COLORS.length];

              return (
                <div key={agent.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium sf-text">
                      <span className="font-mono text-[10px] sf-muted mr-1.5 uppercase">
                        {agent.id}
                      </span>
                      {agent.name}
                    </span>
                    {isDead && (
                      <span className="text-[10px] font-mono text-rose-500 uppercase">
                        Crashed
                      </span>
                    )}
                  </div>

                  <div className="relative h-7 w-full rounded bg-[#0B0D12] border border-[#222733] overflow-hidden">
                    {agentAsgns.map((asgn) => {
                      const leftPct = (asgn.start_time / maxTime) * 100;
                      const widthPct = Math.max(
                        3,
                        ((asgn.end_time - asgn.start_time) / maxTime) * 100
                      );
                      const task = taskMap.get(asgn.task_id);
                      const status = task?.status || 'blocked';
                      const isCritical = Boolean(cpmDetails?.[asgn.task_id]?.critical);
                      const duration = Math.max(0, asgn.end_time - asgn.start_time);

                      const barColor =
                        status === 'done'
                          ? 'bg-emerald-500'
                          : status === 'running'
                          ? 'bg-amber-500'
                          : status === 'failed'
                          ? 'bg-rose-500'
                          : status === 'ready'
                          ? 'bg-indigo-500'
                          : status === 'blocked'
                          ? 'bg-slate-500'
                          : defaultBar;
                      const tooltip = [
                        `Task: ${asgn.task_id}${task?.name ? ` — ${task.name}` : ''}`,
                        `Agent: ${asgn.agent_id}`,
                        `Start → end: ${asgn.start_time.toFixed(1)}s → ${asgn.end_time.toFixed(1)}s`,
                        `Duration: ${duration.toFixed(1)}s`,
                        `Critical path: ${isCritical ? 'Yes' : 'No'}`,
                      ].join('\n');

                      return (
                        <div
                          key={`${asgn.task_id}-${asgn.start_time}`}
                          title={tooltip}
                          className={`absolute top-1 bottom-1 rounded px-1.5 flex items-center text-[10px] font-mono font-semibold text-white transition-all duration-300 ${barColor} ${
                            isCritical ? 'ring-1 ring-amber-300' : ''
                          }`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        >
                          <span className="truncate">{asgn.task_id}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ArenaDualGanttView({
  comparison,
  paretoData,
  stressReport,
  isStressRunning,
  onRunStressTest,
  actualCost = 0,
  wastedCost = 0,
}) {
  if (!comparison) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
        Loading 4-algorithm benchmark...
      </div>
    );
  }

  const algos = [
    {
      key: 'annealing',
      name: 'Simulated Annealing (Local Search)',
      data: comparison.annealing,
      gain: comparison.annealing_improvement,
      bar: 'bg-indigo-500',
    },
    {
      key: 'heft',
      name: 'HEFT (CPM Upward-Rank)',
      data: comparison.heft,
      gain: comparison.heft_improvement,
      bar: 'bg-sky-500',
    },
    {
      key: 'greedy',
      name: 'Greedy List Scheduler',
      data: comparison.greedy,
      gain: comparison.improvement,
      bar: 'bg-emerald-500',
    },
    {
      key: 'fcfs',
      name: 'FCFS Baseline',
      data: comparison.fcfs,
      gain: null,
      bar: 'bg-slate-500',
    },
  ].filter((a) => a.data);

  const maxTime = Math.max(1, ...algos.map((a) => a.data?.makespan || 0));

  const productiveCost = Math.max(0, actualCost - wastedCost);
  const totalMeasured = productiveCost + wastedCost;
  const productivePct =
    totalMeasured > 0 ? Math.round((productiveCost / totalMeasured) * 100) : 100;

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
      {/* Multi-Objective Pareto Frontier + Live Chaos Stress Test */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* Pareto Frontier Chart */}
        <div className="sf-panel rounded-lg p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">
              Time vs. Cost Pareto Frontier
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              Non-dominated trade-offs
            </span>
          </div>
          {paretoData?.candidates?.length ? (
            (() => {
              const pts = paretoData.candidates;
              const front = paretoData.frontier || [];
              const minT = Math.min(...pts.map((p) => p.makespan)) * 0.92;
              const maxT = Math.max(...pts.map((p) => p.makespan)) * 1.05;
              const minC = Math.min(...pts.map((p) => p.total_cost)) * 0.92;
              const maxC = Math.max(...pts.map((p) => p.total_cost)) * 1.05;
              const toX = (t) => 28 + ((t - minT) / Math.max(0.1, maxT - minT)) * 250;
              const toY = (c) => 122 - ((c - minC) / Math.max(0.1, maxC - minC)) * 102;
              const poly = front.map((p) => `${toX(p.makespan)},${toY(p.total_cost)}`).join(' ');

              return (
                <div className="space-y-2">
                  <svg
                    viewBox="0 0 300 140"
                    className="w-full h-36 rounded bg-[#0B0D12]/60 border border-[#262C3A]"
                  >
                    <line x1="28" y1="122" x2="285" y2="122" stroke="#312D2A" strokeWidth="1" />
                    <line x1="28" y1="14" x2="28" y2="122" stroke="#312D2A" strokeWidth="1" />
                    {poly && (
                      <polyline
                        fill="none"
                        stroke="#f97316"
                        strokeWidth="1.8"
                        strokeDasharray="4 3"
                        points={poly}
                      />
                    )}
                    {pts.map((p, i) => {
                      const isFront = front.some(
                        (f) => f.label === p.label && f.makespan === p.makespan
                      );
                      return (
                        <g key={`${p.label}-${i}`}>
                          <circle
                            cx={toX(p.makespan)}
                            cy={toY(p.total_cost)}
                            r={isFront ? 4.5 : 3.2}
                            fill={isFront ? '#f97316' : '#64748b'}
                          >
                            <title>
                              {p.label}: {p.makespan}s, ${p.total_cost}
                            </title>
                          </circle>
                        </g>
                      );
                    })}
                    <text x="145" y="136" fontSize="8" fill="#9ca3af" textAnchor="middle">
                      Makespan (s) →
                    </text>
                  </svg>
                  <div className="flex flex-wrap gap-1.5">
                    {front.map((f) => (
                      <span
                        key={f.label}
                        className="rounded sf-card px-2 py-0.5 font-mono text-[10px] text-slate-300"
                      >
                        <strong className="text-orange-400">{f.label}:</strong> {f.makespan}s / ${f.total_cost}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()
          ) : paretoData?.error ? (
            <div className="text-xs text-rose-400 py-8 text-center">
              {paretoData.error}
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">
              Pareto curve loading...
            </div>
          )}
        </div>

        {/* Live Chaos Stress-Test Runner */}
        <div className="sf-panel rounded-lg p-3.5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-semibold text-slate-200">
                Fault-Recovery Chaos Stress Test
              </span>
            </div>
            <button
              type="button"
              disabled={isStressRunning}
              onClick={() => onRunStressTest?.(25)}
              className="sf-accent-btn inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[11px] font-semibold disabled:opacity-60"
            >
              {isStressRunning ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Play className="h-3 w-3 fill-white" />
              )}
              <span>Run 25 DAGs</span>
            </button>
          </div>

          {stressReport?.error ? (
            <div className="text-xs text-rose-400 py-6 text-center">
              {stressReport.error}
            </div>
          ) : stressReport ? (
            <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
              <div className="sf-card rounded-md p-2.5">
                <div className="text-[10px] text-slate-400">Recovery Rate</div>
                <div className="text-lg font-bold text-emerald-400 mt-0.5">
                  {stressReport.recovery_rate_pct}%
                </div>
                <div className="text-[10px] text-slate-500">
                  {stressReport.recovered_runs}/{stressReport.total_runs} DAGs
                </div>
              </div>
              <div className="sf-card rounded-md p-2.5">
                <div className="text-[10px] text-slate-400">Avg Replan</div>
                <div className="text-lg font-bold text-slate-100 mt-0.5">
                  {stressReport.avg_replan_ms}ms
                </div>
                <div className="text-[10px] text-slate-500">
                  max {stressReport.max_replan_ms}ms
                </div>
              </div>
              <div className="sf-card rounded-md p-2.5">
                <div className="text-[10px] text-slate-400">Time Overhead</div>
                <div className="text-lg font-bold text-amber-400 mt-0.5">
                  +{stressReport.avg_makespan_overhead_pct}%
                </div>
                <div className="text-[10px] text-slate-500">post-crash</div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-400 py-6 text-center">
              Click <strong>Run 25 DAGs</strong> to inject random mid-flight agent
              failures across 25 generated DAGs and measure live recovery latency.
            </div>
          )}
        </div>
      </div>

      {/* Benchmark Summary Table */}
      <div className="sf-panel rounded-lg overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#171B24] border-b border-[#222733] text-[11px] uppercase text-slate-400">
            <tr>
              <th className="px-3.5 py-2.5 font-medium">Algorithm</th>
              <th className="px-3.5 py-2.5 font-medium">Makespan</th>
              <th className="px-3.5 py-2.5 font-medium">Total Cost</th>
              <th className="px-3.5 py-2.5 font-medium">vs FCFS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222733] font-mono tabular-nums">
            {algos.map((algo) => (
              <tr key={algo.key} className="hover:bg-[#171B24]/60">
                <td className="px-3.5 py-2.5 font-sans font-medium text-slate-200">
                  {algo.name}
                </td>
                <td className="px-3.5 py-2.5 text-slate-100">
                  {Number(algo.data.makespan ?? 0).toFixed(2)}s
                </td>
                <td className="px-3.5 py-2.5 text-slate-100">
                  ${Number(algo.data.total_cost ?? 0).toFixed(2)}
                </td>
                <td className="px-3.5 py-2.5">
                  {algo.gain ? (
                    <span className="text-emerald-400">
                      +{algo.gain.time_pct}% faster · +{algo.gain.cost_pct}% cheaper
                    </span>
                  ) : (
                    <span className="text-slate-500">Baseline</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Synchronized Gantt Charts */}
      <div className="space-y-3">
        {algos.map((algo) => {
          const agentIds = Array.from(
            new Set((algo.data.assignments || []).map((a) => a.agent_id))
          ).sort();
          return (
            <div key={algo.key} className="sf-panel rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">{algo.name}</span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {Number(algo.data.makespan ?? 0).toFixed(2)}s · $
                  {Number(algo.data.total_cost ?? 0).toFixed(2)}
                </span>
              </div>
              <div className="space-y-1">
                {agentIds.map((aid) => {
                  const items = (algo.data.assignments || []).filter(
                    (a) => a.agent_id === aid
                  );
                  return (
                    <div key={aid} className="flex items-center gap-2">
                      <span className="w-7 font-mono text-[10px] text-slate-500 uppercase shrink-0">
                        {aid}
                      </span>
                      <div className="relative h-5 flex-1 rounded bg-[#0B0D12] border border-[#222733] overflow-hidden">
                        {items.map((asgn) => (
                          <div
                            key={`${aid}-${asgn.task_id}-${asgn.start_time}`}
                            title={`${asgn.task_id} (${asgn.start_time.toFixed(1)}s → ${asgn.end_time.toFixed(1)}s)`}
                            className={`absolute top-0.5 bottom-0.5 rounded px-1 flex items-center text-[9px] font-mono font-semibold text-white ${algo.bar}`}
                            style={{
                              left: `${(asgn.start_time / maxTime) * 100}%`,
                              width: `${Math.max(
                                2.5,
                                ((asgn.end_time - asgn.start_time) / maxTime) * 100
                              )}%`,
                            }}
                          >
                            <span className="truncate">{asgn.task_id}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Cost Efficiency */}
      {totalMeasured > 0 && (
        <div className="sf-panel rounded-lg p-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-200">Runtime Cost Efficiency</span>
            <span className="font-mono text-slate-400 tabular-nums">
              Productive ${productiveCost.toFixed(2)} · Wasted ${wastedCost.toFixed(2)}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-rose-500/70 overflow-hidden">
            <div
              className="h-full bg-emerald-500"
              style={{ width: `${productivePct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
