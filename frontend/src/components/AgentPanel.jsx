import React, { useEffect, useState } from 'react';
import { Skull, ChevronDown, Scissors } from 'lucide-react';
import AgentCard from './AgentCard';

export default function AgentPanel({
  agents,
  tasks,
  taskTimings,
  simTime,
  missionStatus,
  onInjectFailure,
  onInjectBudgetCut,
}) {
  const livingAgents = agents.filter((a) => a.status !== 'dead');
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [showBudgetCap, setShowBudgetCap] = useState(false);
  const [maxCostPerUnit, setMaxCostPerUnit] = useState('2.50');

  useEffect(() => {
    if (livingAgents.length === 0) {
      setSelectedAgentId('');
      return;
    }
    const stillAlive = livingAgents.some((a) => a.id === selectedAgentId);
    if (!stillAlive) {
      const working = livingAgents.find((a) => a.status === 'busy');
      setSelectedAgentId((working || livingAgents[0]).id);
    }
  }, [livingAgents, selectedAgentId]);

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const workingCount = livingAgents.filter((a) => a.status === 'busy').length;

  const getAgentTaskProgress = (agent) => {
    if (!agent.current_task || agent.status !== 'busy') return 0;
    const timing = taskTimings?.[agent.current_task];
    const task = taskMap.get(agent.current_task);
    const startT = timing?.start_t ?? task?.start_t ?? 0;
    const duration = timing?.duration ?? task?.est_time ?? 4;
    if (duration <= 0) return 50;
    return Math.min(99, Math.max(5, ((simTime - startT) / duration) * 100));
  };

  return (
    <aside className="sf-panel flex flex-col w-full lg:w-[40%] h-full rounded-lg overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#222733]">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Agent Pool
          </h2>
          <p className="text-[11px] font-mono text-slate-400">
            {agents.length === 0
              ? 'No agents active'
              : `${livingAgents.length} online · ${workingCount} working`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowBudgetCap((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md bg-[#171B24] hover:bg-[#222733] border border-[#262C3A] px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors"
        >
          <Scissors className="h-3 w-3 text-amber-400" />
          <span>Budget Cap</span>
        </button>
      </div>

      {/* Agent Cards */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2">
        {agents.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-500">
            Agents appear here when a mission is launched.
          </div>
        ) : (
          agents.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              currentTask={agent.current_task ? taskMap.get(agent.current_task) : null}
              taskProgress={getAgentTaskProgress(agent)}
              isSelectedTarget={selectedAgentId === agent.id}
              onSelectTarget={setSelectedAgentId}
            />
          ))
        )}
      </div>

      {/* Fault Injection Footer */}
      <div className="border-t border-[#222733] bg-[#0E1117] p-2.5 space-y-2">
        {showBudgetCap && (
          <div className="flex items-center justify-between gap-2 rounded-md bg-[#171B24] border border-[#262C3A] px-2.5 py-1.5">
            <label htmlFor="max-cost-unit" className="text-[11px] text-slate-300">
              Max cost per unit
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex items-center">
                <span className="absolute left-2 text-[11px] font-mono text-slate-500">$</span>
                <input
                  id="max-cost-unit"
                  type="number"
                  step="0.25"
                  min="0.5"
                  max="10"
                  value={maxCostPerUnit}
                  onChange={(e) => setMaxCostPerUnit(e.target.value)}
                  disabled={missionStatus !== 'running'}
                  className="w-20 rounded bg-[#0B0D12] border border-[#262C3A] pl-4 pr-6 py-1 text-xs font-mono text-slate-100 focus:outline-none disabled:opacity-45"
                />
                <span className="absolute right-1.5 text-[10px] font-mono text-slate-500">/u</span>
              </div>
              <button
                type="button"
                onClick={() => onInjectBudgetCut(maxCostPerUnit)}
                disabled={missionStatus !== 'running'}
                className="rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-2.5 py-1 text-[11px] font-medium text-amber-300 disabled:opacity-40"
              >
                Apply
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <select
              value={selectedAgentId}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              disabled={livingAgents.length === 0 || missionStatus !== 'running'}
              aria-label="Select Target Agent"
              className="w-full appearance-none rounded-md bg-[#171B24] border border-[#262C3A] pl-2.5 pr-7 py-2 text-xs text-slate-200 focus:outline-none disabled:opacity-45 cursor-pointer"
            >
              {livingAgents.length === 0 ? (
                <option value="">No active agents</option>
              ) : (
                livingAgents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id.toUpperCase()} — {a.name}
                  </option>
                ))
              )}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
          </div>

          <button
            type="button"
            onClick={() => onInjectFailure(selectedAgentId)}
            disabled={!selectedAgentId || missionStatus !== 'running'}
            className="inline-flex items-center gap-1.5 rounded-md bg-rose-600 hover:bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40 transition-colors shrink-0"
          >
            <Skull className="h-3.5 w-3.5" />
            <span>Inject Failure</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
