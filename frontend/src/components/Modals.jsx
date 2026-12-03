import React, { useState } from 'react';
import {
  X,
  Trophy,
  AlertOctagon,
  PlusCircle,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';
import { SKILL_VOCABULARY } from '../utils/dagLayout';

export function MissionSummaryModal({ summary, onClose }) {
  if (!summary) return null;
  const isSuccess = summary.status === 'done';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 border border-slate-600/60 animate-fade-in-up">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-xl border ${
                isSuccess
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                  : 'bg-red-500/20 border-red-400/40 text-red-300'
              }`}
            >
              {isSuccess ? (
                <Trophy className="h-6 w-6" />
              ) : (
                <AlertOctagon className="h-6 w-6" />
              )}
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">
                {isSuccess ? 'Mission Accomplished' : 'Mission Halted'}
              </h3>
              <p className="text-xs text-slate-400">
                {isSuccess
                  ? 'All DAG tasks completed and verified'
                  : 'Autonomous recovery exhausted'}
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

        {isSuccess ? (
          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/70 p-3">
              <div className="text-[11px] text-slate-400 uppercase">Total Time</div>
              <div className="font-mono text-xl font-bold text-cyan-300 mt-0.5">
                {Number(summary.total_time ?? 0).toFixed(2)}s
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/70 p-3">
              <div className="text-[11px] text-slate-400 uppercase">Actual Cost</div>
              <div className="font-mono text-xl font-bold text-emerald-300 mt-0.5">
                ${Number(summary.actual_cost ?? 0).toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/70 p-3">
              <div className="text-[11px] text-slate-400 uppercase">Wasted Cost</div>
              <div className="font-mono text-xl font-bold text-amber-300 mt-0.5">
                ${Number(summary.wasted_cost ?? 0).toFixed(2)}
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/75 border border-slate-700/70 p-3">
              <div className="text-[11px] text-slate-400 uppercase">Recovered</div>
              <div className="font-mono text-xl font-bold text-white mt-0.5">
                {summary.failures_recovered ?? 0} failure(s)
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-red-950/50 border border-red-500/40 p-3.5 text-sm text-red-100 mb-5">
            {summary.reason}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 py-2.5 text-sm font-bold text-slate-950 hover:brightness-110 transition-all"
        >
          Return to Dashboard
        </button>
      </div>
    </div>
  );
}

export function AddTaskModal({ open, tasks, onClose, onSubmit }) {
  const [id, setId] = useState(`t_extra_${Math.floor(Math.random() * 90 + 10)}`);
  const [name, setName] = useState('Zero-Trust Security Audit');
  const [skill, setSkill] = useState('security');
  const [estTime, setEstTime] = useState(3);
  const [estCost, setEstCost] = useState(6);
  const [priority, setPriority] = useState('high');
  const [deps, setDeps] = useState([]);

  if (!open) return null;

  const toggleDep = (tid) => {
    setDeps((prev) =>
      prev.includes(tid) ? prev.filter((x) => x !== tid) : [...prev, tid]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await onSubmit({
      id: id.trim(),
      name: name.trim(),
      required_skill: skill,
      est_time: Number(estTime),
      est_cost: Number(estCost),
      priority,
      deps,
    });
    if (ok) {
      setId(`t_extra_${Math.floor(Math.random() * 90 + 10)}`);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="glass-panel w-full max-w-lg rounded-2xl p-6 border border-slate-600/60 space-y-4 animate-fade-in-up"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <PlusCircle className="h-5 w-5 text-cyan-300" />
            <h3 className="text-base font-bold text-white">
              Inject Dynamic Task
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Task ID
            </label>
            <input
              required
              value={id}
              onChange={(e) => setId(e.target.value)}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Required Skill
            </label>
            <select
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            >
              {SKILL_VOCABULARY.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1">
            Task Name
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Est. Time (s)
            </label>
            <input
              type="number"
              min="1"
              max="20"
              step="0.5"
              value={estTime}
              onChange={(e) => setEstTime(e.target.value)}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Est. Cost ($)
            </label>
            <input
              type="number"
              min="1"
              step="0.5"
              value={estCost}
              onChange={(e) => setEstCost(e.target.value)}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs font-mono text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-400 mb-1">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value="high">high</option>
              <option value="medium">medium</option>
              <option value="low">low</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-400 mb-1.5">
            Dependencies
          </label>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto custom-scrollbar">
            {tasks.map((t) => {
              const active = deps.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleDep(t.id)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-mono border transition-all ${
                    active
                      ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50'
                      : 'bg-slate-900/80 text-slate-400 border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {t.id}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:brightness-110"
          >
            Inject & Replan
          </button>
        </div>
      </form>
    </div>
  );
}

export function CompareModal({ open, comparison, onClose }) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="glass-panel w-full max-w-lg rounded-2xl p-6 border border-slate-600/60 animate-fade-in-up">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <BarChart3 className="h-5 w-5 text-emerald-300" />
            <div>
              <h3 className="text-base font-bold text-white">
                Scheduler Benchmark: Greedy vs FCFS
              </h3>
              <p className="text-xs text-slate-400">
                Fixture: {comparison?.fixture || 'loading...'}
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

        {!comparison ? (
          <div className="py-8 text-center text-sm text-slate-400">
            Fetching scheduler comparison from backend...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/40 p-4">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-300 uppercase mb-2">
                  <span>SWARMFORGE Greedy</span>
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div className="font-mono text-2xl font-extrabold text-white">
                  {Number(comparison.greedy?.makespan ?? 0).toFixed(2)}s
                </div>
                <div className="font-mono text-xs text-slate-300 mt-1">
                  Cost: ${Number(comparison.greedy?.total_cost ?? 0).toFixed(2)}
                </div>
              </div>

              <div className="rounded-xl bg-slate-900/75 border border-slate-700/70 p-4">
                <div className="text-xs font-bold text-slate-400 uppercase mb-2">
                  FCFS Baseline
                </div>
                <div className="font-mono text-2xl font-extrabold text-slate-300">
                  {Number(comparison.fcfs?.makespan ?? 0).toFixed(2)}s
                </div>
                <div className="font-mono text-xs text-slate-400 mt-1">
                  Cost: ${Number(comparison.fcfs?.total_cost ?? 0).toFixed(2)}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/30 p-3.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-cyan-200">
                Optimization Gain over FCFS
              </span>
              <div className="flex items-center gap-3 font-mono text-sm font-bold">
                <span className="text-emerald-300">
                  {comparison.improvement?.time_pct ?? 0}% faster
                </span>
                <span className="text-cyan-300">
                  {comparison.improvement?.cost_pct ?? 0}% cheaper
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
