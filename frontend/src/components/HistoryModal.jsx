import React from 'react';
import { X, History, Download, CheckCircle2, AlertOctagon } from 'lucide-react';

export default function HistoryModal({
  open,
  runs,
  hasActiveMission,
  onExportReport,
  onClose,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-xl rounded-2xl p-6 border border-slate-600/60 animate-fade-in-up space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-cyan-300" />
            <div>
              <h3 className="text-base font-bold text-white">
                Mission History & Audit Export
              </h3>
              <p className="text-xs text-slate-400">
                Completed & failed runs recorded during this session
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto custom-scrollbar space-y-2">
          {runs.length === 0 ? (
            <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-6 text-center text-xs text-slate-400">
              No completed mission runs yet. Run a mission to record it here.
            </div>
          ) : (
            runs.map((run) => (
              <div
                key={run.mission_id}
                className="rounded-xl bg-slate-900/75 border border-slate-700/70 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {run.status === 'done' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertOctagon className="h-3.5 w-3.5 text-red-400 shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-white truncate">
                      {run.mission}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 mt-1">
                    {run.mission_id} · {run.tasks_total} tasks · {run.source}
                  </div>
                </div>

                <div className="text-right font-mono text-xs shrink-0">
                  <div className="text-cyan-300 font-bold">{run.total_time}s</div>
                  <div className="text-emerald-300 text-[11px]">
                    ${run.actual_cost}
                    {run.failures_recovered > 0
                      ? ` · ${run.failures_recovered} rec`
                      : ''}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={!hasActiveMission}
            onClick={onExportReport}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Current Report (JSON)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
