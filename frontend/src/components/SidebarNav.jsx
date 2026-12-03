import React from 'react';
import {
  LayoutDashboard,
  GanttChart,
  BarChart3,
  Plug,
  History,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'control', label: 'Control Plane', icon: LayoutDashboard },
  { id: 'gantt', label: 'Gantt Timeline', icon: GanttChart },
  { id: 'arena', label: 'Algorithm Arena', icon: BarChart3 },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'history', label: 'Audit & History', icon: History },
];

export default function SidebarNav({ activeView, onChangeView }) {
  return (
    <aside className="sf-panel w-14 lg:w-52 shrink-0 flex flex-col justify-between border-t-0 border-l-0 border-b-0 py-3 px-2">
      <nav className="space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              title={item.label}
              className={`w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'bg-orange-500/15 text-orange-500 border border-orange-500/35'
                  : 'sf-muted hover:opacity-80 border border-transparent'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden lg:inline truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="hidden lg:block px-2.5 pt-3 border-t border-[var(--sf-border)] text-[11px] sf-muted">
        <div className="font-medium sf-text">SWARMFORGE</div>
        <div className="mt-0.5">Enterprise Orchestrator</div>
      </div>
    </aside>
  );
}
