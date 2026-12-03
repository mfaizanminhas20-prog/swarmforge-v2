import React, { useEffect, useRef, useState } from 'react';
import { Terminal, Trash2, ArrowDownToLine } from 'lucide-react';

const LEVEL_STYLES = {
  cyan: 'text-indigo-300',
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
  red: 'text-rose-400',
  info: 'text-slate-400',
};

export default function BottomPanel({
  logs,
  makespan,
  totalCost,
  actualCost,
  wastedCost,
  utilization,
  agents,
  missionStatus,
  failuresRecovered,
  onClearLogs,
}) {
  const scrollRef = useRef(null);
  const [autoScroll, setAutoScroll] = useState(true);

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const livingAgents = agents.filter((a) => a.status !== 'dead');
  const busyAgents = livingAgents.filter((a) => a.status === 'busy');
  const displayCost = missionStatus === 'done' && actualCost > 0 ? actualCost : totalCost;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 h-[196px] shrink-0">
      {/* Execution Log */}
      <div className="sf-panel lg:col-span-7 flex flex-col rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#222733]">
          <div className="flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              Event Stream
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {logs.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-mono border transition-colors ${
                autoScroll
                  ? 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                  : 'bg-[#171B24] text-slate-400 border-[#262C3A]'
              }`}
            >
              <ArrowDownToLine className="h-2.5 w-2.5" />
              <span>Follow</span>
            </button>
            <button
              type="button"
              onClick={onClearLogs}
              title="Clear logs"
              className="rounded bg-[#171B24] hover:bg-[#222733] border border-[#262C3A] p-1 text-slate-400 hover:text-slate-200"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto custom-scrollbar sf-inset border-x-0 border-b-0 px-3 py-2 font-mono text-[11px] leading-relaxed space-y-0.5"
        >
          {logs.length === 0 ? (
            <div className="sf-muted py-4 text-center">No events yet.</div>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="flex items-start gap-2">
                <span className="sf-muted shrink-0 tabular-nums">
                  {entry.time}
                </span>
                <span
                  className={`shrink-0 w-14 font-semibold uppercase ${
                    LEVEL_STYLES[entry.level] || LEVEL_STYLES.info
                  }`}
                >
                  {entry.tag}
                </span>
                <span className="sf-text break-words">{entry.message}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* 3 Metric Cards */}
      <div className="lg:col-span-5 grid grid-cols-3 gap-2.5">
        <div className="sf-panel rounded-lg p-3.5 flex flex-col justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider sf-muted">
            Makespan
          </span>
          <div className="font-mono text-2xl font-bold sf-text tabular-nums">
            {Number(makespan ?? 0).toFixed(1)}
            <span className="text-xs font-normal sf-muted ml-0.5">s</span>
          </div>
          <span className="text-[11px] sf-muted truncate">
            {missionStatus === 'done' ? 'Completed' : 'Projected finish'}
          </span>
        </div>

        <div className="sf-panel rounded-lg p-3.5 flex flex-col justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider sf-muted">
            Total Cost
          </span>
          <div className="font-mono text-2xl font-bold sf-text tabular-nums">
            <span className="text-sm font-normal sf-muted mr-0.5">$</span>
            {Number(displayCost ?? 0).toFixed(2)}
          </div>
          <span className="text-[11px] sf-muted truncate font-mono">
            {wastedCost > 0
              ? `+$${Number(wastedCost).toFixed(2)} wasted`
              : `${failuresRecovered} recovered`}
          </span>
        </div>

        <div className="sf-panel rounded-lg p-3.5 flex flex-col justify-between">
          <span className="text-[11px] font-medium uppercase tracking-wider sf-muted">
            Utilization
          </span>
          <div className="font-mono text-2xl font-bold sf-text tabular-nums">
            {utilization}
            <span className="text-xs font-normal sf-muted ml-0.5">%</span>
          </div>
          <span className="text-[11px] sf-muted truncate font-mono">
            {busyAgents.length}/{livingAgents.length} busy
          </span>
        </div>
      </div>
    </section>
  );
}
