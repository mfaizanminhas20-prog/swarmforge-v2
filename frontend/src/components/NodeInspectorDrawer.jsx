import React from 'react';
import {
  X,
  Flame,
  Clock,
  Cpu,
  CheckCircle2,
  GitMerge,
  FileCode2,
} from 'lucide-react';

export default function NodeInspectorDrawer({
  task,
  agent,
  cpm,
  onToggleApproval,
  onClose,
}) {
  if (!task) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-sm sf-panel border-y-0 border-r-0 shadow-2xl p-5 flex flex-col justify-between animate-fade-in-up">
      <div className="space-y-4 overflow-y-auto custom-scrollbar pr-1">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-orange-500 bg-orange-500/15 border border-orange-500/30 rounded px-2 py-0.5">
                {task.id.toUpperCase()}
              </span>
              {cpm?.critical && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-amber-500 bg-amber-500/15 border border-amber-500/30 rounded px-2 py-0.5">
                  <Flame className="h-3 w-3" /> Critical Path
                </span>
              )}
            </div>
            <h3 className="text-base font-bold sf-text mt-2">{task.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 sf-muted hover:opacity-80"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Core Metadata */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="sf-card rounded-lg p-3">
            <div className="text-[10px] uppercase sf-muted">Status</div>
            <div className="font-mono font-bold sf-text mt-0.5 uppercase">
              {task.status}
            </div>
          </div>
          <div className="sf-card rounded-lg p-3">
            <div className="text-[10px] uppercase sf-muted">Skill</div>
            <div className="font-mono font-bold text-orange-500 mt-0.5">
              {task.required_skill}
            </div>
          </div>
          <div className="sf-card rounded-lg p-3">
            <div className="text-[10px] uppercase sf-muted">Priority</div>
            <div className="font-mono font-bold text-amber-500 mt-0.5 uppercase">
              {task.priority || 'medium'}
            </div>
          </div>
          <div className="sf-card rounded-lg p-3">
            <div className="text-[10px] uppercase sf-muted">Assigned Agent</div>
            <div className="font-semibold text-emerald-500 mt-0.5 truncate">
              {agent ? `${agent.name} (${agent.id})` : task.agent_id || 'Unassigned'}
            </div>
          </div>
        </div>

        {/* Dependencies */}
        <div className="rounded-xl bg-slate-800/60 border border-slate-700/60 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <GitMerge className="h-3.5 w-3.5 text-cyan-400" />
            <span>Dependencies</span>
          </div>
          {!task.deps || task.deps.length === 0 ? (
            <p className="text-xs text-slate-400">Root task (no prerequisites)</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {task.deps.map((d) => (
                <span
                  key={d}
                  className="rounded-md bg-slate-900 border border-slate-700 px-2 py-0.5 font-mono text-xs text-slate-200"
                >
                  {d}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* CPM Metrics */}
        {cpm && (
          <div className="rounded-xl bg-slate-800/60 border border-slate-700/60 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <Clock className="h-3.5 w-3.5 text-amber-400" />
              <span>CPM Schedule Analysis</span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-xs">
              <div className="rounded-lg bg-slate-900/80 p-2">
                <div className="text-[10px] text-slate-400">ES / EF</div>
                <div className="text-slate-100 mt-0.5">
                  {cpm.es.toFixed(1)} → {cpm.ef.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/80 p-2">
                <div className="text-[10px] text-slate-400">LS / LF</div>
                <div className="text-slate-100 mt-0.5">
                  {cpm.ls.toFixed(1)} → {cpm.lf.toFixed(1)}
                </div>
              </div>
              <div className="rounded-lg bg-slate-900/80 p-2">
                <div className="text-[10px] text-slate-400">Float</div>
                <div
                  className={`mt-0.5 font-bold ${
                    cpm.critical ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {cpm.float.toFixed(1)}s
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Chained Upstream Dependency Outputs */}
        {task.dependency_outputs &&
          Object.keys(task.dependency_outputs).length > 0 && (
            <div className="rounded-xl bg-slate-800/60 border border-slate-700/60 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-slate-200">
                Upstream Context Chained
              </div>
              <div className="space-y-1.5">
                {Object.entries(task.dependency_outputs).map(([depId, text]) => (
                  <div
                    key={depId}
                    className="rounded bg-slate-900/80 border border-slate-700/60 p-2 text-[11px] text-slate-300"
                  >
                    <span className="font-mono font-semibold text-orange-400 mr-1.5">
                      {depId}:
                    </span>
                    <span>{text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        {/* Execution Output Artifact */}
        <div className="rounded-xl bg-slate-800/60 border border-slate-700/60 p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <FileCode2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>Task Output Artifact</span>
          </div>
          {task.output ? (
            <div className="rounded-lg bg-emerald-950/40 border border-emerald-500/35 p-2.5 text-xs text-emerald-100 flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{task.output}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Cpu className="h-3.5 w-3.5" />
              <span>Artifact will appear once task execution completes.</span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {onToggleApproval && task.status !== 'done' && (
          <button
            type="button"
            onClick={() => onToggleApproval(task.id)}
            className={`w-full rounded-lg py-2 text-xs font-semibold border transition-colors ${
              task.requires_approval
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                : 'sf-card sf-text hover:opacity-85'
            }`}
          >
            {task.requires_approval
              ? 'Approval Gate: ON (Click to Disable)'
              : 'Require Human Approval Gate'}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-lg sf-card py-2.5 text-xs font-semibold sf-text hover:opacity-85"
        >
          Close Inspector
        </button>
      </div>
    </div>
  );
}
