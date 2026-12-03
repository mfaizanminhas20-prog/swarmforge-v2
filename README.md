<div align="center">

# ⚡ SWARMFORGE
### Fault-Tolerant Multi-Agent Orchestrator, DAG Scheduler & Real-Time Control Plane

<p>
  <img src="https://img.shields.io/badge/Python-3.11+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/FastAPI-WebSockets-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React-18%20%2B%20React%20Flow-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React" />
  <img src="https://img.shields.io/badge/MCP-Ready-F97316?style=for-the-badge" alt="MCP Ready" />
  <img src="https://img.shields.io/badge/SQLite-Persistent-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
</p>

<p>
  <strong>Decompose any objective into a dependency DAG, schedule across heterogeneous agents using CPM + HEFT + Simulated Annealing, chain upstream outputs, and self-heal mid-flight when agents crash.</strong>
</p>

</div>

---

<h2>🎯 Why SWARMFORGE?</h2>

<p>Modern multi-agent frameworks (<strong>LangGraph</strong>, <strong>CrewAI</strong>, <strong>AutoGen</strong>) excel at defining prompts and tools, but lack production systems engineering:</p>

<div align="center">

<table>
  <thead>
    <tr>
      <th align="left">Challenge in Multi-Agent Systems</th>
      <th align="center">Traditional Frameworks</th>
      <th align="center">⚡ SWARMFORGE</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Task Scheduling</strong></td>
      <td align="center">Sequential / Naive FCFS</td>
      <td align="center"><strong>CPM + HEFT + Simulated Annealing</strong></td>
    </tr>
    <tr>
      <td><strong>Time vs. Cost Optimization</strong></td>
      <td align="center">None</td>
      <td align="center"><strong>Multi-Objective Pareto Frontier</strong></td>
    </tr>
    <tr>
      <td><strong>Mid-Flight Agent Crash</strong></td>
      <td align="center">Entire pipeline fails</td>
      <td align="center"><strong>Fault Isolation &amp; Instant Replan</strong></td>
    </tr>
    <tr>
      <td><strong>Framework Compatibility</strong></td>
      <td align="center">Locked to one framework</td>
      <td align="center"><strong>HTTP Webhooks + Python SDK + MCP</strong></td>
    </tr>
    <tr>
      <td><strong>Agency Governance</strong></td>
      <td align="center">DIY</td>
      <td align="center"><strong>Workspaces, Approval Gates &amp; SLA PDF</strong></td>
    </tr>
  </tbody>
</table>

</div>

---

<h2>✨ Core Features</h2>

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧠 Algorithmic Planning &amp; Arena</h3>
      <ul>
        <li><strong>AI &amp; Template Decomposition</strong>: Converts natural-language missions into validated DAGs via Gemini (<code>decomposer.py</code>) or reusable saved templates.</li>
        <li><strong>Critical Path Method (CPM)</strong>: Computes <code>ES</code>, <code>EF</code>, <code>LS</code>, <code>LF</code>, float, and zero-slack bottlenecks.</li>
        <li><strong>4-Algorithm Benchmark</strong>: Compares <strong>FCFS</strong>, <strong>Greedy</strong>, <strong>HEFT</strong>, and <strong>Simulated Annealing</strong> side-by-side.</li>
        <li><strong>Pareto Frontier &amp; Stress Test</strong>: Interactive Time-vs-Cost trade-off curve + 25-DAG randomized chaos recovery benchmark.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🛡️ Real-Time Engine &amp; Governance</h3>
      <ul>
        <li><strong>Self-Healing Execution</strong>: Isolates crashed agents, preserves completed work, tracks <code>wasted_cost</code>, and replans pending tasks.</li>
        <li><strong>Context Chaining</strong>: Passes upstream <code>dependency_outputs</code> directly into downstream tasks.</li>
        <li><strong>Human Approval Gates &amp; Budget Kill-Switch</strong>: Pause risky steps for sign-off and cap max mission spend (<code>Max $</code>).</li>
        <li><strong>Live Debugger &amp; Cron</strong>: Pause, Resume, Single-Tick Step, <code>0.5x–4.0x</code> speed control, and recurring schedules.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🔌 Universal Multi-Agent Compatibility</h3>
      <ul>
        <li><strong>Remote HTTP / Webhook Workers</strong>: Register LangGraph, CrewAI, AutoGen, or custom agents with HMAC-SHA256 signatures &amp; exponential backoff retries.</li>
        <li><strong>Heartbeat Watchdog</strong>: Circuit breaker trips automatically if a remote worker stops responding.</li>
        <li><strong>Python SDK &amp; Local MCP Server</strong>: Drop-in <code>SwarmClient</code> (<code>sdk/</code>) and stdio MCP server (<code>mcp_server/server.py</code>).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>📊 Enterprise Control Plane UI</h3>
      <ul>
        <li><strong>Dual Theme</strong>: Crisp <em>Carbon Executive</em> (Dark) &amp; <em>Alabaster Studio</em> (Light) themes.</li>
        <li><strong>Multi-Workspace Isolation</strong>: Separate clients, tiered API keys (<code>Starter / Pro / Agency</code> quotas), and Slack/Discord/n8n webhooks.</li>
        <li><strong>Audit &amp; SLA Reports</strong>: Agent Reliability Leaderboard + CSV, JSON, and Printable PDF SLA exports.</li>
      </ul>
    </td>
  </tr>
