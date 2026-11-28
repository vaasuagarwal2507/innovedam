import crypto from 'crypto';
import type Database from 'better-sqlite3';
import {
  SEED_DECISIONS,
  SEED_DEPENDENCIES,
  SEED_EMPLOYEES,
  SEED_WORK_ITEMS,
} from '../seedData.ts';
import type {
  ConfidentialityLevel,
  DecisionRow,
  DependencyRow,
  EmployeeRow,
  ImpactRecordRow,
  NotificationRow,
  PriorityLevel,
  WorkItemRow,
} from '../types.ts';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function shiftIsoDate(dateStr: string, days: number): string {
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return dateStr;
  }
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

const RANK_TO_PRIORITY: Record<number, PriorityLevel> = {
  1: 'Low',
  2: 'Medium',
  3: 'High',
  4: 'Critical',
};

function escalatePriority(current: PriorityLevel, shiftDays: number, hop: number): PriorityLevel {
  const rank = PRIORITY_RANK[current] ?? 2;
  if (shiftDays < 0 && hop <= 2) {
    // Schedule compression increases urgency
    return RANK_TO_PRIORITY[Math.min(4, rank + 1)];
  }
  if (shiftDays >= 10 && hop === 1) {
    return RANK_TO_PRIORITY[Math.min(4, rank + 1)];
  }
  return current;
}

function computeRiskLevel(
  workItem: WorkItemRow,
  hop: number,
  shiftDays: number,
  decisionPriority: PriorityLevel
): PriorityLevel {
  if (shiftDays < 0 && hop === 1) return 'Critical';
  if (decisionPriority === 'Critical' && hop === 1) return 'Critical';
  if (workItem.priority === 'Critical' || (decisionPriority === 'Critical' && hop === 2)) {
    return 'High';
  }
  if (hop === 2) return 'Medium';
  return 'Low';
}

export function canViewerSeeConfidential(
  viewer: EmployeeRow,
  decision: Pick<DecisionRow, 'owner_id' | 'confidentiality_level'>
): boolean {
  if (decision.confidentiality_level === 'Public' || decision.confidentiality_level === 'Internal') {
    return true;
  }
  if (viewer.access_level === 'admin') {
    return true;
  }
  if (viewer.id === decision.owner_id) {
    return true;
  }
  return false;
}

export function redactDecisionForViewer(decision: DecisionRow, viewer: EmployeeRow) {
  const authorized = canViewerSeeConfidential(viewer, decision);
  return {
    ...decision,
    target_work_item_ids: JSON.parse(decision.target_work_item_ids || '[]') as string[],
    confidential_notes: authorized
      ? decision.confidential_notes
      : '[Redacted — Confidential financial and management details are restricted to Admins and the Decision Owner]',
    is_redacted: !authorized && Boolean(decision.confidential_notes?.trim()),
    viewer_authorized_for_confidential: authorized,
  };
}

export function redactNotificationForViewer(
  notification: NotificationRow,
  decision: Pick<DecisionRow, 'owner_id' | 'confidentiality_level'>,
  viewer: EmployeeRow
) {
  const authorized = canViewerSeeConfidential(viewer, decision);
  return {
    ...notification,
    visible_context: authorized ? notification.full_context : notification.redacted_context,
    is_redacted: !authorized && notification.full_context !== notification.redacted_context,
    full_context: authorized ? notification.full_context : undefined,
  };
}

