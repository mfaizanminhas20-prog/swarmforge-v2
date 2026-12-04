import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatEventToLog, formatSimClock } from '../utils/dagLayout';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const WS_URL =
  import.meta.env.VITE_WS_URL || `${API_BASE.replace(/^http/, 'ws')}/ws`;

export function useSwarmSocket() {
  const [wsStatus, setWsStatus] = useState('connecting'); // connecting | connected | disconnected
  const [geminiStatus, setGeminiStatus] = useState('connected'); // connected | fallback
  const [isLaunching, setIsLaunching] = useState(false);
  const [errorToast, setErrorToast] = useState(null);

  const [mission, setMission] = useState('');
  const [missionStatus, setMissionStatus] = useState('idle'); // idle | running | done | failed
  const [isPaused, setIsPaused] = useState(false);
  const [failedReason, setFailedReason] = useState(null);
  const [simTime, setSimTime] = useState(0);
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0);

  const [tasks, setTasks] = useState([]);
  const [agents, setAgents] = useState([]);
  const [cpmDetails, setCpmDetails] = useState({});
  const [criticalPath, setCriticalPath] = useState([]);
  const [schedule, setSchedule] = useState(null);
  const [taskTimings, setTaskTimings] = useState({});
  const [failedFlashMap, setFailedFlashMap] = useState({});

  const [makespan, setMakespan] = useState(0);
  const [totalCost, setTotalCost] = useState(0);
  const [actualCost, setActualCost] = useState(0);
  const [wastedCost, setWastedCost] = useState(0);
  const [failuresRecovered, setFailuresRecovered] = useState(0);
  const [customUtilization, setCustomUtilization] = useState(null);
  const [missionSummary, setMissionSummary] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [paretoData, setParetoData] = useState(null);
  const [stressReport, setStressReport] = useState(null);
  const [isStressRunning, setIsStressRunning] = useState(false);
  const [history, setHistory] = useState([]);
  const [remoteAgents, setRemoteAgents] = useState([]);
  const [apiKeys, setApiKeys] = useState([]);
  const [workspaces, setWorkspaces] = useState([{ id: 'default', name: 'Default Workspace' }]);
  const [currentWorkspace, setCurrentWorkspace] = useState('default');
  const [webhooks, setWebhooks] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [budgetAlert, setBudgetAlert] = useState(null);

  const [logs, setLogs] = useState([
    {
      id: 'init-1',
      time: '00:00.0',
      seq: '',
      level: 'cyan',
      tag: 'SYSTEM',
      message: 'Ready — enter a mission prompt above and click Start.',
    },
  ]);

  const wsRef = useRef(null);
  const reconnectTimerRef = useRef(null);
  const lastSeenSeqRef = useRef(-1);
  const tasksRef = useRef(tasks);
  const agentsRef = useRef(agents);
  const taskTimingsRef = useRef(taskTimings);

  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    agentsRef.current = agents;
  }, [agents]);

  useEffect(() => {
    taskTimingsRef.current = taskTimings;
  }, [taskTimings]);

  const pushLog = useCallback((entry) => {
    if (!entry) return;
    setLogs((prev) => [...prev.slice(-249), entry]);
  }, []);

  const showToast = useCallback((msg) => {
    setErrorToast(msg);
    setTimeout(() => {
      setErrorToast((curr) => (curr === msg ? null : curr));
    }, 4500);
  }, []);

  const hydrateFromSnapshot = useCallback((snap) => {
    if (!snap) return;
    const snapSeq = typeof snap.seq === 'number' ? snap.seq : snap.last_seq ?? 0;
    lastSeenSeqRef.current = snapSeq;

    const hasMission =
      Boolean(snap.mission) || (Array.isArray(snap.tasks) && snap.tasks.length > 0);
    if (!hasMission) return;

    setMission(snap.mission || 'Autonomous Swarm Mission');
    setMissionStatus(snap.status || 'idle');
    setIsPaused(Boolean(snap.paused));
    setFailedReason(snap.failed_reason || null);
    setSimTime(Number(snap.t ?? snap.sim_time ?? 0));

    if (Array.isArray(snap.tasks)) {
      setTasks(snap.tasks);
      const timings = {};
      snap.tasks.forEach((t) => {
        if (t.start_t != null || t.end_t != null) {
          timings[t.id] = {
            start_t: t.start_t ?? 0,
            est_end_t: t.end_t ?? null,
            duration:
              t.end_t != null && t.start_t != null ? t.end_t - t.start_t : t.est_time,
          };
        }
      });
      setTaskTimings(timings);
    }

    if (Array.isArray(snap.agents)) setAgents(snap.agents);
    if (snap.cpm_details) setCpmDetails(snap.cpm_details);
    if (Array.isArray(snap.critical_path)) setCriticalPath(snap.critical_path);

    if (snap.current_schedule) {
      setSchedule(snap.current_schedule);
      if (typeof snap.current_schedule.makespan === 'number') {
        setMakespan(snap.current_schedule.makespan);
      }
      if (typeof snap.current_schedule.total_cost === 'number') {
        setTotalCost(snap.current_schedule.total_cost);
      }
    }

    const rawEvents = snap.events || snap.event_log || [];
    if (Array.isArray(rawEvents) && rawEvents.length > 0) {
      const aMap = new Map((snap.agents || []).map((a) => [a.id, a]));
      const tMap = new Map((snap.tasks || []).map((t) => [t.id, t]));
      const formatted = rawEvents
        .map((e) => formatEventToLog(e, aMap, tMap))
        .filter(Boolean);
      if (formatted.length > 0) setLogs(formatted);
    }
  }, []);

  const applyEvent = useCallback(
    (ev) => {
      if (!ev || !ev.type) return;

      if (ev.type === 'snapshot') {
        hydrateFromSnapshot(ev);
        return;
      }

      if (typeof ev.seq === 'number') {
        if (ev.seq <= lastSeenSeqRef.current) return;
        lastSeenSeqRef.current = ev.seq;
      }

      if (typeof ev.t === 'number') {
        setSimTime(ev.t);
      }

      const aMap = new Map(agentsRef.current.map((a) => [a.id, a]));
      const tMap = new Map(tasksRef.current.map((t) => [t.id, t]));
      const logEntry = formatEventToLog(ev, aMap, tMap);
      if (logEntry) pushLog(logEntry);

      switch (ev.type) {
        case 'plan_created': {
          if (ev.schedule) {
            setSchedule(ev.schedule);
            const asgnMap = new Map(
              (ev.schedule.assignments || []).map((a) => [a.task_id, a])
            );
            setTasks((prev) =>
              prev.map((t) => {
                const asgn = asgnMap.get(t.id);
                return asgn
                  ? {
                      ...t,
                      agent_id: asgn.agent_id,
                      start_t: asgn.start_time,
                      end_t: asgn.end_time,
                    }
                  : t;
              })
            );
          }
          if (typeof ev.makespan === 'number') setMakespan(ev.makespan);
          if (typeof ev.total_cost === 'number') setTotalCost(ev.total_cost);
          if (ev.cpm_details || ev.cpm) {
            const cpm = ev.cpm_details || ev.cpm;
            setCpmDetails(cpm);
            setCriticalPath(Object.keys(cpm).filter((k) => cpm[k]?.critical));
          }
          break;
        }

        case 'mission_started': {
          setMissionStatus('running');
          setIsPaused(false);
          setFailedReason(null);
          setMissionSummary(null);
          setWastedCost(0);
          setActualCost(0);
          setFailuresRecovered(0);
          setTasks((prev) =>
            prev.map((t) => ({
              ...t,
              status: !t.deps || t.deps.length === 0 ? 'ready' : 'blocked',
              output: null,
            }))
          );
          break;
        }

        case 'mission_paused': {
          setIsPaused(true);
          break;
        }

        case 'mission_resumed': {
          setIsPaused(false);
          break;
        }

        case 'task_started': {
          const { task_id, agent_id, duration, est_end_t, t } = ev;
          setTaskTimings((prev) => ({
            ...prev,
            [task_id]: {
              start_t: t ?? 0,
              duration: duration ?? 4,
              est_end_t: est_end_t ?? (t ?? 0) + (duration ?? 4),
            },
          }));
          setTasks((prev) =>
            prev.map((task) =>
              task.id === task_id ? { ...task, status: 'running', agent_id } : task
            )
          );
          setAgents((prev) =>
            prev.map((agent) =>
              agent.id === agent_id
                ? { ...agent, status: 'busy', current_task: task_id }
                : agent
            )
          );
          break;
        }

        case 'task_done': {
          const { task_id, agent_id, output, dependency_outputs } = ev;
          setTasks((prev) => {
            const doneSet = new Set(
              prev
                .filter((t) => t.status === 'done' || t.id === task_id)
                .map((t) => t.id)
            );
            return prev.map((task) => {
              if (task.id === task_id) {
                return {
                  ...task,
                  status: 'done',
                  output: output || task.output,
                  dependency_outputs: dependency_outputs || task.dependency_outputs,
                };
              }
              if (
                task.status === 'blocked' &&
                (task.deps || []).every((d) => doneSet.has(d))
              ) {
                return { ...task, status: 'ready' };
              }
              return task;
            });
          });
          setAgents((prev) =>
            prev.map((agent) => {
              if (agent.id !== agent_id) return agent;
              return {
                ...agent,
                status: agent.status === 'dead' ? 'dead' : 'idle',
                current_task: null,
                tasks_done: (agent.tasks_done || 0) + 1,
              };
            })
          );
          const ag = aMap.get(agent_id);
          const timing = taskTimingsRef.current[task_id];
          if (ag && timing?.duration) {
            setActualCost((c) => c + timing.duration * (ag.cost_per_unit || 1));
          }
          break;
        }

        case 'task_failed': {
          const { task_id, wasted_cost, partial_cost } = ev;
          const lost = Number(wasted_cost ?? partial_cost ?? 0);
          setWastedCost((prev) => prev + lost);
          setFailedFlashMap((prev) => ({
            ...prev,
            [task_id]: { wastedCost: lost },
          }));
          setTimeout(() => {
            setFailedFlashMap((prev) => {
              const next = { ...prev };
              delete next[task_id];
              return next;
            });
          }, 1600);
          setTasks((prev) =>
            prev.map((t) => (t.id === task_id ? { ...t, status: 'ready' } : t))
          );
          break;
        }

        case 'agent_failed': {
          const { agent_id } = ev;
          setAgents((prev) =>
            prev.map((a) =>
              a.id === agent_id
                ? { ...a, status: 'dead', available: false, current_task: null }
                : a
            )
          );
          break;
        }

        case 'replanned': {
          if (ev.schedule) setSchedule(ev.schedule);
          if (typeof ev.projected_finish_t === 'number') {
            setMakespan(ev.projected_finish_t);
          } else if (typeof ev.schedule?.makespan === 'number') {
            setMakespan((ev.t ?? 0) + ev.schedule.makespan);
          }
          if (typeof ev.total_cost === 'number') setTotalCost(ev.total_cost);
          if (ev.cpm_details || ev.cpm) {
            const cpm = ev.cpm_details || ev.cpm;
            setCpmDetails(cpm);
            setCriticalPath(Object.keys(cpm).filter((k) => cpm[k]?.critical));
          }
          const asgnMap = new Map(
            (ev.schedule?.assignments || []).map((a) => [a.task_id, a])
          );
          setTasks((prev) =>
            prev.map((t) => {
              const newStatus = ev.task_status?.[t.id] || t.status;
              const asgn = asgnMap.get(t.id);
              return {
                ...t,
                status: newStatus,
                agent_id: asgn ? asgn.agent_id : t.agent_id,
              };
            })
          );
          setFailuresRecovered((n) => n + 1);
          break;
        }

        case 'task_added': {
          if (ev.task) {
            setTasks((prev) => {
              if (prev.some((t) => t.id === ev.task.id)) return prev;
              return [...prev, ev.task];
            });
          }
          break;
        }

        case 'speed_changed': {
          if (typeof ev.multiplier === 'number') setSpeedMultiplier(ev.multiplier);
          break;
        }

        case 'task_awaiting_approval': {
          if (ev.task_id) {
            setPendingApprovals((prev) =>
              prev.includes(ev.task_id) ? prev : [...prev, ev.task_id]
            );
          }
          break;
        }

        case 'task_approved':
        case 'task_rejected': {
          if (ev.task_id) {
            setPendingApprovals((prev) => prev.filter((id) => id !== ev.task_id));
          }
          break;
        }

        case 'budget_limit_reached': {
          setIsPaused(true);
          setBudgetAlert({
            actual_cost: ev.actual_cost,
            max_mission_cost: ev.max_mission_cost,
          });
          break;
        }

        case 'metrics': {
          if (typeof ev.makespan === 'number') setMakespan(ev.makespan);
          if (typeof ev.total_cost === 'number') setTotalCost(ev.total_cost);
          if (typeof ev.utilization === 'number') setCustomUtilization(ev.utilization);
          break;
        }

        case 'mission_done': {
          setMissionStatus('done');
          if (typeof ev.total_time === 'number') setMakespan(ev.total_time);
          if (typeof ev.actual_cost === 'number') {
            setActualCost(ev.actual_cost);
            setTotalCost(ev.actual_cost);
          }
          if (typeof ev.wasted_cost === 'number') setWastedCost(ev.wasted_cost);
          if (typeof ev.failures_recovered === 'number') {
            setFailuresRecovered(ev.failures_recovered);
          }
          setTasks((prev) => prev.map((t) => ({ ...t, status: 'done' })));
          setAgents((prev) =>
            prev.map((a) => ({
              ...a,
              status: a.status === 'dead' ? 'dead' : 'idle',
              current_task: null,
            }))
          );
          setMissionSummary({
            status: 'done',
            total_time: ev.total_time ?? ev.t ?? 0,
            actual_cost: ev.actual_cost ?? 0,
            wasted_cost: ev.wasted_cost ?? 0,
            failures_recovered: ev.failures_recovered ?? 0,
          });
          break;
        }

        case 'mission_failed': {
          setMissionStatus('failed');
          setFailedReason(ev.reason || 'Mission cannot continue');
          const unassignable = new Set(
            ev.unassignable_tasks || ev.unassignable_task_ids || []
          );
          setTasks((prev) =>
            prev.map((t) => (unassignable.has(t.id) ? { ...t, status: 'failed' } : t))
          );
          setAgents((prev) =>
            prev.map((a) => ({
              ...a,
              status: a.status === 'dead' ? 'dead' : 'idle',
              current_task: null,
            }))
          );
          setMissionSummary({
            status: 'failed',
            reason: ev.reason || 'Unassignable tasks remaining',
          });
          break;
        }

        default:
          break;
      }
    },
    [hydrateFromSnapshot, pushLog]
  );

  // Connect WebSocket with exponential backoff reconnection
  useEffect(() => {
    let disposed = false;
    let attempt = 0;

    function connect() {
      if (disposed) return;
      setWsStatus('connecting');

      try {
        const ws = new WebSocket(WS_URL);
        wsRef.current = ws;

        ws.onopen = () => {
          if (disposed) return;
          attempt = 0;
          setWsStatus('connected');
          pushLog({
            id: `ws-open-${Date.now()}`,
            time: formatSimClock(0),
            seq: '',
            level: 'emerald',
            tag: 'WS',
            message: `Connected to FastAPI backend (${WS_URL})`,
          });
        };

        ws.onmessage = (msg) => {
          try {
            const payload = JSON.parse(msg.data);
            applyEvent(payload);
          } catch (err) {
            console.error('Failed to parse WebSocket message:', err);
          }
        };

        ws.onerror = () => {};

        ws.onclose = () => {
          if (disposed) return;
          setWsStatus('disconnected');
          const delay = Math.min(6000, 1000 * Math.pow(1.4, attempt));
          attempt += 1;
          reconnectTimerRef.current = setTimeout(connect, delay);
        };
      } catch {
        setWsStatus('disconnected');
      }
    }

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [applyEvent, pushLog]);

  // Smooth simulation clock ticker while running and not paused
  useEffect(() => {
    if (missionStatus !== 'running' || isPaused) return;
    const intervalMs = 100;
    const timer = setInterval(() => {
      setSimTime((t) => t + (intervalMs / 1000) * speedMultiplier);
    }, intervalMs);
    return () => clearInterval(timer);
  }, [missionStatus, isPaused, speedMultiplier]);

  const launchMission = useCallback(
    async ({
      missionText,
      fixture = 'demo_wide',
      useGemini = true,
      useRemoteAgents = false,
      templateId = null,
      maxMissionCost = null,
    }) => {
      setIsLaunching(true);
      setBudgetAlert(null);
      lastSeenSeqRef.current = -1;
      try {
        const res = await fetch(`${API_BASE}/mission`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mission: missionText?.trim() || undefined,
            fixture,
            use_gemini: Boolean(useGemini),
            use_remote_agents: Boolean(useRemoteAgents),
            workspace: currentWorkspace,
            template_id: templateId || undefined,
            max_mission_cost: maxMissionCost ? Number(maxMissionCost) : undefined,
          }),
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Mission creation failed (${res.status})`);
        }

        const created = await res.json();
        setMission(created.mission || missionText);

        // Merge schedule agent assignments onto initial tasks
        const asgnMap = new Map(
          (created.schedule?.assignments || []).map((a) => [a.task_id, a])
        );
        setTasks(
          (created.tasks || []).map((t) => {
            const asgn = asgnMap.get(t.id);
            return asgn
              ? {
                  ...t,
                  agent_id: asgn.agent_id,
                  start_t: asgn.start_time,
                  end_t: asgn.end_time,
                }
              : t;
          })
        );
        setAgents(
          (created.agents || []).map((a) => ({
            ...a,
            status: a.status || 'idle',
            tasks_done: a.tasks_done || 0,
          }))
        );
        setCpmDetails(created.cpm_details || {});
        setCriticalPath(created.critical_path || []);
        setSchedule(created.schedule || null);
        setMakespan(created.makespan ?? created.schedule?.makespan ?? 0);
        setTotalCost(created.total_cost ?? created.schedule?.total_cost ?? 0);
        setGeminiStatus(created.source === 'fallback' ? 'fallback' : 'connected');
        setMissionSummary(null);
        setFailedReason(null);
        setTaskTimings({});
        setSimTime(0);

        const startRes = await fetch(`${API_BASE}/mission/start`, {
          method: 'POST',
        });
        if (!startRes.ok) {
          const err = await startRes.json().catch(() => ({}));
          throw new Error(err.detail || `Mission start failed (${startRes.status})`);
        }
        setMissionStatus('running');
      } catch (err) {
        showToast(
          err.message ||
            'Cannot reach FastAPI backend at http://localhost:8000 — start uvicorn first'
        );
      } finally {
        setIsLaunching(false);
      }
    },
    [currentWorkspace, showToast]
  );

  const injectAgentFailure = useCallback(
    async (agentId) => {
      if (!agentId) return;
      try {
        const res = await fetch(`${API_BASE}/event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'agent_failure', agent_id: agentId }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Failure injection failed (${res.status})`);
        }
      } catch (err) {
        showToast(err.message);
      }
    },
    [showToast]
  );

  const injectBudgetCut = useCallback(
    async (newBudget) => {
      try {
        const res = await fetch(`${API_BASE}/event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ type: 'budget_cut', new_budget: Number(newBudget) }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Budget cut failed (${res.status})`);
        }
      } catch (err) {
        showToast(err.message);
      }
    },
    [showToast]
  );

  const addDynamicTask = useCallback(
    async (taskObj) => {
      try {
        const res = await fetch(`${API_BASE}/event`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'task_added',
            task: { ...taskObj, status: 'blocked' },
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Task injection failed (${res.status})`);
        }
        return true;
      } catch (err) {
        showToast(err.message);
        return false;
      }
    },
    [showToast]
  );

  const changeSpeed = useCallback(
    async (multiplier) => {
      const val = Number(multiplier);
      setSpeedMultiplier(val);
      try {
        const res = await fetch(`${API_BASE}/speed`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ multiplier: val }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || 'Failed to update speed');
        }
      } catch (err) {
        showToast(err.message);
      }
    },
    [showToast]
  );

  const fetchComparison = useCallback(
    async (fixture = 'demo_wide') => {
      try {
        const res = await fetch(
          `${API_BASE}/compare?fixture=${encodeURIComponent(fixture)}`
        );
        if (!res.ok) throw new Error('Compare endpoint unavailable');
        const data = await res.json();
        setComparison(data);
        return data;
      } catch (err) {
        showToast(err.message);
        return null;
      }
    },
    [showToast]
  );

  const pauseMission = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/mission/pause`, { method: 'POST' });
      if (res.ok) setIsPaused(true);
    } catch (err) {
      showToast(err.message);
    }
  }, [showToast]);

  const resumeMission = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/mission/resume`, { method: 'POST' });
      if (res.ok) {
        setIsPaused(false);
        setBudgetAlert(null);
      }
    } catch (err) {
      showToast(err.message);
    }
  }, [showToast]);

  const stepMission = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/mission/step`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.t === 'number') setSimTime(data.t);
      }
    } catch (err) {
      showToast(err.message);
    }
  }, [showToast]);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(
        `${API_BASE}/history?workspace=${encodeURIComponent(currentWorkspace)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setHistory(data.runs || []);
    } catch {
      // ignore
    }
  }, [currentWorkspace]);

  const fetchWorkspaces = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/workspaces`);
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.workspaces) && data.workspaces.length > 0) {
        setWorkspaces(data.workspaces);
      }
    } catch {
      // ignore
    }
  }, []);

  const createWorkspace = useCallback(
    async (name) => {
      try {
        const res = await fetch(`${API_BASE}/workspaces`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        });
        if (!res.ok) return null;
        const data = await res.json();
        await fetchWorkspaces();
        if (data.workspace?.id) setCurrentWorkspace(data.workspace.id);
        return data.workspace;
      } catch {
        return null;
      }
    },
    [fetchWorkspaces]
  );

  const fetchWebhooks = useCallback(async () => {
    try {
      const res = await fetch(
        `${API_BASE}/webhooks?workspace=${encodeURIComponent(currentWorkspace)}`
      );
      if (!res.ok) return;
      const data = await res.json();
      setWebhooks(data.webhooks || []);
    } catch {
      // ignore
    }
  }, [currentWorkspace]);

  const addWebhook = useCallback(
    async (url) => {
      try {
        const res = await fetch(`${API_BASE}/webhooks`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, workspace: currentWorkspace }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || `Failed to save webhook (${res.status})`);
        }
        await fetchWebhooks();
        return { ok: true, error: null };
      } catch (err) {
        const msg = err.message || 'Failed to save webhook';
        showToast(msg);
        return { ok: false, error: msg };
      }
    },
    [currentWorkspace, fetchWebhooks, showToast]
  );

  const testWebhook = useCallback(
    async (url) => {
      try {
        const res = await fetch(`${API_BASE}/webhooks/test`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, workspace: currentWorkspace }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.detail || `Webhook returned HTTP ${data.status_code ?? res.status}`);
        }
        return { ok: true, status: data.status_code };
      } catch (err) {
        return { ok: false, error: err.message || 'Test failed' };
      }
    },
    [currentWorkspace]
  );

  const deleteWebhook = useCallback(
    async (whId) => {
      try {
        await fetch(`${API_BASE}/webhooks/${encodeURIComponent(whId)}`, {
          method: 'DELETE',
        });
        await fetchWebhooks();
      } catch {
        // ignore
      }
    },
    [fetchWebhooks]
  );

  const approveTask = useCallback(
    async (taskId, approved = true) => {
      try {
        await fetch(
          `${API_BASE}/tasks/${encodeURIComponent(taskId)}/${approved ? 'approve' : 'reject'}`,
          { method: 'POST' }
        );
        setPendingApprovals((prev) => prev.filter((id) => id !== taskId));
      } catch (err) {
        showToast(err.message);
      }
    },
    [showToast]
  );

  const exportHistoryCsv = useCallback(() => {
    if (!history.length) return;
    const headers = ['mission_id', 'mission', 'status', 'total_time', 'actual_cost', 'wasted_cost', 'failures_recovered', 'workspace'];
    const rows = history.map((r) =>
      headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swarmforge-${currentWorkspace}-audit.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [currentWorkspace, history]);

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/templates?workspace=${encodeURIComponent(currentWorkspace)}`);
      if (!res.ok) return;
      const data = await res.json();
      setTemplates(data.templates || []);
    } catch {
      // ignore
    }
  }, [currentWorkspace]);

  const saveCurrentAsTemplate = useCallback(
    async (name) => {
      if (!tasksRef.current.length) return false;
      try {
        const res = await fetch(`${API_BASE}/templates`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            mission: mission || name,
            tasks: tasksRef.current.map((t) => ({
              id: t.id,
              name: t.name,
              required_skill: t.required_skill,
              est_time: t.est_time ?? 4,
              est_cost: t.est_cost ?? 8,
              priority: t.priority || 'medium',
              deps: t.deps || [],
              status: 'blocked',
              requires_approval: Boolean(t.requires_approval),
            })),
            workspace: currentWorkspace,
          }),
        });
        if (!res.ok) return false;
        await fetchTemplates();
        showToast(`Saved template "${name}"`);
        return true;
      } catch {
        return false;
      }
    },
    [currentWorkspace, fetchTemplates, mission, showToast]
  );

  const deleteTemplate = useCallback(
    async (tplId) => {
      try {
        await fetch(`${API_BASE}/templates/${encodeURIComponent(tplId)}`, { method: 'DELETE' });
        await fetchTemplates();
      } catch {
        // ignore
      }
    },
    [fetchTemplates]
  );

  const fetchSchedules = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/schedules?workspace=${encodeURIComponent(currentWorkspace)}`);
      if (!res.ok) return;
      const data = await res.json();
      setSchedules(data.schedules || []);
    } catch {
      // ignore
    }
  }, [currentWorkspace]);

  const createSchedule = useCallback(
    async ({ name, missionText, intervalMinutes }) => {
      try {
        const res = await fetch(`${API_BASE}/schedules`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name,
            mission: missionText,
            interval_minutes: Number(intervalMinutes),
            workspace: currentWorkspace,
          }),
        });
        if (!res.ok) return false;
        await fetchSchedules();
        return true;
      } catch {
        return false;
      }
    },
    [currentWorkspace, fetchSchedules]
  );

  const deleteSchedule = useCallback(
    async (sid) => {
      try {
        await fetch(`${API_BASE}/schedules/${encodeURIComponent(sid)}`, { method: 'DELETE' });
        await fetchSchedules();
      } catch {
        // ignore
      }
    },
    [fetchSchedules]
  );

  const toggleTaskApproval = useCallback(
    async (taskId) => {
      try {
        const res = await fetch(`${API_BASE}/tasks/${encodeURIComponent(taskId)}/toggle-approval`, {
          method: 'POST',
        });
        if (!res.ok) return;
        const data = await res.json();
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId ? { ...t, requires_approval: data.requires_approval } : t
          )
        );
      } catch {
        // ignore
      }
    },
    []
  );

  const fetchLeaderboard = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/agents/leaderboard`);
      if (!res.ok) return;
      const data = await res.json();
      setLeaderboard(data.agents || []);
    } catch {
      // ignore
    }
  }, []);

  const printSlaReport = useCallback(() => {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const rowsHtml = tasksRef.current
      .map(
        (t) =>
          `<tr><td>${t.id}</td><td>${t.name}</td><td>${t.required_skill}</td><td>${t.agent_id || '-'}</td><td>${t.status}</td></tr>`
      )
      .join('');
    win.document.write(`
      <html><head><title>SWARMFORGE SLA Report</title>
      <style>
        body { font-family: Inter, system-ui, sans-serif; padding: 32px; color: #181615; }
        h1 { margin: 0 0 4px; font-size: 22px; }
        .meta { color: #6b655e; font-size: 13px; margin-bottom: 24px; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
        .card { border: 1px solid #dedad2; border-radius: 8px; padding: 12px; }
        .lbl { font-size: 11px; text-transform: uppercase; color: #6b655e; }
        .val { font-size: 20px; font-weight: 700; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        th, td { border-bottom: 1px solid #e4e0d8; padding: 8px; text-align: left; }
        th { background: #faf9f6; font-size: 11px; text-transform: uppercase; }
      </style></head><body>
      <h1>SWARMFORGE Client SLA Report</h1>
      <div class="meta">Workspace: ${currentWorkspace} · Mission: ${mission || 'N/A'} · Status: ${missionStatus}</div>
      <div class="grid">
        <div class="card"><div class="lbl">Makespan</div><div class="val">${Number(makespan || 0).toFixed(2)}s</div></div>
        <div class="card"><div class="lbl">Total Cost</div><div class="val">$${Number(actualCost || totalCost || 0).toFixed(2)}</div></div>
        <div class="card"><div class="lbl">Wasted Cost</div><div class="val">$${Number(wastedCost || 0).toFixed(2)}</div></div>
        <div class="card"><div class="lbl">Recovered</div><div class="val">${failuresRecovered}</div></div>
      </div>
      <table><thead><tr><th>ID</th><th>Task</th><th>Skill</th><th>Agent</th><th>Status</th></tr></thead><tbody>${rowsHtml}</tbody></table>
      <script>window.print();</script></body></html>
    `);
    win.document.close();
  }, [actualCost, currentWorkspace, failuresRecovered, makespan, mission, missionStatus, totalCost, wastedCost]);

  const fetchRemoteAgents = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/agents/registered`);
      if (!res.ok) return;
      const data = await res.json();
      setRemoteAgents(data.agents || []);
    } catch {
      // ignore
    }
  }, []);

  const registerRemoteAgent = useCallback(
    async (agentPayload) => {
      try {
        const res = await fetch(`${API_BASE}/agents/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(agentPayload),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || 'Failed to register agent');
        }
        await fetchRemoteAgents();
        return true;
      } catch (err) {
        showToast(err.message);
        return false;
      }
    },
    [fetchRemoteAgents, showToast]
  );

  const deleteRemoteAgent = useCallback(
    async (agentId) => {
      try {
        await fetch(`${API_BASE}/agents/registered/${encodeURIComponent(agentId)}`, {
          method: 'DELETE',
        });
        await fetchRemoteAgents();
      } catch {
        // ignore
      }
    },
    [fetchRemoteAgents]
  );

  const fetchApiKeys = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/keys`);
      if (!res.ok) return;
      const data = await res.json();
      setApiKeys(data.keys || []);
    } catch {
      // ignore
    }
  }, []);

  const createApiKey = useCallback(
    async (label, planTier = 'pro') => {
      try {
        const res = await fetch(`${API_BASE}/keys`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            label,
            plan_tier: planTier,
            workspace: currentWorkspace,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(
            res.status === 404
              ? 'Endpoint /keys not found — restart uvicorn backend'
              : err.detail || `Failed to create API key (${res.status})`
          );
        }
        const data = await res.json();
        await fetchApiKeys();
        return { key: data.key, error: null };
      } catch (err) {
        const msg = err.message || 'Backend unreachable';
        showToast(msg);
        return { key: null, error: msg };
      }
    },
    [fetchApiKeys, showToast]
  );

  const fetchPareto = useCallback(async (fixture = 'demo_wide') => {
    try {
      const res = await fetch(
        `${API_BASE}/compare/pareto?fixture=${encodeURIComponent(fixture)}`
      );
      if (!res.ok) {
        const msg =
          res.status === 404
            ? 'Endpoint /compare/pareto not found — restart uvicorn backend'
            : `Pareto failed (${res.status})`;
        setParetoData({ error: msg });
        return null;
      }
      const data = await res.json();
      setParetoData(data);
      return data;
    } catch (err) {
      setParetoData({ error: err.message || 'Backend unreachable' });
      return null;
    }
  }, []);

  const runStressTest = useCallback(
    async (runs = 25) => {
      setIsStressRunning(true);
      try {
        const res = await fetch(`${API_BASE}/benchmark/stress-test?runs=${runs}`, {
          method: 'POST',
        });
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? 'Endpoint /benchmark/stress-test not found — restart uvicorn'
              : `Stress test failed (${res.status})`
          );
        }
        const data = await res.json();
        setStressReport(data);
        return data;
      } catch (err) {
        const msg = err.message || 'Stress test failed';
        setStressReport({ error: msg });
        showToast(msg);
        return null;
      } finally {
        setIsStressRunning(false);
      }
    },
    [showToast]
  );

  const deleteApiKey = useCallback(
    async (keyId) => {
      try {
        await fetch(`${API_BASE}/keys/${encodeURIComponent(keyId)}`, {
          method: 'DELETE',
        });
        await fetchApiKeys();
      } catch {
        // ignore
      }
    },
    [fetchApiKeys]
  );

  const exportReport = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/report`);
      if (!res.ok) throw new Error('No active mission report to export');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `swarmforge-${data.mission_id || 'report'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err.message);
    }
  }, [showToast]);

  const clearLogs = useCallback(() => setLogs([]), []);

  const utilization = useMemo(() => {
    if (typeof customUtilization === 'number') return Math.round(customUtilization);
    const living = agents.filter((a) => a.status !== 'dead');
    if (living.length === 0) return 0;
    const busyCount = living.filter((a) => a.status === 'busy').length;
    return Math.round((busyCount / living.length) * 100);
  }, [agents, customUtilization]);

  return {
    wsStatus,
    geminiStatus,
    isLaunching,
    errorToast,
    mission,
    missionStatus,
    isPaused,
    failedReason,
    simTime,
    speedMultiplier,
    tasks,
    agents,
    cpmDetails,
    criticalPath,
    schedule,
    taskTimings,
    failedFlashMap,
    makespan,
    totalCost,
    actualCost,
    wastedCost,
    failuresRecovered,
    utilization,
    missionSummary,
    comparison,
    paretoData,
    stressReport,
    isStressRunning,
    history,
    remoteAgents,
    apiKeys,
    workspaces,
    currentWorkspace,
    webhooks,
    pendingApprovals,
    templates,
    schedules,
    leaderboard,
    budgetAlert,
    logs,
    launchMission,
    injectAgentFailure,
    injectBudgetCut,
    addDynamicTask,
    changeSpeed,
    fetchComparison,
    fetchPareto,
    runStressTest,
    pauseMission,
    resumeMission,
    stepMission,
    fetchHistory,
    fetchWorkspaces,
    createWorkspace,
    setCurrentWorkspace,
    fetchWebhooks,
    addWebhook,
    testWebhook,
    deleteWebhook,
    approveTask,
    exportHistoryCsv,
    fetchTemplates,
    saveCurrentAsTemplate,
    deleteTemplate,
    fetchSchedules,
    createSchedule,
    deleteSchedule,
    toggleTaskApproval,
    fetchLeaderboard,
    printSlaReport,
    fetchRemoteAgents,
    registerRemoteAgent,
    deleteRemoteAgent,
    fetchApiKeys,
    createApiKey,
    deleteApiKey,
    exportReport,
    clearLogs,
    dismissSummary: () => setMissionSummary(null),
  };
}
