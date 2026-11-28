export type AccessLevel = 'admin' | 'manager' | 'member';

export type DecisionStatus = 'Draft' | 'Approved' | 'Reversed';
export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type ConfidentialityLevel = 'Public' | 'Internal' | 'Confidential' | 'Restricted';
export type ImpactType = 'Direct' | 'Indirect';
export type DependencyType = 'blocks' | 'triggers' | 'requires' | 'informs';
export type DependencyDirection = 'downstream' | 'bidirectional';

export interface EmployeeRow {
  id: string;
  name: string;
  team: string;
  role: string;
  email: string;
  access_level: AccessLevel;
}

export interface WorkItemRow {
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
  tags: string; // JSON string array
}

export interface DependencyRow {
  id: string;
  source_work_item_id: string;
  target_work_item_id: string;
  dependency_type: DependencyType;
  direction: DependencyDirection;
}

export interface DecisionRow {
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
  confidentiality_level: ConfidentialityLevel;
  version: number;
  schedule_shift_days: number;
  target_work_item_ids: string; // JSON string array
  ai_summary: string | null;
  created_at: string;
  updated_at: string;
}

export interface DecisionVersionRow {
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

export interface ImpactRecordRow {
  id: string;
  decision_id: string;
  decision_version: number;
  work_item_id: string;
  employee_id: string;
  team: string;
  impact_type: ImpactType;
  hop_distance: number;
  impact_path: string; // JSON string array of work_item_ids
  dependency_chain_labels: string; // JSON string array of human-readable steps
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

export interface NotificationRow {
  id: string;
  decision_id: string;
  decision_version: number;
  impact_record_id: string;
  employee_id: string;
  team: string;
  work_item_id: string;
  impact_type: ImpactType;
  title: string;
  message: string;
  required_action: string;
  redacted_context: string;
  full_context: string;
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

export interface ActivityLogRow {
  id: string;
  event_type: string;
  decision_id: string | null;
  actor_name: string;
  summary: string;
  created_at: string;
}

export interface ViewerContext {
  employee: EmployeeRow;
  canViewConfidential: boolean;
}
