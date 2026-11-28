# RippleAI — Intelligent Decision Impact & Action Platform

**Tagline:** *"One decision. See every ripple."*

RippleAI is a full-stack decision-intelligence platform built for **PS-02: The Ripple Effect — Decision Intelligence**. It transforms business decisions into deterministic dependency graph analyses, interactive ripple visualizations, role-redacted stakeholder notifications, and tracked corrective workflows.

## Core Capabilities

1. **Decision Input Center**: Create, categorize, and approve decisions manually, from curated enterprise presets, or via natural-language parsing constrained strictly to verified database work items.
2. **Deterministic Impact Propagation Engine**: Traverses directed and bidirectional task dependencies in SQLite to discover both directly and indirectly affected tasks, departments, and employees—with cycle protection and schedule/priority propagation.
3. **Interactive Ripple Graph**: Built with React Flow (`@xyflow/react`), supporting zoom, pan, minimap, Layered Cascade vs. Radial Ring layouts, cycle-edge highlighting, and click-to-inspect dependency path details.
4. **Smart Notification & Action Center**: Generates deduplicated, targeted notifications strictly for impacted stakeholders with acknowledge, in-progress, complete, and reopen controls.
5. **Confidentiality & Server-Side Redaction**: Enforces role-based visibility (`admin`, `manager`, `member`) and ownership checks on the server before returning API responses. Switch perspectives live in the sidebar to compare full vs. redacted views.
6. **Decision Versioning & Reversal System**: Reversing or modifying a decision increments the version, marks outdated notifications as `Superseded`, restores baseline due dates, and dispatches corrective actions.
7. **Executive Dashboard & Analytics**: Live SQLite-computed KPIs and Recharts visualizations for department impact distribution, acknowledgement/completion rates, risk profiles, and structural dependency bottlenecks.
8. **Grounded AI Assistance + Offline Fallback**: Uses `@google/genai` (`gemini-4-hydrogen`) on the server strictly to parse natural-language decisions and explain verified graph results—never inventing dependencies—with a complete deterministic fallback when offline.

## Impact Propagation Algorithm (`server/services/impactEngine.ts`)

1. **Seed Resolution**: Reads the decision's directly linked `target_work_item_ids` (or deterministically scores work items by program, department, and tags if none are specified).
2. **Adjacency Graph Construction**: Loads `work_items` and `dependencies` (`blocks`, `triggers`, `requires`, `informs`) respecting `downstream` and `bidirectional` directions.
3. **Cycle-Safe Breadth-First Search (BFS)**:
   - Initializes a FIFO queue with seed work items at `hop = 1` (`Direct` impact) and records them in a `visited` set.
   - Expands downstream edges to discover `hop >= 2` (`Indirect` impact) while storing exact shortest `impact_path` and human-readable `dependency_chain_labels`.
   - When an edge targets an already-visited ancestor node (such as the seeded QA/Engineering cycle `WI-101 → WI-102 ↔ WI-109 → WI-101`), the engine records it as a cycle-guarded back-edge and skips re-traversal—guaranteeing termination and zero duplicate impact records.
4. **Schedule, Priority & Risk Propagation**: Shifts `due_date` relative to `original_due_date` (`schedule_shift_days` for blocking/triggering paths, proportional readiness shift for informational edges) and escalates priority/risk on compressed or critical-path deliverables.
5. **Deduplicated Targeted Notifications**: Enforces uniqueness on `(decision_id, decision_version, employee_id, work_item_id)` and stores both `full_context` and `redacted_context` for role-aware API delivery.
6. **Reversal & Superseding**: On reversal or modification, prior active `impact_records` and `notifications` are atomically marked `Superseded` inside a SQLite transaction before writing baseline-restored dates and corrective actions.

## Setup & Run Locally

```bash
# Install dependencies
npm install

# Run full-stack Express + Vite dev server on port 3000
npm run dev

# Build production frontend bundle
npm run build

# Typecheck
npm run lint
```

Optional environment variable (configured in `.env` or Secrets panel):
- `GEMINI_API_KEY`: Enables Gemini-assisted natural-language decision parsing and ripple brief explanations. If unset, RippleAI automatically uses its deterministic rule-based engine offline.

## Adapting to an Official PS-02 Workbook

Replace or extend the typed arrays in `server/seedData.ts` (`SEED_EMPLOYEES`, `SEED_WORK_ITEMS`, `SEED_DEPENDENCIES`, `SEED_DECISIONS`) and click **Reset Demo Dataset** in the sidebar (or call `POST /api/demo/reset`) to re-seed SQLite and automatically recompute all ripple graphs and analytics.
