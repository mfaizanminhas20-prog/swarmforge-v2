import React from 'react';
import { Bot, Skull, Globe } from 'lucide-react';

export default function AgentCard({
  agent,
  currentTask,
  taskProgress = 0,
  isSelectedTarget,
  onSelectTarget,
}) {
  const isDead = agent.status === 'dead';
  const isWorking = agent.status === 'busy' && !isDead;
  const displayStatus = isDead ? 'Crashed' : isWorking ? 'Working' : 'Idle';

  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const ringPct = isDead
    ? 100
    : isWorking
    ? Math.max(8, Math.min(100, taskProgress))
    : agent.tasks_done > 0
    ? 100
    : 10;
  const strokeDashoffset = circumference - (ringPct / 100) * circumference;

  const ringStrokeColor = isDead
    ? '#ef4444'
    : isWorking
    ? '#f59e0b'
    : agent.tasks_done > 0
    ? '#10b981'
    : '#6366f1';

  return (
    <div
      onClick={() => !isDead && onSelectTarget?.(agent.id)}
      className={`sf-card rounded-lg p-3 transition-colors ${
        isDead ? 'opacity-65 border-rose-500/35 cursor-not-allowed' : 'cursor-pointer hover:border-slate-500'
      } ${isSelectedTarget && !isDead ? 'ring-1 ring-rose-500/70 border-rose-500/60' : ''}`}
    >
      <div className="flex items-center gap-3">
        {/* Circular Progress */}
        <div className="relative h-11 w-11 shrink-0 flex items-center justify-center">
          <svg className="h-11 w-11 -rotate-90" viewBox="0 0 48 48">
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke="#0B0D12"
              strokeWidth="3.5"
            />
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke={ringStrokeColor}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-300"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            {isDead ? (
              <Skull className="h-4 w-4 text-rose-400" />
            ) : isWorking ? (
              <span className="font-mono text-[10px] font-semibold tabular-nums text-amber-300">
                {Math.round(taskProgress)}%
              </span>
            ) : (
              <Bot className="h-4 w-4 text-slate-400" />
            )}
          </div>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono text-[10px] text-slate-400 uppercase">
                {agent.id}
              </span>
              <h4 className="text-xs font-semibold text-slate-100 truncate">
                {agent.name}
              </h4>
              {agent.endpoint_url && (
                <span
                  title={`Remote webhook: ${agent.endpoint_url}`}
                  className="inline-flex items-center gap-0.5 rounded bg-emerald-500/15 px-1 py-0.5 text-[9px] font-mono text-emerald-300"
                >
                  <Globe className="h-2.5 w-2.5" /> HTTP
                </span>
              )}
            </div>

            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-medium shrink-0 ${
                isDead
                  ? 'bg-rose-500/15 text-rose-300'
                  : isWorking
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-[#222733] text-slate-300'
              }`}
            >
              {displayStatus}
            </span>
          </div>

          <div className="mt-1 text-[11px] text-slate-400 truncate">
            {isDead ? (
              <span className="text-rose-400 font-mono">Worker terminated</span>
            ) : isWorking && currentTask ? (
              <span className="text-amber-200 font-mono">
                {currentTask.id}: {currentTask.name}
              </span>
            ) : (
              <span>Standby</span>
            )}
          </div>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
            <div className="flex flex-wrap gap-1 truncate">
              {(agent.skills || []).slice(0, 4).map((skill) => (
                <span
                  key={skill}
                  className="rounded bg-[#0B0D12] border border-[#262C3A] px-1.5 py-0.5 text-slate-300"
                >
                  {skill}
                </span>
              ))}
            </div>
            <span className="shrink-0 tabular-nums">
              {Number(agent.speed ?? 1).toFixed(1)}x · ${Number(agent.cost_per_unit ?? 0).toFixed(2)}/u · {agent.tasks_done ?? 0} done
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
