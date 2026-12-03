import React, { useEffect, useState } from 'react';
import { AlertCircle, Download, CheckCircle2, AlertOctagon } from 'lucide-react';
import { useSwarmSocket } from './hooks/useSwarmSocket';
import TopNavbar from './components/TopNavbar';
import SidebarNav from './components/SidebarNav';
import DagCanvas from './components/DagCanvas';
import AgentPanel from './components/AgentPanel';
import BottomPanel from './components/BottomPanel';
import { LiveGanttView, ArenaDualGanttView } from './components/GanttArenaView';
import IntegrationsView from './components/IntegrationsView';
import { AddTaskModal, MissionSummaryModal } from './components/Modals';
import NodeInspectorDrawer from './components/NodeInspectorDrawer';

export default function App() {
  const swarm = useSwarmSocket();
  const [activeView, setActiveView] = useState('control');
  const [theme, setTheme] = useState(() => {
    const savedTheme = window.localStorage.getItem('swarmforge-theme');
    return savedTheme === 'studio' ? 'studio' : 'carbon';
  });
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('swarmforge-theme', theme);
  }, [theme]);

  useEffect(() => {
    swarm.fetchRemoteAgents();
    swarm.fetchWorkspaces();
    swarm.fetchTemplates();
  }, [swarm.fetchRemoteAgents, swarm.fetchWorkspaces, swarm.fetchTemplates, swarm.currentWorkspace]);

  useEffect(() => {
    if (activeView === 'arena') {
      swarm.fetchComparison('demo_wide');
      swarm.fetchPareto('demo_wide');
    }
    if (activeView === 'history') {
      swarm.fetchHistory();
      swarm.fetchLeaderboard();
    }
    if (activeView === 'integrations') {
      swarm.fetchWebhooks();
      swarm.fetchSchedules();
    }
  }, [
    activeView,
    swarm.currentWorkspace,
    swarm.fetchComparison,
    swarm.fetchPareto,
    swarm.fetchHistory,
    swarm.fetchLeaderboard,
    swarm.fetchWebhooks,
    swarm.fetchSchedules,
  ]);

  const selectedTask = swarm.tasks.find((t) => t.id === selectedTaskId) || null;
  const selectedAgent = selectedTask?.agent_id
    ? swarm.agents.find((a) => a.id === selectedTask.agent_id) || null
    : null;
  const selectedCpm = selectedTask ? swarm.cpmDetails?.[selectedTask.id] || null : null;

  return (
    <div className="sf-canvas flex flex-col min-h-screen lg:h-screen w-full overflow-x-hidden lg:overflow-hidden text-slate-100">
      {swarm.errorToast && (
        <div className="fixed top-16 right-4 z-50 flex items-center gap-2 rounded-md bg-[#171B24] border border-amber-500/50 px-3.5 py-2 text-xs text-amber-200 shadow-lg">
          <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
          <span>{swarm.errorToast}</span>
        </div>
      )}

      <TopNavbar
        mission={swarm.mission}
        missionStatus={swarm.missionStatus}
        wsStatus={swarm.wsStatus}
        geminiStatus={swarm.geminiStatus}
        isLaunching={swarm.isLaunching}
        remoteAgentsCount={swarm.remoteAgents.length}
        workspaces={swarm.workspaces}
        currentWorkspace={swarm.currentWorkspace}
        templates={swarm.templates}
        onChangeWorkspace={swarm.setCurrentWorkspace}
        onCreateWorkspace={swarm.createWorkspace}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'carbon' ? 'studio' : 'carbon'))}
        onLaunchMission={swarm.launchMission}
      />

      <div className="flex-1 min-h-0 flex">
        <SidebarNav activeView={activeView} onChangeView={setActiveView} />

        <div className="flex-1 min-h-0 flex flex-col p-2.5 gap-2.5 overflow-hidden">
          {activeView === 'control' && (
            <>
              <main className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2.5">
                <DagCanvas
                  mission={swarm.mission}
                  missionStatus={swarm.missionStatus}
                  isPaused={swarm.isPaused}
                  failedReason={swarm.failedReason}
                  tasks={swarm.tasks}
                  agents={swarm.agents}
                  cpmDetails={swarm.cpmDetails}
                  criticalPath={swarm.criticalPath}
                  simTime={swarm.simTime}
                  taskTimings={swarm.taskTimings}
                  failedFlashMap={swarm.failedFlashMap}
                  speedMultiplier={swarm.speedMultiplier}
                  onChangeSpeed={swarm.changeSpeed}
                  onOpenAddTask={() => setAddTaskOpen(true)}
                  onPause={swarm.pauseMission}
                  onResume={swarm.resumeMission}
                  onStep={swarm.stepMission}
                  onSelectTask={(tid) => setSelectedTaskId(tid)}
                  pendingApprovals={swarm.pendingApprovals}
                  onApproveTask={swarm.approveTask}
                  budgetAlert={swarm.budgetAlert}
                  onSaveTemplate={swarm.saveCurrentAsTemplate}
                />

                <AgentPanel
                  agents={swarm.agents}
                  tasks={swarm.tasks}
                  taskTimings={swarm.taskTimings}
                  simTime={swarm.simTime}
                  missionStatus={swarm.missionStatus}
                  onInjectFailure={swarm.injectAgentFailure}
                  onInjectBudgetCut={swarm.injectBudgetCut}
                />
              </main>

              <BottomPanel
                logs={swarm.logs}
                makespan={swarm.makespan}
                totalCost={swarm.totalCost}
                actualCost={swarm.actualCost}
                wastedCost={swarm.wastedCost}
                utilization={swarm.utilization}
                agents={swarm.agents}
                missionStatus={swarm.missionStatus}
                failuresRecovered={swarm.failuresRecovered}
                onClearLogs={swarm.clearLogs}
              />
            </>
          )}

          {activeView === 'gantt' && (
            <div className="sf-panel flex-1 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#222733] flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  Live Execution Timeline
                </h2>
                <span className="font-mono text-xs text-slate-400">
                  {swarm.mission || 'No active mission'}
                </span>
              </div>
              <LiveGanttView
                agents={swarm.agents}
                tasks={swarm.tasks}
                schedule={swarm.schedule}
                simTime={swarm.simTime}
                cpmDetails={swarm.cpmDetails}
              />
            </div>
          )}

          {activeView === 'arena' && (
            <div className="sf-panel flex-1 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#222733] flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                  4-Algorithm Scheduler Benchmark
                </h2>
                <span className="font-mono text-xs text-slate-400">
                  Simulated Annealing vs HEFT vs Greedy vs FCFS
                </span>
              </div>
              <ArenaDualGanttView
                comparison={swarm.comparison}
                paretoData={swarm.paretoData}
                stressReport={swarm.stressReport}
                isStressRunning={swarm.isStressRunning}
                onRunStressTest={swarm.runStressTest}
                actualCost={swarm.actualCost}
                wastedCost={swarm.wastedCost}
              />
            </div>
          )}

          {activeView === 'integrations' && (
            <div className="sf-panel flex-1 rounded-lg flex flex-col overflow-hidden">
              <IntegrationsView
                remoteAgents={swarm.remoteAgents}
                apiKeys={swarm.apiKeys}
                webhooks={swarm.webhooks}
                schedules={swarm.schedules}
                onFetchRemoteAgents={swarm.fetchRemoteAgents}
                onRegisterAgent={swarm.registerRemoteAgent}
                onDeleteAgent={swarm.deleteRemoteAgent}
                onFetchKeys={swarm.fetchApiKeys}
                onCreateKey={swarm.createApiKey}
                onDeleteKey={swarm.deleteApiKey}
                onAddWebhook={swarm.addWebhook}
                onTestWebhook={swarm.testWebhook}
                onDeleteWebhook={swarm.deleteWebhook}
                onCreateSchedule={swarm.createSchedule}
                onDeleteSchedule={swarm.deleteSchedule}
              />
            </div>
          )}

          {activeView === 'history' && (
            <div className="sf-panel flex-1 rounded-lg flex flex-col overflow-hidden p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--sf-border)] pb-3">
                <div>
                  <h2 className="text-sm font-semibold sf-text">
                    Audit & Run History
                  </h2>
                  <p className="text-xs sf-muted">
                    Execution records, cost telemetry, and recovery logs.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={swarm.tasks.length === 0}
                    onClick={swarm.printSlaReport}
                    className="sf-card rounded-md px-3 py-1.5 text-xs font-medium sf-text disabled:opacity-40"
                  >
                    Print / Save PDF
                  </button>
                  <button
                    type="button"
                    disabled={swarm.history.length === 0}
                    onClick={swarm.exportHistoryCsv}
                    className="sf-card rounded-md px-3 py-1.5 text-xs font-medium sf-text disabled:opacity-40"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    disabled={!swarm.mission}
                    onClick={swarm.exportReport}
                    className="sf-accent-btn inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>

              {swarm.leaderboard.length > 0 && (
                <div className="sf-card rounded-lg overflow-hidden shrink-0">
                  <div className="px-3.5 py-2 border-b border-[var(--sf-border)] text-[11px] font-semibold uppercase tracking-wider sf-muted">
                    Agent Reliability Leaderboard
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sf-inset text-[10px] uppercase sf-muted">
                        <tr>
                          <th className="px-3 py-1.5">Agent</th>
                          <th className="px-3 py-1.5">Success Rate</th>
                          <th className="px-3 py-1.5">Tasks</th>
                          <th className="px-3 py-1.5">Avg Duration</th>
                          <th className="px-3 py-1.5">Total Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--sf-border)] font-mono tabular-nums">
                        {swarm.leaderboard.map((ag) => (
                          <tr key={ag.agent_id}>
                            <td className="px-3 py-1.5 font-sans font-medium sf-text">
                              {ag.agent_name} <span className="sf-muted text-[10px]">({ag.agent_id})</span>
                            </td>
                            <td className="px-3 py-1.5 text-emerald-500">{ag.success_rate_pct}%</td>
                            <td className="px-3 py-1.5 sf-text">{ag.tasks_completed}</td>
                            <td className="px-3 py-1.5 sf-text">{ag.avg_duration_s}s</td>
                            <td className="px-3 py-1.5 sf-text">${ag.total_cost}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto custom-scrollbar space-y-2">
                {swarm.history.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    No persisted mission runs yet.
                  </div>
                ) : (
                  swarm.history.map((run) => (
                    <div
                      key={run.mission_id}
                      className="sf-card rounded-md px-3.5 py-2.5 flex items-center justify-between gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {run.status === 'done' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <AlertOctagon className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                          )}
                          <span className="font-medium text-slate-100 truncate">
                            {run.mission}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                          {run.mission_id} · {run.tasks_total} tasks · {run.source}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-slate-200 font-semibold">
                          {run.total_time}s
                        </div>
                        <div className="text-slate-400 text-[11px]">
                          ${run.actual_cost} · {run.failures_recovered} recovered
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <MissionSummaryModal
        summary={swarm.missionSummary}
        onClose={swarm.dismissSummary}
      />
      <AddTaskModal
        open={addTaskOpen}
        tasks={swarm.tasks}
        onClose={() => setAddTaskOpen(false)}
        onSubmit={swarm.addDynamicTask}
      />
      <NodeInspectorDrawer
        task={selectedTask}
        agent={selectedAgent}
        cpm={selectedCpm}
        onToggleApproval={swarm.toggleTaskApproval}
        onClose={() => setSelectedTaskId(null)}
      />
    </div>
  );
}
