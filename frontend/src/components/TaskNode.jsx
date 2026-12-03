import React, { memo } from 'react';
import { Handle, Position } from 'reactflow';
import {
  Server,
  ShieldCheck,
  Database,
  TestTube2,
  Palette,
  Search,
  Compass,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Lock,
  Loader2,
} from 'lucide-react';

const SKILL_ICON = {
  backend: Server,
  security: ShieldCheck,
  database: Database,
  testing: TestTube2,
  design: Palette,
  research: Search,
  planning: Compass,
  writing: FileText,
};

const STATUS_STYLE = {
  blocked: {
    container: 'bg-[#171B24] border-[#262C3A] text-slate-300',
    badge: 'bg-[#222733] text-slate-400',
    label: 'Blocked',
    bar: 'bg-slate-600',
  },
  ready: {
    container: 'bg-[#171B24] border-slate-500/60 text-slate-100',
    badge: 'bg-indigo-500/15 text-indigo-300',
    label: 'Ready',
    bar: 'bg-indigo-500',
  },
  running: {
    container: 'bg-[#1A1814] border-amber-500/75 text-amber-50',
    badge: 'bg-amber-500/15 text-amber-300',
    label: 'Running',
    bar: 'bg-amber-500',
  },
  done: {
    container: 'bg-[#121D1A] border-emerald-500/65 text-emerald-50',
    badge: 'bg-emerald-500/15 text-emerald-300',
    label: 'Done',
    bar: 'bg-emerald-500',
  },
  failed: {
    container: 'bg-[#201417] border-rose-500/80 text-rose-50',
    badge: 'bg-rose-500/20 text-rose-300',
    label: 'Failed',
    bar: 'bg-rose-500',
  },
};

function TaskNode({ data }) {
  const status = data.status || 'blocked';
  const style = STATUS_STYLE[status] || STATUS_STYLE.blocked;
  const SkillIcon = SKILL_ICON[data.required_skill] || Server;

  return (
    <div
      className={`w-[244px] rounded-lg border px-3 py-2.5 transition-colors duration-200 shadow-sm ${style.container}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !rounded-full !border !border-[#0B0D12] !bg-slate-400"
      />

      {/* Top Row */}
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5">
          <SkillIcon className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-mono text-[11px] font-semibold text-slate-200">
            {data.id.toUpperCase()}
          </span>
          {data.isCritical && (
            <span className="rounded bg-amber-500/15 px-1 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
              CPM
            </span>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${style.badge}`}
        >
          {status === 'running' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
          {status === 'done' && <CheckCircle2 className="h-2.5 w-2.5" />}
          {status === 'failed' && <AlertTriangle className="h-2.5 w-2.5" />}
          {status === 'blocked' && <Lock className="h-2.5 w-2.5" />}
          {status === 'ready' && <Clock className="h-2.5 w-2.5" />}
          <span>{style.label}</span>
        </span>
      </div>

      {/* Title */}
      <h3 className="text-xs font-semibold text-slate-100 truncate mb-1.5">
        {data.name}
      </h3>

      {/* Meta */}
      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-2">
        <span>{data.required_skill}</span>
        <div className="flex items-center gap-1.5">
          <span className="uppercase">{data.priority}</span>
          {data.agentId && (
            <span className="rounded bg-[#0B0D12] border border-[#262C3A] px-1.5 py-0.5 text-slate-300">
              {data.agentId}
            </span>
          )}
        </div>
      </div>

      {/* Progress */}
      <div className="space-y-1">
        <div className="h-1 w-full overflow-hidden rounded-full bg-[#0B0D12]">
          <div
            className={`h-full transition-all duration-300 ${style.bar}`}
            style={{
              width: `${
                status === 'done'
                  ? 100
                  : status === 'running'
                  ? Math.max(8, Math.round(data.progress || 0))
                  : 0
              }%`,
            }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
          <span>
            {data.wastedCost != null
              ? `Wasted $${Number(data.wastedCost).toFixed(2)}`
              : `${data.estTime ?? 0}s · $${data.estCost ?? 0}`}
          </span>
          <span>
            {status === 'running'
              ? `${Math.round(data.progress || 0)}%`
              : status === 'done'
              ? '100%'
              : data.floatSeconds != null
              ? `${data.floatSeconds.toFixed(1)}s float`
              : ''}
          </span>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !rounded-full !border !border-[#0B0D12] !bg-slate-400"
      />
    </div>
  );
}

export default memo(TaskNode);