</table>

---

<h2>🚀 Quickstart</h2>

<h3>1. Start the Backend (<code>port 8001</code>)</h3>

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt

# Optional: configure GEMINI_API_KEY in backend\.env
cd backend
uvicorn app.main:app --host 127.0.0.1 --port 8001
```

<h3>2. Start the Frontend (<code>port 5173</code>)</h3>

```powershell
cd frontend
npm install
npm run dev
```

<p>Open <strong><a href="http://localhost:5173">http://localhost:5173</a></strong> in your browser.</p>

---

<h2>🔌 Connect External Multi-Agent Workers</h2>

<p>Wrap any existing agent with a <code>POST /execute</code> endpoint (see <code>sdk/example_worker.py</code>) or use <code>sdk/swarmforge_client.py</code>:</p>

```python
from sdk.swarmforge_client import SwarmClient

client = SwarmClient(base_url="http://127.0.0.1:8001", api_key="sf_live_...")
client.register_agent(
    agent_id="crew_researcher",
    name="CrewAI Research Worker",
    skills=["research", "planning"],
    endpoint_url="http://localhost:9001/execute",
)
client.create_and_start_mission("Audit and launch SaaS MVP")
```

<h3>MCP Server Configuration (Claude Desktop / Cursor / Antigravity)</h3>

```json
{
  "mcpServers": {
    "swarmforge": {
      "command": "python",
      "args": ["mcp_server/server.py"],
      "env": { "SWARMFORGE_API_URL": "http://127.0.0.1:8001" }
    }
  }
}
```

---

<h2>📁 Repository Structure</h2>

```text
swarmforge-main/
├── backend/app/
│   ├── algorithms/      # graph.py, cpm.py, fcfs.py, scheduler.py, heft.py, annealing.py, pareto.py, stress_test.py
│   ├── db.py            # SQLite persistence (workspaces, missions, webhooks, templates, schedules, API keys, metrics)
│   ├── decomposer.py    # Gemini LLM task & agent DAG decomposer with safe fallback
│   ├── executor.py      # Async execution engine, retries, heartbeat circuit breaker, approval gates
│   └── main.py          # FastAPI REST + WebSocket server & rate-limiting middleware
├── frontend/src/        # React + Tailwind + React Flow dual-theme control plane
├── mcp_server/          # Zero-dependency local stdio MCP server
├── sdk/                 # Installable Python SDK (swarmforge-sdk) + example webhook worker
├── swarmforge-skill/    # Packaged SKILL.md for Claude Code / Cursor / Agensi.io
└── docs/                # API specification & integration guides
```

---

<div align="center">
  <sub>Built with FastAPI, React Flow, SQLite, and Algorithmic Scheduling (CPM · HEFT · Simulated Annealing · Pareto).</sub>
</div>
