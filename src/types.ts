export type AccessLevel = 'admin' | 'manager' | 'member';
export type DecisionStatus = 'Draft' | 'Approved' | 'Reversed';
export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type ConfidentialityLevel = 'Public' | 'Internal' | 'Confidential' | 'Restricted';
export type ImpactType = 'Direct' | 'Indirect';

export type PageKey =
  | 'dashboard'
  | 'decisions'
  | 'create'
  | 'impact'
  | 'actions'
  | 'history'
  | 'analytics';

export interface Employee {
  id: string;
  name: string;
  team: string;
  role: string;
  email: string;
  access_level: AccessLevel;
}

export interface AuthUser {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  team: string;
  role: string;
  access_level: AccessLevel;
  photoURL?: string;
  authProvider?: 'password' | 'google';
}

export interface WorkItem {
  id: string;
  title: string;
  description: string;
  program: string;
  assigned_employee_id: string;
  team: string;
  status: string;
  priority: PriorityLevel;
  due_date: string;
  original_due_date: string;
  tags: string[];
}

export interface Dependency {
  id: string;
  source_work_item_id: string;
  target_work_item_id: string;
  dependency_type: 'blocks' | 'triggers' | 'requires' | 'informs';
  direction: 'downstream' | 'bidirectional';
}

export interface Decision {
  id: string;
  title: string;
  description: string;
  confidential_notes: string;
  category: string;
  department: string;
  status: DecisionStatus;
  priority: PriorityLevel;
  effective_date: string;
  owner_id: string;
  owner_name?: string;
  owner_role?: string;
  confidentiality_level: ConfidentialityLevel;
  version: number;
  schedule_shift_days: number;
  target_work_item_ids: string[];
  ai_summary: string | null;
  is_redacted: boolean;
  viewer_authorized_for_confidential: boolean;
  created_at: string;
  updated_at: string;
  impact_counts?: { total: number; direct: number; indirect: number };
  impact_summary?: {
    total: number;
    direct: number;
    indirect: number;
    teams: string[];
    stakeholders: number;
    notificationsTotal: number;
    notificationsAcked: number;
    actionsCompleted: number;
  };
}

export interface DecisionVersion {
  id: string;
  decision_id: string;
  version: number;
  change_type: 'Created' | 'Approved' | 'Modified' | 'Reversed';
  title: string;
  description: string;
  schedule_shift_days: number;
  status: DecisionStatus;
  change_summary: string;
  changed_by: string;
  impact_count: number;
  created_at: string;
}

export interface ImpactRecord {
  id: string;
  decision_id: string;
  decision_version: number;
  work_item_id: string;
  work_item_title: string;
  work_item_program: string;
  work_item_status: string;
  employee_id: string;
  employee_name: string;
  employee_role: string;
  employee_email: string;
  team: string;
  impact_type: ImpactType;
  hop_distance: number;
  impact_path: string[];
  dependency_chain_labels: string[];
  reason: string;
  recommended_action: string;
  risk_level: PriorityLevel;
  old_due_date: string;
  new_due_date: string;
  old_priority: PriorityLevel;
  new_priority: PriorityLevel;
  status: 'Active' | 'Superseded' | 'Resolved';
  created_at: string;
}

export interface NotificationItem {
  id: string;
  decision_id: string;
  decision_version: number;
  decision_title?: string;
  decision_status?: DecisionStatus;
  decision_confidentiality?: ConfidentialityLevel;
  impact_record_id: string;
  employee_id: string;
  employee_name: string;
  employee_role: string;
  employee_email?: string;
  team: string;
  work_item_id: string;
  work_item_title: string;
  work_item_program?: string;
  impact_type: ImpactType;
  title: string;
  message: string;
  required_action: string;
  visible_context: string;
  is_redacted: boolean;
  deadline: string;
  priority: PriorityLevel;
  ack_status: 'Unread' | 'Acknowledged';
  action_status: 'Pending' | 'In Progress' | 'Completed' | 'Overdue';
  is_superseded: number;
  superseded_reason: string | null;
  is_corrective: number;
  acknowledged_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface ActivityLogItem {
  id: string;
  event_type: string;
  decision_id: string | null;
  actor_name: string;
  summary: string;
  created_at: string;
}

export interface DashboardPayload {
  viewer: Employee;
  kpis: {
    totalDecisions: number;
    activeDecisions: number;
    draftDecisions: number;
    reversedDecisions: number;
    totalImpactedStakeholders: number;
    totalActiveImpacts: number;
    directImpacts: number;
    indirectImpacts: number;
    highPriorityImpacts: number;
    notificationsSent: number;
    acknowledgedNotifications: number;
    pendingAcknowledgements: number;
    pendingActions: number;
    completedActions: number;
    overdueActions: number;
  };
  teamDistribution: Array<{ team: string; direct: number; indirect: number; total: number }>;
  directVsIndirect: Array<{ name: string; value: number }>;
  notificationStatus: Array<{ status: string; count: number }>;
  recentDecisions: Decision[];
  pendingActionItems: NotificationItem[];
  recentActivity: ActivityLogItem[];
}

export interface ImpactAnalysisPayload {
  viewer: Employee;
  decision: Decision;
  summary: {
    totalImpacts: number;
    directCount: number;
    indirectCount: number;
    directTeams: string[];
    indirectTeams: string[];
    affectedEmployeeCount: number;
    cyclesHandled: number;
    maxHopDepth: number;
  };
  impacts: ImpactRecord[];
  graphEdges: Array<{
    id: string;
    source: string;
    target: string;
    dependencyType: string;
    direction: string;
    isCycleBackEdge: boolean;
  }>;
  affectedEmployees: Array<
    Employee & {
      impactCount: number;
      highestImpactType: ImpactType;
      workItems: Array<{ id: string; title: string }>;
    }
  >;
  notifications: NotificationItem[];
  versions: DecisionVersion[];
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

export interface InterpretedDecision {
  title: string;
  description: string;
  category: string;
  department: string;
  priority: PriorityLevel;
  confidentiality_level: ConfidentialityLevel;
  schedule_shift_days: number;
  suggested_work_item_ids: string[];
  reasoning: string;
  source: 'gemini' | 'deterministic_fallback';
}

export interface ActionTrackingStats {
  affectedEmployees: number;
  notificationsSent: number;
  acknowledged: number;
  pendingAck: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  superseded: number;
}

export interface HistoryDecision extends Decision {
  versions: DecisionVersion[];
  stats: {
    totalVersions: number;
    activeNotifications: number;
    supersededNotifications: number;
    correctiveNotifications: number;
  };
}

export interface AnalyticsPayload {
  summary: {
    ackRate: number;
    completionRate: number;
    overdueCount: number;
    avgScheduleShiftDays: number;
    directRatio: number;
    indirectRatio: number;
    totalDependencies: number;
    totalWorkItems: number;
  };
  impactsByDepartment: Array<{
    department: string;
    direct: number;
    indirect: number;
    total: number;
    ackRate: number;
    completionRate: number;
    pending: number;
  }>;
  bottlenecks: Array<{
    id: string;
    title: string;
    team: string;
    program: string;
    owner: string;
    downstreamDependencies: number;
    activeImpactHits: number;
    bottleneckScore: number;
    dueDate: string;
    priority: PriorityLevel;
  }>;
  riskBreakdown: Array<{ risk: PriorityLevel; count: number }>;
  impactsByCategory: Array<{ category: string; decisions: number; impacts: number }>;
  directVsIndirect: Array<{ name: string; count: number }>;
  actionStatusBreakdown: Array<{ name: string; value: number }>;
}
