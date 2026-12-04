import React, { useEffect, useState } from 'react';
import {
  Globe,
  Key,
  Terminal,
  Plus,
  Trash2,
  Copy,
  Check,
  Cpu,
} from 'lucide-react';

export default function IntegrationsView({
  remoteAgents,
  apiKeys,
  webhooks = [],
  schedules = [],
  onFetchRemoteAgents,
  onRegisterAgent,
  onDeleteAgent,
  onFetchKeys,
  onCreateKey,
  onDeleteKey,
  onAddWebhook,
  onTestWebhook,
  onDeleteWebhook,
  onCreateSchedule,
  onDeleteSchedule,
}) {
  const [agentId, setAgentId] = useState('ext_langgraph_1');
  const [agentName, setAgentName] = useState('LangGraph Research Worker');
  const [skillsText, setSkillsText] = useState('research, planning, writing');
  const [endpointUrl, setEndpointUrl] = useState('http://localhost:9001/execute');
  const [costPerUnit, setCostPerUnit] = useState('2.0');

  const [keyLabel, setKeyLabel] = useState('Production LangGraph App');
  const [planTier, setPlanTier] = useState('pro');
  const [newlyCreatedKey, setNewlyCreatedKey] = useState(null);
  const [keyError, setKeyError] = useState(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookStatus, setWebhookStatus] = useState(null);
  const [schedName, setSchedName] = useState('Daily Security & API Audit');
  const [schedMission, setSchedMission] = useState('Run security audit and health validation');
  const [schedInterval, setSchedInterval] = useState('60');
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    onFetchRemoteAgents?.();
    onFetchKeys?.();
  }, [onFetchRemoteAgents, onFetchKeys]);

  const handleCopy = (id, text) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const skills = skillsText
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const ok = await onRegisterAgent({
      id: agentId.trim(),
      name: agentName.trim(),
      skills,
      endpoint_url: endpointUrl.trim(),
      speed: 1.0,
      cost_per_unit: Number(costPerUnit),
    });
    if (ok) {
      setAgentId(`ext_worker_${Math.floor(Math.random() * 90 + 10)}`);
    }
  };

  const handleGenerateKey = async (e) => {
    e.preventDefault();
    setKeyError(null);
    const res = await onCreateKey(keyLabel.trim() || 'External Client', planTier);
    if (res?.key) {
      setNewlyCreatedKey(res.key.key_value);
    } else if (res?.error) {
      setKeyError(res.error);
    }
  };

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        swarmforge: {
          command: 'python',
          args: ['mcp_server/server.py'],
          env: { SWARMFORGE_API_URL: 'http://127.0.0.1:8000' },
        },
      },
    },
    null,
    2
  );

  const sdkSnippet = `from sdk.swarmforge_client import SwarmClient

client = SwarmClient(
    base_url="http://127.0.0.1:8000",
    api_key="${newlyCreatedKey || 'sf_live_your_key'}"
)

client.register_agent(
    agent_id="crew_agent_1",
    name="CrewAI Backend Specialist",
    skills=["backend", "database", "security"],
    endpoint_url="http://localhost:9001/execute",
)
client.create_and_start_mission("Build and audit payment API")`;

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
      <div className="flex items-center justify-between border-b border-[#222733] pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            External Agent Integrations, SDK & Free Local MCP
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Connect LangGraph, CrewAI, AutoGen, or any HTTP worker to SWARMFORGE.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* 1. Register Remote Webhook Agent */}
        <div className="sf-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Globe className="h-4 w-4 text-indigo-400" />
            <span>Register Remote HTTP / Webhook Agent</span>
          </div>

          <form onSubmit={handleRegister} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Agent ID</label>
                <input
                  required
                  value={agentId}
                  onChange={(e) => setAgentId(e.target.value)}
                  className="w-full rounded-md bg-[#0B0D12] border border-[#262C3A] px-2.5 py-1.5 font-mono text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Cost ($/unit)</label>
                <input
                  type="number"
                  step="0.25"
                  value={costPerUnit}
                  onChange={(e) => setCostPerUnit(e.target.value)}
                  className="w-full rounded-md bg-[#0B0D12] border border-[#262C3A] px-2.5 py-1.5 font-mono text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Display Name</label>
              <input
                required
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                className="w-full rounded-md bg-[#0B0D12] border border-[#262C3A] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Webhook Endpoint URL (POST)
              </label>
              <input
                required
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                className="w-full rounded-md bg-[#0B0D12] border border-[#262C3A] px-2.5 py-1.5 font-mono text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Skills (comma-separated)
              </label>
              <input
                required
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="w-full rounded-md bg-[#0B0D12] border border-[#262C3A] px-2.5 py-1.5 font-mono text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-500 hover:bg-indigo-400 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Register Worker</span>
            </button>
          </form>

          {/* Registered List */}
          <div className="pt-2 border-t border-[#222733] space-y-1.5">
            <div className="text-[11px] font-medium text-slate-400">
              Registered Remote Workers ({remoteAgents.length})
            </div>
            {remoteAgents.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">
                No remote workers registered yet.
              </div>
            ) : (
              remoteAgents.map((ra) => (
                <div
                  key={ra.id}
                  className="sf-card rounded-md px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 truncate">
                      {ra.name}{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        ({ra.id})
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 truncate">
                      {ra.endpoint_url} · [{(ra.skills || []).join(', ')}]
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAgent(ra.id)}
                    className="p-1 text-slate-400 hover:text-rose-400"
                    title="Unregister"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 2. API Keys */}
        <div className="sf-panel rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
            <Key className="h-4 w-4 text-amber-400" />
            <span>Workspace API Keys</span>
          </div>

          <form onSubmit={handleGenerateKey} className="flex items-center gap-2 text-xs">
            <input
              value={keyLabel}
              onChange={(e) => setKeyLabel(e.target.value)}
              placeholder="Key label (e.g. Customer App)"
              className="flex-1 rounded-md sf-inset px-2.5 py-1.5 sf-text focus:outline-none"
            />
            <select
              value={planTier}
              onChange={(e) => setPlanTier(e.target.value)}
              className="rounded-md sf-card px-2 py-1.5 text-xs sf-text focus:outline-none"
            >
              <option value="starter">Starter (20 rpm)</option>
              <option value="pro">Pro (60 rpm)</option>
              <option value="agency">Agency (240 rpm)</option>
            </select>
            <button
              type="submit"
              className="sf-accent-btn rounded-md px-3 py-1.5 font-semibold shrink-0"
            >
              Generate Key
            </button>
          </form>

          {keyError && (
            <div className="rounded-md bg-rose-500/10 border border-rose-500/35 p-2 text-xs text-rose-300">
              {keyError}
            </div>
          )}

          {newlyCreatedKey && (
            <div className="rounded-md bg-emerald-500/10 border border-emerald-500/30 p-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-emerald-300 truncate">
                {newlyCreatedKey}
              </span>
              <button
                type="button"
                onClick={() => handleCopy('newkey', newlyCreatedKey)}
                className="inline-flex items-center gap-1 text-[11px] text-emerald-200 hover:text-white shrink-0"
              >
                {copiedId === 'newkey' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === 'newkey' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          )}

          <div className="space-y-1.5 pt-1">
            {apiKeys.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">
                No API keys generated yet.
              </div>
            ) : (
              apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="sf-card rounded-md px-3 py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-medium sf-text">
                      {k.label}{' '}
                      <span className="ml-1 rounded sf-inset px-1.5 py-0.5 font-mono text-[9px] uppercase text-orange-400">
                        {k.plan_tier || 'pro'}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] sf-muted">
                      {k.masked_key} · {k.usage_count ?? 0}/{k.monthly_quota ?? 2000} calls
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteKey(k.id)}
                    className="p-1 text-slate-400 hover:text-rose-400"
                    title="Revoke"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 3. MCP Server */}
        <div className="sf-panel rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold sf-text">
              <Cpu className="h-4 w-4 text-emerald-500" />
              <span>MCP Server Configuration</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('mcp', mcpSnippet)}
              className="inline-flex items-center gap-1 rounded bg-[#171B24] border border-[#262C3A] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
            >
              {copiedId === 'mcp' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedId === 'mcp' ? 'Copied' : 'Copy JSON'}</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Add this to Claude Desktop, Cursor, or Antigravity MCP config to expose{' '}
            <code className="text-slate-200">plan_mission</code>,{' '}
            <code className="text-slate-200">start_mission</code>,{' '}
            <code className="text-slate-200">compare_algorithms</code>, and{' '}
            <code className="text-slate-200">register_remote_agent</code>:
          </p>
          <pre className="rounded-md bg-[#0B0D12] border border-[#222733] p-3 font-mono text-[11px] text-slate-300 overflow-x-auto">
            {mcpSnippet}
          </pre>
        </div>

        {/* 4. Python SDK */}
        <div className="sf-panel rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Terminal className="h-4 w-4 text-indigo-400" />
              <span>Python SDK (LangGraph / CrewAI / Custom)</span>
            </div>
            <button
              type="button"
              onClick={() => handleCopy('sdk', sdkSnippet)}
              className="inline-flex items-center gap-1 rounded bg-[#171B24] border border-[#262C3A] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
            >
              {copiedId === 'sdk' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copiedId === 'sdk' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            Run <code className="text-slate-200">uvicorn sdk.example_worker:app --port 9001</code>{' '}
            or embed <code className="text-slate-200">SwarmClient</code> in your existing agent app:
          </p>
          <pre className="rounded-md bg-[#0B0D12] border border-[#222733] p-3 font-mono text-[11px] text-slate-300 overflow-x-auto">
            {sdkSnippet}
          </pre>
        </div>

        {/* 5. Completion Webhooks (Slack / Discord / n8n / Zapier) */}
        <div className="sf-panel rounded-lg p-4 space-y-2.5 xl:col-span-2">
          <div className="flex items-center gap-2 text-xs font-semibold sf-text">
            <Globe className="h-4 w-4 text-orange-500" />
            <span>Mission Completion Webhooks (Slack, Discord, n8n, Zapier)</span>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!webhookUrl.trim()) return;
              setWebhookStatus(null);
              const res = await onAddWebhook?.(webhookUrl.trim());
              if (res?.ok) {
                setWebhookUrl('');
                setWebhookStatus({ ok: true, text: 'Webhook saved.' });
              } else {
                setWebhookStatus({ ok: false, text: res?.error || 'Failed to save webhook.' });
              }
            }}
            className="flex items-center gap-2 text-xs"
          >
            <input
              type="url"
              required
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              placeholder="https://hooks.slack.com/services/... or https://your-n8n-webhook"
              className="flex-1 rounded-md sf-inset px-2.5 py-1.5 font-mono sf-text focus:outline-none"
            />
            <button
              type="submit"
              className="sf-accent-btn rounded-md px-3.5 py-1.5 font-semibold shrink-0"
            >
              Add Webhook
            </button>
          </form>
          {webhookStatus && (
            <div
              className={`rounded-md px-2.5 py-1.5 text-xs border ${
                webhookStatus.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
              }`}
            >
              {webhookStatus.text}
            </div>
          )}
          {webhooks.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {webhooks.map((w) => (
                <div
                  key={w.id}
                  className="sf-card rounded-md px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-mono sf-text truncate">{w.url}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        setWebhookStatus({ ok: true, text: 'Sending test payload...' });
                        const res = await onTestWebhook?.(w.url);
                        if (res?.ok) {
                          setWebhookStatus({
                            ok: true,
                            text: `Test delivered (HTTP ${res.status}).`,
                          });
                        } else {
                          setWebhookStatus({
                            ok: false,
                            text: res?.error || 'Webhook test failed.',
                          });
                        }
                      }}
                      className="rounded sf-panel px-2 py-0.5 text-[10px] font-medium sf-text hover:opacity-80"
                    >
                      Test
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWebhook?.(w.id)}
                      className="p-1 sf-muted hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 6. Recurring Mission Schedules */}
        <div className="sf-panel rounded-lg p-4 space-y-2.5 xl:col-span-2">
          <div className="flex items-center gap-2 text-xs font-semibold sf-text">
            <Terminal className="h-4 w-4 text-emerald-500" />
            <span>Recurring Mission Schedules (Automated Cron)</span>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!schedName.trim() || !schedMission.trim()) return;
              await onCreateSchedule?.({
                name: schedName.trim(),
                missionText: schedMission.trim(),
                intervalMinutes: Number(schedInterval || 60),
              });
            }}
            className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs"
          >
            <input
              value={schedName}
              onChange={(e) => setSchedName(e.target.value)}
              placeholder="Schedule name"
              className="rounded-md sf-inset px-2.5 py-1.5 sf-text focus:outline-none"
            />
            <input
              value={schedMission}
              onChange={(e) => setSchedMission(e.target.value)}
              placeholder="Mission prompt"
              className="md:col-span-2 rounded-md sf-inset px-2.5 py-1.5 sf-text focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1"
                value={schedInterval}
                onChange={(e) => setSchedInterval(e.target.value)}
                title="Interval in minutes"
                className="w-20 rounded-md sf-inset px-2 py-1.5 font-mono sf-text focus:outline-none"
              />
              <span className="text-[11px] sf-muted">min</span>
              <button
                type="submit"
                className="sf-accent-btn rounded-md px-3 py-1.5 font-semibold shrink-0"
              >
                Schedule
              </button>
            </div>
          </form>
          {schedules.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {schedules.map((s) => (
                <div
                  key={s.id}
                  className="sf-card rounded-md px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold sf-text">{s.name}</span>
                    <span className="font-mono text-[10px] sf-muted ml-2">
                      every {s.interval_minutes}m · {s.mission}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSchedule?.(s.id)}
                    className="p-1 sf-muted hover:text-rose-500 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
