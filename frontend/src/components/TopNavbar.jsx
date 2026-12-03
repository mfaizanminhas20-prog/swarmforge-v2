import React, { useState } from 'react';
import { Play, Sparkles, Loader2, Server, Sun, Moon } from 'lucide-react';

export default function TopNavbar({
  mission,
  missionStatus,
  wsStatus,
  geminiStatus,
  isLaunching,
  remoteAgentsCount = 0,
  workspaces = [],
  currentWorkspace = 'default',
  templates = [],
  onChangeWorkspace,
  onCreateWorkspace,
  theme = 'carbon',
  onToggleTheme,
  onLaunchMission,
}) {
  const [missionInput, setMissionInput] = useState(
    mission || 'Build and launch an AI-powered SaaS MVP'
  );
  const [useGemini, setUseGemini] = useState(true);
  const [useRemoteAgents, setUseRemoteAgents] = useState(false);
  const [maxBudget, setMaxBudget] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    onLaunchMission({
      missionText: missionInput,
      fixture: 'demo_wide',
      useGemini,
      useRemoteAgents,
      templateId: selectedTemplateId || null,
      maxMissionCost: maxBudget ? Number(maxBudget) : null,
    });
  };

  const isConnected = wsStatus === 'connected';

  return (
    <header className="sf-panel h-14 shrink-0 border-t-0 border-x-0 px-4 flex items-center justify-between gap-4">
      {/* Brand */}
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="h-6 w-6 rounded-md bg-orange-500 flex items-center justify-center text-[11px] font-bold text-white tracking-tighter">
          SF
        </div>
        <span className="text-sm font-semibold tracking-wide sf-text">
          SWARMFORGE
        </span>
        <select
          value={currentWorkspace}
          onChange={(e) => {
            if (e.target.value === '__new__') {
              const name = window.prompt('New client / workspace name:');
              if (name?.trim()) onCreateWorkspace?.(name.trim());
            } else {
              onChangeWorkspace?.(e.target.value);
            }
          }}
          aria-label="Workspace"
          className="hidden md:inline-block rounded sf-card px-2 py-0.5 text-[11px] sf-text focus:outline-none cursor-pointer"
        >
          {workspaces.map((ws) => (
            <option key={ws.id} value={ws.id}>
              {ws.name}
            </option>
          ))}
          <option value="__new__">+ New Client Workspace</option>
        </select>
      </div>

      {/* Command Input */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-1 max-w-2xl items-center gap-1.5 rounded-lg sf-inset p-1 focus-within:border-orange-500/70 transition-colors"
      >
        <input
          type="text"
          value={missionInput}
          onChange={(e) => {
            setMissionInput(e.target.value);
            if (selectedTemplateId) setSelectedTemplateId('');
          }}
          placeholder="Describe a mission to decompose and execute..."
          className="flex-1 bg-transparent px-2.5 py-1 text-xs sf-text placeholder:opacity-50 focus:outline-none min-w-[140px]"
        />

        {templates.length > 0 && (
          <select
            value={selectedTemplateId}
            onChange={(e) => {
              const tid = e.target.value;
              setSelectedTemplateId(tid);
              const tpl = templates.find((t) => t.id === tid);
              if (tpl) setMissionInput(tpl.mission);
            }}
            aria-label="Template"
            className="hidden lg:inline-block rounded sf-card px-2 py-1 text-[11px] sf-text focus:outline-none cursor-pointer max-w-[130px]"
          >
            <option value="">Custom Prompt</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                Tpl: {t.name}
              </option>
            ))}
          </select>
        )}

        <input
          type="number"
          min="1"
          step="1"
          value={maxBudget}
          onChange={(e) => setMaxBudget(e.target.value)}
          placeholder="Max $"
          title="Hard mission cost kill-switch ($)"
          className="hidden sm:block w-16 rounded sf-card px-2 py-1 text-[11px] font-mono sf-text placeholder:opacity-50 focus:outline-none"
        />

        <button
          type="button"
          onClick={() => setUseRemoteAgents((v) => !v)}
          title="Include registered external HTTP webhook agents"
          className={`hidden sm:inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
            useRemoteAgents
              ? 'bg-indigo-500/15 text-indigo-500 border-indigo-500/35'
              : 'sf-card sf-muted'
          }`}
        >
          <Server className="h-3 w-3" />
          <span>+ Remote{remoteAgentsCount > 0 ? ` · ${remoteAgentsCount}` : ''}</span>
        </button>

        <button
          type="button"
          onClick={() => setUseGemini((v) => !v)}
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium border transition-colors ${
            useGemini
              ? 'bg-orange-500/15 text-orange-500 border-orange-500/35'
              : 'sf-card sf-muted'
          }`}
        >
          <Sparkles className="h-3 w-3" />
          <span className="hidden sm:inline">{useGemini ? 'AI Plan' : 'Preset'}</span>
        </button>

        <button
          type="submit"
          disabled={isLaunching}
          className="sf-accent-btn inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold disabled:opacity-60 transition-colors"
        >
          {isLaunching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3 w-3 fill-white" />
          )}
          <span>{missionStatus === 'running' ? 'Restart' : 'Launch'}</span>
        </button>
      </form>

      {/* Theme Toggle + Status */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'carbon' ? 'Switch to Light Studio' : 'Switch to Carbon Dark'}
          className="sf-card rounded-md p-1.5 sf-muted hover:opacity-80 transition-opacity"
        >
          {theme === 'carbon' ? (
            <Sun className="h-3.5 w-3.5 text-amber-400" />
          ) : (
            <Moon className="h-3.5 w-3.5 text-orange-600" />
          )}
        </button>

        <div className="flex items-center gap-2 rounded-md sf-card px-2.5 py-1 text-[11px] font-medium sf-text">
        <span
          className={`h-2 w-2 rounded-full ${
            !isConnected
              ? 'bg-rose-500'
              : geminiStatus === 'fallback'
              ? 'bg-amber-400'
              : 'bg-emerald-500'
          }`}
        />
        <span className="hidden sm:inline">
          {!isConnected
            ? 'Disconnected'
            : geminiStatus === 'fallback'
            ? 'Gemini Fallback'
            : 'Gemini Connected'}
        </span>
      </div>
      </div>
    </header>
  );
}
