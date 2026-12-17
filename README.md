# BusinessASSITANT HQ — Multi-Agent Digital Company OS

A modular multi-agent workspace and local operations dashboard designed to coordinate specialized AI department agents over a shared company memory layer.

## Agent Architecture
- **`@ceo` (CEO / Orchestrator):** High-level goal routing and cross-department coordination.
- **`@cto` (Engineering):** Software architecture, automation, and technical deliverables.
- **`@cmo` (Marketing):** Content strategy, campaigns, and social media workflows.
- **`@cso` (Sales):** Client communication and business development.
- **`@coo` (Operations):** Project management and task board tracking.
- **`@cro` (Research):** Market research, analysis, and structured reporting.

## Components
- **`.agents/skills/`** — Role-specific agent skill definitions and playbooks.
- **`company/`** — Shared structured memory (`profile.json`, `agents.json`, `tasks/board.json`, `memory/decisions.md`, and department deliverables).
- **`dashboard/`** — Local Python web server (`server.py`) and static frontend (`HTML`/`CSS`/`JS`) for live activity and task-board monitoring.

## Quick Start
```bash
python dashboard/server.py
```