function generateTeamAction(
  team: string,
  workItem: WorkItemRow,
  decision: DecisionRow,
  hop: number,
  shiftDays: number,
  viaEdgeType: string | null,
  isReversal: boolean
): { reason: string; action: string; message: string } {
  const directionText =
    shiftDays > 0
      ? `postponed by ${shiftDays} day${shiftDays === 1 ? '' : 's'}`
      : shiftDays < 0
        ? `accelerated by ${Math.abs(shiftDays)} day${Math.abs(shiftDays) === 1 ? '' : 's'}`
        : 'modified in scope/requirements';

  if (isReversal) {
    return {
      reason: `Decision "${decision.title}" was reversed; previous ${team} schedule adjustments for "${workItem.title}" are now superseded.`,
      action: `Revert "${workItem.title}" back to baseline schedule (${workItem.original_due_date}), notify dependent counterparts, and confirm readiness.`,
      message: `Decision reversed: "${decision.title}". Prior adjustments are superseded—restore "${workItem.title}" to the baseline due date (${workItem.original_due_date}) and confirm operational alignment.`,
    };
  }

  const relationPhrase =
    hop === 1
      ? `Directly targeted by decision "${decision.title}" (${decision.category}).`
      : `Indirectly affected (${hop}-hop downstream dependency via "${viaEdgeType ?? 'depends on'}") from decision "${decision.title}".`;

  const teamSpecificActions: Record<string, string> = {
    Engineering:
      shiftDays > 0
        ? `Update deployment timeline for "${workItem.title}", adjust release branch freeze window, and coordinate dependent QA staging handoffs.`
        : shiftDays < 0
          ? `Reprioritize sprint capacity for "${workItem.title}", clear upstream blockers immediately, and lock accelerated cutover checkpoints.`
          : `Review architecture and scope impacts for "${workItem.title}", update technical specifications, and validate downstream API contracts.`,
    QA:
      shiftDays !== 0
        ? `Adjust testing schedule and staging environment reservation for "${workItem.title}" to align with the revised release milestone.`
        : `Update regression test plan and acceptance criteria for "${workItem.title}" to reflect scope changes.`,
    Marketing:
      shiftDays !== 0
        ? `Reschedule campaign assets, update the content calendar, and realign press/partner launch windows for "${workItem.title}".`
        : `Revise launch messaging, feature highlights, and collateral for "${workItem.title}" to match the approved product scope.`,
    Sales:
      shiftDays !== 0
        ? `Update enterprise customer commitments, revise go-live timelines in CRM, and brief account leads affected by "${workItem.title}".`
        : `Update customer pitch decks and active RFP commitments tied to "${workItem.title}".`,
    Support:
      shiftDays !== 0
        ? `Revise support readiness staffing, shift extended launch coverage dates, and update escalation runbooks for "${workItem.title}".`
        : `Update help center guides, troubleshooting playbooks, and customer enablement materials for "${workItem.title}".`,
    Security:
      shiftDays !== 0
        ? `Realign penetration verification sign-off window and compliance audit checkpoints for "${workItem.title}".`
        : `Re-evaluate threat model and security sign-off criteria for "${workItem.title}".`,
    Finance:
      shiftDays !== 0
        ? `Adjust revenue recognition milestones, billing cutover schedules, and forecast dates linked to "${workItem.title}".`
        : `Validate billing reconciliation rules and contract margin impact for "${workItem.title}".`,
    Product:
      `Update release roadmap milestones, align cross-functional program trackers, and communicate updated readiness criteria for "${workItem.title}".`,
  };

  const action =
    teamSpecificActions[team] ??
    `Review task "${workItem.title}", align dependent deliverables, and update delivery dates.`;

  const message =
    hop === 1
      ? `"${decision.title}" has been ${directionText}. ${action}`
      : `Upstream dependency shifted because "${decision.title}" was ${directionText}. ${action}`;

  return {
    reason: relationPhrase,
    action,
    message,
  };
}

/**
 * Deterministically match seed work items if the user didn't explicitly pick any.
 */
