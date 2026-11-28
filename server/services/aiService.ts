import { GoogleGenAI, Type } from '@google/genai';
import type Database from 'better-sqlite3';
import type { DecisionRow, EmployeeRow, ImpactRecordRow, WorkItemRow } from '../types.ts';
import { canViewerSeeConfidential } from './impactEngine.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim().length < 10) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface InterpretedDecision {
  title: string;
  description: string;
  category: string;
  department: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  confidentiality_level: 'Public' | 'Internal' | 'Confidential' | 'Restricted';
  schedule_shift_days: number;
  suggested_work_item_ids: string[];
  reasoning: string;
  source: 'gemini' | 'deterministic_fallback';
}

/**
 * Deterministic offline parser when GEMINI_API_KEY is absent or unavailable.
 */
function deterministicInterpretDecision(
  rawText: string,
  workItems: WorkItemRow[]
): InterpretedDecision {
  const lower = rawText.toLowerCase();

  // Extract schedule shift days
  let shiftDays = 0;
  const weekMatch = lower.match(/(\d+)\s*week/);
  const dayMatch = lower.match(/(\d+)\s*day/);
  const numDays = weekMatch ? parseInt(weekMatch[1], 10) * 7 : dayMatch ? parseInt(dayMatch[1], 10) : 0;

  if (numDays > 0) {
    const isEarlier = /(pull forward|accelerat|earlier|move up|shorten|expedite)/.test(lower);
    shiftDays = isEarlier ? -numDays : numDays;
  }

  let category = 'Launch & Release';
  let department = 'Product';
  if (/(payment|adyen|stripe|billing|gateway|checkout)/.test(lower)) {
    category = 'Payments & Billing';
    department = 'Finance';
  } else if (/(api|schema|endpoint|breaking|backend|infra|architecture)/.test(lower)) {
    category = 'Architecture & API';
    department = 'Engineering';
  } else if (/(marketing|campaign|press|summit|webinar|gtm)/.test(lower)) {
    category = 'Marketing & GTM';
    department = 'Marketing';
  } else if (/(scope|defer|cut|reduce|feature|roadmap)/.test(lower)) {
    category = 'Scope & Roadmap';
    department = 'Product';
  } else if (/(delivery|onboarding|enterprise|sla|customer|deadline)/.test(lower)) {
    category = 'Delivery & Operations';
    department = 'Sales';
  }

  const priority: 'Critical' | 'High' | 'Medium' | 'Low' =
    /(critical|urgent|security|breaking|launch|postpone|delay|blocker)/.test(lower)
      ? 'Critical'
      : /(high|enterprise|payment|deadline|accelerate)/.test(lower)
        ? 'High'
        : 'Medium';

  const confidentiality: 'Public' | 'Internal' | 'Confidential' | 'Restricted' =
    /(revenue|budget|margin|arr|contract|board|confidential|pricing|layoff)/.test(lower)
      ? 'Confidential'
      : 'Internal';

  // Match strictly against actual work items in SQLite
  const scored = workItems.map((wi) => {
    let score = 0;
    const tags: string[] = JSON.parse(wi.tags || '[]');
    for (const t of tags) {
      if (lower.includes(t.toLowerCase())) score += 3;
    }
    if (lower.includes(wi.team.toLowerCase())) score += 2;
    if (lower.includes(wi.program.toLowerCase())) score += 4;
    return { id: wi.id, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const matchedIds = scored.filter((s) => s.score > 0).slice(0, 2).map((s) => s.id);
  const suggestedIds = matchedIds.length > 0 ? matchedIds : workItems.slice(0, 1).map((w) => w.id);

  const cleanTitle =
    rawText.trim().length > 78 ? `${rawText.trim().slice(0, 75).trim()}...` : rawText.trim();

  return {
    title: cleanTitle || 'Operational Schedule Decision',
    description: rawText.trim(),
    category,
    department,
    priority,
    confidentiality_level: confidentiality,
    schedule_shift_days: shiftDays,
    suggested_work_item_ids: suggestedIds,
    reasoning:
      'Matched decision keywords, schedule shift indicators, and department context against the verified work-item catalog using RippleAI deterministic rules.',
    source: 'deterministic_fallback',
  };
}

export async function interpretNaturalLanguageDecision(
  db: Database.Database,
  rawText: string
): Promise<InterpretedDecision> {
  const workItems = db.prepare('SELECT * FROM work_items').all() as WorkItemRow[];
  const validIds = new Set(workItems.map((w) => w.id));

  const ai = getGeminiClient();
  if (!ai) {
    return deterministicInterpretDecision(rawText, workItems);
  }

  const catalogSummary = workItems
    .map((w) => `${w.id}: "${w.title}" [Team: ${w.team}, Program: ${w.program}]`)
    .join('\n');

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Parse the following business decision into structured fields and map it ONLY to existing Work Item IDs from the catalog below. Never invent new IDs.

User decision input:
"${rawText}"

Existing Work Items Catalog:
${catalogSummary}`,
      config: {
        systemInstruction:
          'You are RippleAI, an enterprise decision-intelligence parser. Extract structured decision metadata accurately and choose 1-3 directly affected work_item_ids strictly from the provided catalog.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            category: {
              type: Type.STRING,
              description:
                'One of: Launch & Release, Architecture & API, Payments & Billing, Scope & Roadmap, Marketing & GTM, Delivery & Operations',
            },
            department: {
              type: Type.STRING,
              description:
                'One of: Product, Engineering, QA, Marketing, Sales, Support, Security, Finance',
            },
            priority: { type: Type.STRING, description: 'Critical, High, Medium, or Low' },
            confidentiality_level: {
              type: Type.STRING,
              description: 'Public, Internal, Confidential, or Restricted',
            },
            schedule_shift_days: {
              type: Type.INTEGER,
              description: 'Positive for delay/postponement, negative for acceleration, 0 for no date shift',
            },
            suggested_work_item_ids: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            reasoning: { type: Type.STRING },
          },
          required: [
            'title',
            'description',
            'category',
            'department',
            'priority',
            'confidentiality_level',
            'schedule_shift_days',
            'suggested_work_item_ids',
            'reasoning',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const safeWorkItems = Array.isArray(parsed.suggested_work_item_ids)
      ? parsed.suggested_work_item_ids.filter((id: unknown) => typeof id === 'string' && validIds.has(id))
      : [];

    const fallback = deterministicInterpretDecision(rawText, workItems);
    const allowedPriority = new Set(['Critical', 'High', 'Medium', 'Low']);
    const allowedConf = new Set(['Public', 'Internal', 'Confidential', 'Restricted']);

    return {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : fallback.title,
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim()
          : fallback.description,
      category: typeof parsed.category === 'string' ? parsed.category : fallback.category,
      department: typeof parsed.department === 'string' ? parsed.department : fallback.department,
      priority: allowedPriority.has(parsed.priority) ? parsed.priority : fallback.priority,
      confidentiality_level: allowedConf.has(parsed.confidentiality_level)
        ? parsed.confidentiality_level
        : fallback.confidentiality_level,
      schedule_shift_days:
        typeof parsed.schedule_shift_days === 'number' && Number.isFinite(parsed.schedule_shift_days)
          ? Math.max(-90, Math.min(180, Math.round(parsed.schedule_shift_days)))
          : fallback.schedule_shift_days,
      suggested_work_item_ids: safeWorkItems.length > 0 ? safeWorkItems : fallback.suggested_work_item_ids,
      reasoning: typeof parsed.reasoning === 'string' ? parsed.reasoning : fallback.reasoning,
      source: 'gemini',
    };
  } catch (err) {
    console.warn('Gemini interpret fallback triggered:', err instanceof Error ? err.message : err);
    return deterministicInterpretDecision(rawText, workItems);
  }
}

export interface RippleIntelligenceBrief {
  executiveSummary: string;
  cascadeExplanation: string;
  criticalBottlenecks: string[];
  recommendedNextSteps: string[];
  teamBriefs: Array<{ team: string; whyAffected: string; priorityFocus: string }>;
  source: 'gemini' | 'deterministic_fallback';
  redactedForViewer: boolean;
}

function buildDeterministicBrief(
  decision: DecisionRow,
  impacts: Array<ImpactRecordRow & { work_item_title: string; employee_name: string }>,
  redactedForViewer: boolean
): RippleIntelligenceBrief {
  const direct = impacts.filter((i) => i.impact_type === 'Direct');
  const indirect = impacts.filter((i) => i.impact_type === 'Indirect');
  const teams = Array.from(new Set(impacts.map((i) => i.team)));
  const criticalItems = impacts.filter((i) => i.risk_level === 'Critical' || i.risk_level === 'High');

  const shiftLabel =
    decision.schedule_shift_days > 0
      ? `a +${decision.schedule_shift_days}-day schedule postponement`
      : decision.schedule_shift_days < 0
        ? `a ${Math.abs(decision.schedule_shift_days)}-day schedule acceleration`
        : 'a scope and requirement update';

  const executiveSummary =
    decision.status === 'Reversed'
      ? `Decision "${decision.title}" (v${decision.version}) has been reversed. ${impacts.length} work items across ${teams.length} teams have been queued for corrective alignment back to baseline dates.`
      : `Decision "${decision.title}" introduces ${shiftLabel} affecting ${direct.length} direct work item${direct.length === 1 ? '' : 's'} and cascading to ${indirect.length} indirect downstream deliverable${indirect.length === 1 ? '' : 's'} across ${teams.length} teams (${teams.join(', ')}).`;

  const deepestHop = impacts.reduce((max, i) => Math.max(max, i.hop_distance), 1);
  const cascadeExplanation = `Dependency graph traversal propagated ${deepestHop} hop${deepestHop === 1 ? '' : 's'} deep from the directly modified work items (${direct.map((d) => d.work_item_id).join(', ')}). Downstream teams (${Array.from(new Set(indirect.map((i) => i.team))).join(', ') || 'none'}) are impacted through verified blocks/triggers/requires links rather than broadcast heuristics.`;

  const criticalBottlenecks = criticalItems.slice(0, 4).map(
    (item) =>
      `${item.work_item_id} (${item.team} — ${item.work_item_title}): ${item.impact_type} impact (hop ${item.hop_distance}), due date shifted ${item.old_due_date} → ${item.new_due_date}.`
  );

  const recommendedNextSteps = [
    `Confirm acknowledgement from all ${direct.length} directly impacted owners within 24 hours to lock upstream dates.`,
    `Coordinate handoff dates across ${teams.slice(0, 4).join(', ')} before downstream teams finalize external commitments.`,
    criticalItems.length > 0
      ? `Monitor ${criticalItems.length} high/critical-risk actions in the Action Center and resolve overdue blockers first.`
      : `Track standard completion progress in the Action Center.`,
  ];

  const teamBriefs = teams.map((team) => {
    const teamImpacts = impacts.filter((i) => i.team === team);
    const hasDirect = teamImpacts.some((i) => i.impact_type === 'Direct');
    const paths = teamImpacts.map((i) => `${i.work_item_id}: ${i.work_item_title}`).join('; ');
    return {
      team,
      whyAffected: hasDirect
        ? `Directly owns primary deliverable(s) modified by this decision (${paths}).`
        : `Downstream dependency chain connects ${team} deliverables (${paths}) to upstream shifted milestones.`,
      priorityFocus: teamImpacts[0]?.recommended_action ?? 'Review task timeline and confirm readiness.',
    };
  });

  return {
    executiveSummary,
    cascadeExplanation,
    criticalBottlenecks:
      criticalBottlenecks.length > 0
        ? criticalBottlenecks
        : ['No critical-severity bottlenecks identified in the current dependency wave.'],
    recommendedNextSteps,
    teamBriefs,
    source: 'deterministic_fallback',
    redactedForViewer,
  };
}

export async function generateRippleBrief(
  db: Database.Database,
  decisionId: string,
  viewer: EmployeeRow
): Promise<RippleIntelligenceBrief> {
  const decision = db
    .prepare('SELECT * FROM decisions WHERE id = ?')
    .get(decisionId) as DecisionRow | undefined;

  if (!decision) {
    throw new Error(`Decision ${decisionId} not found`);
  }

  const impacts = db
    .prepare(
      `SELECT ir.*, wi.title as work_item_title, e.name as employee_name
       FROM impact_records ir
       JOIN work_items wi ON wi.id = ir.work_item_id
       JOIN employees e ON e.id = ir.employee_id
       WHERE ir.decision_id = ? AND ir.decision_version = ?
       ORDER BY ir.hop_distance ASC, ir.risk_level ASC`
    )
    .all(decision.id, decision.version) as Array<
    ImpactRecordRow & { work_item_title: string; employee_name: string }
  >;

  const canSeeConfidential = canViewerSeeConfidential(viewer, decision);
  const redactedForViewer = !canSeeConfidential && Boolean(decision.confidential_notes?.trim());

  const ai = getGeminiClient();
  if (!ai || impacts.length === 0) {
    return buildDeterministicBrief(decision, impacts, redactedForViewer);
  }

  const groundedFacts = impacts.map((i) => ({
    work_item_id: i.work_item_id,
    title: i.work_item_title,
    team: i.team,
    owner: i.employee_name,
    impact_type: i.impact_type,
    hop_distance: i.hop_distance,
    dependency_path: JSON.parse(i.dependency_chain_labels || '[]'),
    old_due_date: i.old_due_date,
    new_due_date: i.new_due_date,
    risk_level: i.risk_level,
    recommended_action: i.recommended_action,
  }));

  const contextSection = canSeeConfidential
    ? `Description: ${decision.description}\nConfidential Executive Notes: ${decision.confidential_notes || 'None'}`
    : `Description: ${decision.description}\n(Note: Confidential financial/board notes are redacted for this viewer's role; do NOT mention or speculate about hidden financial figures.)`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Summarize and explain ONLY the verified dependency graph impact results below. Do NOT invent any new tasks, dependencies, or employees.

Decision: ${decision.title} (Status: ${decision.status}, Version: v${decision.version}, Shift: ${decision.schedule_shift_days} days, Priority: ${decision.priority})
${contextSection}

Verified Graph-Computed Impacts:
${JSON.stringify(groundedFacts, null, 2)}`,
      config: {
        systemInstruction:
          'You are RippleAI Decision Intelligence analyst. Ground every explanation strictly in the verified dependency graph impacts provided. Be concise, executive, and actionable.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            executiveSummary: { type: Type.STRING },
            cascadeExplanation: { type: Type.STRING },
            criticalBottlenecks: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            recommendedNextSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            teamBriefs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  team: { type: Type.STRING },
                  whyAffected: { type: Type.STRING },
                  priorityFocus: { type: Type.STRING },
                },
                required: ['team', 'whyAffected', 'priorityFocus'],
              },
            },
          },
          required: [
            'executiveSummary',
            'cascadeExplanation',
            'criticalBottlenecks',
            'recommendedNextSteps',
            'teamBriefs',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const fallback = buildDeterministicBrief(decision, impacts, redactedForViewer);

    const brief: RippleIntelligenceBrief = {
      executiveSummary:
        typeof parsed.executiveSummary === 'string' && parsed.executiveSummary.trim()
          ? parsed.executiveSummary
          : fallback.executiveSummary,
      cascadeExplanation:
        typeof parsed.cascadeExplanation === 'string' && parsed.cascadeExplanation.trim()
          ? parsed.cascadeExplanation
          : fallback.cascadeExplanation,
      criticalBottlenecks:
        Array.isArray(parsed.criticalBottlenecks) && parsed.criticalBottlenecks.length > 0
          ? parsed.criticalBottlenecks
          : fallback.criticalBottlenecks,
      recommendedNextSteps:
        Array.isArray(parsed.recommendedNextSteps) && parsed.recommendedNextSteps.length > 0
          ? parsed.recommendedNextSteps
          : fallback.recommendedNextSteps,
      teamBriefs:
        Array.isArray(parsed.teamBriefs) && parsed.teamBriefs.length > 0
          ? parsed.teamBriefs
          : fallback.teamBriefs,
      source: 'gemini',
      redactedForViewer,
    };

    if (canSeeConfidential) {
      db.prepare('UPDATE decisions SET ai_summary = ? WHERE id = ?').run(
        brief.executiveSummary,
        decision.id
      );
    }

    return brief;
  } catch (err) {
    console.warn('Gemini ripple brief fallback triggered:', err instanceof Error ? err.message : err);
    return buildDeterministicBrief(decision, impacts, redactedForViewer);
  }
}