export function resolveSeedWorkItems(
  db: Database.Database,
  explicitIds: string[],
  title: string,
  description: string,
  department: string
): string[] {
  const allItems = db.prepare('SELECT * FROM work_items').all() as WorkItemRow[];
  const validIds = new Set(allItems.map((w) => w.id));
  const filteredExplicit = explicitIds.filter((id) => validIds.has(id));
  if (filteredExplicit.length > 0) {
    return Array.from(new Set(filteredExplicit));
  }

  const corpus = `${title} ${description} ${department}`.toLowerCase();
  const scored = allItems.map((item) => {
    let score = 0;
    const tags: string[] = JSON.parse(item.tags || '[]');
    for (const tag of tags) {
      if (corpus.includes(tag.toLowerCase())) {
        score += 3;
      }
    }
    if (corpus.includes(item.program.toLowerCase())) score += 4;
    if (item.team.toLowerCase() === department.toLowerCase()) score += 2;
    const titleWords = item.title.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    for (const word of titleWords) {
      if (corpus.includes(word)) score += 1;
    }
    return { id: item.id, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.filter((s) => s.score > 0).slice(0, 2).map((s) => s.id);
  if (top.length > 0) {
    return top;
  }
  return allItems.length > 0 ? [allItems[0].id] : [];
}

export interface TraversalResult {
  impactsCreated: number;
  notificationsCreated: number;
  directCount: number;
  indirectCount: number;
  cyclesDetected: Array<{ from: string; to: string; dependencyType: string }>;
  affectedTeams: string[];
  affectedEmployeeIds: string[];
}

/**
 * Cycle-Safe Breadth-First Search (BFS) Impact Propagation Engine.
 *
 * Algorithm:
 * 1. Load all work items and directed/bidirectional dependency edges from SQLite.
 * 2. Resolve direct seed work items (hop = 1).
 * 3. Execute BFS queue maintaining `visited` set and shortest path metadata:
 *    - Hop 1 = Direct Impact
 *    - Hop >= 2 = Indirect Impact
 *    - Any edge leading to an already-visited node is recorded in `cyclesDetected`
 *      and safely skipped to guarantee termination and zero duplicate impact records.
 * 4. Propagate schedule shifts, priority escalations, and risk levels along valid paths.
 * 5. Create deduplicated targeted notifications strictly for stakeholders assigned to
 *    affected work items, attaching separate `redacted_context` and `full_context` strings.
 */
export function runImpactAnalysis(
  db: Database.Database,
  decisionId: string,
  options: {
    actorName?: string;
    isReversal?: boolean;
    supersededReason?: string;
  } = {}
): TraversalResult {
  const decision = db
    .prepare('SELECT * FROM decisions WHERE id = ?')
    .get(decisionId) as DecisionRow | undefined;

  if (!decision) {
    throw new Error(`Decision ${decisionId} not found`);
  }

  const workItems = db.prepare('SELECT * FROM work_items').all() as WorkItemRow[];
  const workItemMap = new Map(workItems.map((w) => [w.id, w]));

  const employees = db.prepare('SELECT * FROM employees').all() as EmployeeRow[];
  const employeeMap = new Map(employees.map((e) => [e.id, e]));

  const deps = db.prepare('SELECT * FROM dependencies').all() as DependencyRow[];

  // Build adjacency list respecting relationship direction
  const adjacency = new Map<string, Array<{ targetId: string; type: string; depId: string }>>();
  for (const dep of deps) {
    if (!adjacency.has(dep.source_work_item_id)) {
      adjacency.set(dep.source_work_item_id, []);
    }
    adjacency.get(dep.source_work_item_id)!.push({
      targetId: dep.target_work_item_id,
      type: dep.dependency_type,
      depId: dep.id,
    });
    if (dep.direction === 'bidirectional') {
      if (!adjacency.has(dep.target_work_item_id)) {
        adjacency.set(dep.target_work_item_id, []);
      }
      adjacency.get(dep.target_work_item_id)!.push({
        targetId: dep.source_work_item_id,
        type: dep.dependency_type,
        depId: dep.id,
      });
    }
  }

  const explicitTargetIds: string[] = JSON.parse(decision.target_work_item_ids || '[]');
  const seedIds = resolveSeedWorkItems(
    db,
    explicitTargetIds,
    decision.title,
    decision.description,
    decision.department
  );

  // Persist resolved target work items if previously empty
  if (explicitTargetIds.length === 0 && seedIds.length > 0) {
    db.prepare('UPDATE decisions SET target_work_item_ids = ? WHERE id = ?').run(
      JSON.stringify(seedIds),
      decision.id
    );
  }

  interface QueueNode {
    workItemId: string;
    hop: number;
    path: string[];
    chainLabels: string[];
    viaEdgeType: string | null;
  }

  const visited = new Set<string>();
  const queue: QueueNode[] = [];
  const discovered: QueueNode[] = [];
  const cyclesDetected: Array<{ from: string; to: string; dependencyType: string }> = [];

  for (const seedId of seedIds) {
    const wi = workItemMap.get(seedId);
    if (!wi || visited.has(seedId)) continue;
    visited.add(seedId);
    const node: QueueNode = {
      workItemId: seedId,
      hop: 1,
      path: [seedId],
      chainLabels: [`Decision → ${wi.id} (${wi.team})`],
      viaEdgeType: null,
    };
    queue.push(node);
  }

  // Cycle-safe BFS traversal (max depth 5 safeguard)
  while (queue.length > 0) {
    const current = queue.shift()!;
    discovered.push(current);

    if (current.hop >= 5) continue;

    const neighbors = adjacency.get(current.workItemId) ?? [];
    for (const edge of neighbors) {
      if (!workItemMap.has(edge.targetId)) continue;

      if (visited.has(edge.targetId)) {
        // Record cycle or convergent edge safely without duplicating impacts
        if (current.path.includes(edge.targetId)) {
          cyclesDetected.push({
            from: current.workItemId,
            to: edge.targetId,
            dependencyType: edge.type,
          });
        }
        continue;
      }

      visited.add(edge.targetId);
      const targetWi = workItemMap.get(edge.targetId)!;
      queue.push({
        workItemId: edge.targetId,
        hop: current.hop + 1,
        path: [...current.path, edge.targetId],
        chainLabels: [
          ...current.chainLabels,
          `${current.workItemId} —[${edge.type}]→ ${targetWi.id} (${targetWi.team})`,
        ],
        viaEdgeType: edge.type,
      });
    }
  }

  const nowIso = new Date().toISOString();
  const isReversal = Boolean(options.isReversal);
  const shiftDays = isReversal ? 0 : decision.schedule_shift_days;

  const transaction = db.transaction(() => {
    // Supersede any existing active impact records & notifications for previous runs of this decision
    const supersedeReason =
      options.supersededReason ??
      (isReversal
        ? `Superseded by Decision v${decision.version} reversal`
        : `Superseded by re-analysis at Decision v${decision.version}`);

    db.prepare(
      `UPDATE impact_records SET status = 'Superseded' WHERE decision_id = ? AND status = 'Active'`
    ).run(decision.id);

    db.prepare(
      `UPDATE notifications
       SET is_superseded = 1, superseded_reason = ?
       WHERE decision_id = ? AND is_superseded = 0`
    ).run(supersedeReason, decision.id);

    const insertImpact = db.prepare(`
      INSERT INTO impact_records (
        id, decision_id, decision_version, work_item_id, employee_id, team,
        impact_type, hop_distance, impact_path, dependency_chain_labels,
        reason, recommended_action, risk_level, old_due_date, new_due_date,
        old_priority, new_priority, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertNotification = db.prepare(`
      INSERT INTO notifications (
        id, decision_id, decision_version, impact_record_id, employee_id, team,
        work_item_id, impact_type, title, message, required_action,
        redacted_context, full_context, deadline, priority,
        ack_status, action_status, is_superseded, superseded_reason,
        is_corrective, acknowledged_at, completed_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const updateWorkItem = db.prepare(`
      UPDATE work_items SET due_date = ?, priority = ?, status = ? WHERE id = ?
    `);

    const dedupNotifKey = new Set<string>();
    let impactsCreated = 0;
    let notificationsCreated = 0;
    let directCount = 0;
    let indirectCount = 0;
    const teamSet = new Set<string>();
    const empSet = new Set<string>();

    for (const node of discovered) {
      const wi = workItemMap.get(node.workItemId)!;
      const emp = employeeMap.get(wi.assigned_employee_id);
      if (!emp) continue;

      const impactType = node.hop === 1 ? 'Direct' : 'Indirect';
      if (impactType === 'Direct') directCount++;
      else indirectCount++;

      teamSet.add(wi.team);
      empSet.add(emp.id);

      const oldDueDate = wi.due_date;
      const effectiveShift = isReversal
        ? 0
        : node.hop === 1
          ? shiftDays
          : node.viaEdgeType === 'blocks' || node.viaEdgeType === 'triggers'
            ? shiftDays
            : Math.round(shiftDays * 0.75);

      const newDueDate = isReversal
        ? wi.original_due_date
        : shiftIsoDate(wi.original_due_date, effectiveShift);

      const newPriority = isReversal
        ? wi.priority
        : escalatePriority(wi.priority, shiftDays, node.hop);

      const riskLevel = isReversal
        ? 'High'
        : computeRiskLevel(wi, node.hop, shiftDays, decision.priority);

      const generated = generateTeamAction(
        wi.team,
        wi,
        decision,
        node.hop,
        shiftDays,
        node.viaEdgeType,
        isReversal
      );

      const impactId = uid('IMP');
      insertImpact.run(
        impactId,
        decision.id,
        decision.version,
        wi.id,
        emp.id,
        wi.team,
        impactType,
        node.hop,
        JSON.stringify(node.path),
        JSON.stringify(node.chainLabels),
        generated.reason,
        generated.action,
        riskLevel,
        oldDueDate,
        newDueDate,
        wi.priority,
        newPriority,
        isReversal ? 'Resolved' : 'Active',
        nowIso
      );
      impactsCreated++;

      // Update work item schedule & status to reflect approved decision or reversal
      const updatedStatus = isReversal
        ? 'In Progress'
        : riskLevel === 'Critical'
          ? 'At Risk'
          : wi.status;
      updateWorkItem.run(newDueDate, newPriority, updatedStatus, wi.id);

      // Deduplicated targeted stakeholder notification
      const dedupKey = `${decision.id}:${decision.version}:${emp.id}:${wi.id}`;
      if (!dedupNotifKey.has(dedupKey)) {
        dedupNotifKey.add(dedupKey);
        const notifId = uid('NTF');
        const redactedContext = `Decision: ${decision.title} (${decision.category}). Public operational context: ${decision.description}`;
        const fullContext = decision.confidential_notes
          ? `${redactedContext}\n\n${decision.confidential_notes}`
          : redactedContext;

        const notifTitle = isReversal
          ? `Corrective Action (${wi.team}): Revert changes for ${wi.title}`
          : `${impactType} Ripple (${wi.team}): ${wi.title}`;

        // Set realistic deadline 2 days before the revised due date (or effective date + 2d)
        const actionDeadline = shiftIsoDate(newDueDate, -2);

        insertNotification.run(
          notifId,
          decision.id,
          decision.version,
          impactId,
          emp.id,
          wi.team,
          wi.id,
          impactType,
          notifTitle,
          generated.message,
          generated.action,
          redactedContext,
          fullContext,
          actionDeadline,
          riskLevel,
          'Unread',
          'Pending',
          0,
          null,
          isReversal ? 1 : 0,
          null,
          null,
          nowIso
        );
        notificationsCreated++;
      }
    }

    // Log activity
    db.prepare(
      `INSERT INTO activity_log (id, event_type, decision_id, actor_name, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      uid('ACT'),
      isReversal ? 'decision_reversed' : 'impact_analyzed',
      decision.id,
      options.actorName ?? 'RippleAI Engine',
      isReversal
        ? `Reversed "${decision.title}" (v${decision.version}): superseded prior actions and issued ${notificationsCreated} corrective notifications across ${teamSet.size} teams.`
        : `Analyzed "${decision.title}" (v${decision.version}): found ${directCount} direct & ${indirectCount} indirect impacts across ${teamSet.size} teams (${notificationsCreated} targeted notifications).`,
      nowIso
    );

    return {
      impactsCreated,
      notificationsCreated,
      directCount,
      indirectCount,
      cyclesDetected,
      affectedTeams: Array.from(teamSet),
      affectedEmployeeIds: Array.from(empSet),
    };
  });

  return transaction();
}

/**
 * Seeds the SQLite database if empty, or wipes and re-seeds cleanly for Demo Reset.
 */
export function seedDatabase(db: Database.Database, forceReset = false): void {
  const empCount = (db.prepare('SELECT COUNT(*) as c FROM employees').get() as { c: number }).c;
  if (empCount > 0 && !forceReset) {
    return;
  }

  const clearAndInsert = db.transaction(() => {
    db.exec(`
      DELETE FROM activity_log;
      DELETE FROM notifications;
      DELETE FROM impact_records;
      DELETE FROM decision_versions;
      DELETE FROM decisions;
      DELETE FROM dependencies;
      DELETE FROM work_items;
      DELETE FROM employees;
    `);

    const insEmp = db.prepare(
      `INSERT INTO employees (id, name, team, role, email, access_level) VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const e of SEED_EMPLOYEES) {
      insEmp.run(e.id, e.name, e.team, e.role, e.email, e.access_level);
    }

    const insWi = db.prepare(
      `INSERT INTO work_items (id, title, description, program, assigned_employee_id, team, status, priority, due_date, original_due_date, tags)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const w of SEED_WORK_ITEMS) {
      insWi.run(
        w.id,
        w.title,
        w.description,
        w.program,
        w.assigned_employee_id,
        w.team,
        w.status,
        w.priority,
        w.due_date,
        w.due_date,
        JSON.stringify(w.tags)
      );
    }

    const insDep = db.prepare(
      `INSERT INTO dependencies (id, source_work_item_id, target_work_item_id, dependency_type, direction)
       VALUES (?, ?, ?, ?, ?)`
    );
    for (const d of SEED_DEPENDENCIES) {
      insDep.run(d.id, d.source_work_item_id, d.target_work_item_id, d.dependency_type, d.direction);
    }

    const insDec = db.prepare(
      `INSERT INTO decisions (
        id, title, description, confidential_notes, category, department,
        status, priority, effective_date, owner_id, confidentiality_level,
        version, schedule_shift_days, target_work_item_ids, ai_summary, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const insVer = db.prepare(
      `INSERT INTO decision_versions (
        id, decision_id, version, change_type, title, description,
        schedule_shift_days, status, change_summary, changed_by, impact_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const empNameMap = new Map(SEED_EMPLOYEES.map((e) => [e.id, e.name]));

    for (const dec of SEED_DECISIONS) {
      insDec.run(
        dec.id,
        dec.title,
        dec.description,
        dec.confidential_notes,
        dec.category,
        dec.department,
        dec.status,
        dec.priority,
        dec.effective_date,
        dec.owner_id,
        dec.confidentiality_level,
        1,
        dec.schedule_shift_days,
        JSON.stringify(dec.target_work_item_ids),
        null,
        dec.created_at,
        dec.created_at
      );

      insVer.run(
        uid('VER'),
        dec.id,
        1,
        dec.status === 'Approved' ? 'Approved' : 'Created',
        dec.title,
        dec.description,
        dec.schedule_shift_days,
        dec.status,
        dec.status === 'Approved'
          ? `Initial decision approved and propagated across dependency graph.`
          : `Draft decision created awaiting executive approval.`,
        empNameMap.get(dec.owner_id) ?? 'System',
        0,
        dec.created_at
      );
    }
  });

  clearAndInsert();

  // Run deterministic ripple analysis for all pre-approved decisions so dashboard & demo are rich immediately
  const approvedDecisions = db
    .prepare(`SELECT * FROM decisions WHERE status = 'Approved' ORDER BY created_at ASC`)
    .all() as DecisionRow[];

  for (const dec of approvedDecisions) {
    const result = runImpactAnalysis(db, dec.id, { actorName: 'RippleAI Initial Sync' });
    db.prepare(
      `UPDATE decision_versions SET impact_count = ? WHERE decision_id = ? AND version = 1`
    ).run(result.impactsCreated, dec.id);
  }

  // Mark a realistic subset of notifications as Acknowledged / Completed / Overdue so tracking charts show meaningful progress
  const allNotifs = db
    .prepare(`SELECT id, decision_id, team, impact_type FROM notifications WHERE is_superseded = 0 ORDER BY created_at ASC`)
    .all() as Array<{ id: string; decision_id: string; team: string; impact_type: string }>;

  const nowIso = new Date().toISOString();
  const markAck = db.prepare(
    `UPDATE notifications SET ack_status = 'Acknowledged', action_status = ?, acknowledged_at = ?, completed_at = ? WHERE id = ?`
  );

  allNotifs.forEach((n, idx) => {
    if (n.decision_id === 'DEC-001') {
      if (idx % 4 === 0) {
        markAck.run('Completed', nowIso, nowIso, n.id);
      } else if (idx % 4 === 1) {
        markAck.run('In Progress', nowIso, null, n.id);
      } else if (idx % 5 === 0) {
        db.prepare(`UPDATE notifications SET action_status = 'Overdue' WHERE id = ?`).run(n.id);
      }
    } else if (n.decision_id === 'DEC-005' || n.decision_id === 'DEC-004') {
      if (idx % 2 === 0) {
        markAck.run('Completed', nowIso, nowIso, n.id);
      } else {
        markAck.run('In Progress', nowIso, null, n.id);
      }
    } else if (n.decision_id === 'DEC-002' && idx % 3 === 0) {
      markAck.run('In Progress', nowIso, null, n.id);
    }
  });
}
