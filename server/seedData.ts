import type {
  AccessLevel,
  ConfidentialityLevel,
  DecisionStatus,
  DependencyDirection,
  DependencyType,
  PriorityLevel,
} from './types.ts';

export interface SeedEmployee {
  id: string;
  name: string;
  team: string;
  role: string;
  email: string;
  access_level: AccessLevel;
}

export interface SeedWorkItem {
  id: string;
  title: string;
  description: string;
  program: string;
  assigned_employee_id: string;
  team: string;
  status: string;
  priority: PriorityLevel;
  due_date: string;
  tags: string[];
}

export interface SeedDependency {
  id: string;
  source_work_item_id: string;
  target_work_item_id: string;
  dependency_type: DependencyType;
  direction: DependencyDirection;
}

export interface SeedDecision {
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
  schedule_shift_days: number;
  target_work_item_ids: string[];
  created_at: string;
}

export const SEED_EMPLOYEES: SeedEmployee[] = [
  {
    id: 'EMP-001',
    name: 'Claire Callahan',
    team: 'Product',
    role: 'VP of Product',
    email: 'claire.callahan@clearbridgehq.com',
    access_level: 'admin',
  },
  {
    id: 'EMP-002',
    name: 'Daniel Park',
    team: 'Engineering',
    role: 'Principal Release Engineer',
    email: 'daniel.park@clearbridgehq.com',
    access_level: 'manager',
  },
  {
    id: 'EMP-003',
    name: 'Neha Deshmukh',
    team: 'Engineering',
    role: 'Staff Backend Engineer',
    email: 'neha.deshmukh@clearbridgehq.com',
    access_level: 'member',
  },
  {
    id: 'EMP-004',
    name: 'Samuel Adeyemi',
    team: 'QA',
    role: 'QA Automation Lead',
    email: 'samuel.adeyemi@clearbridgehq.com',
    access_level: 'manager',
  },
  {
    id: 'EMP-005',
    name: 'Lauren Mitchell',
    team: 'Marketing',
    role: 'Campaign Operations Specialist',
    email: 'lauren.mitchell@clearbridgehq.com',
    access_level: 'member',
  },
  {
    id: 'EMP-006',
    name: 'Diego Morales',
    team: 'Marketing',
    role: 'Director of Product Marketing',
    email: 'diego.morales@clearbridgehq.com',
    access_level: 'manager',
  },
  {
    id: 'EMP-007',
    name: 'Stephanie Cho',
    team: 'Sales',
    role: 'Enterprise Account Director',
    email: 'stephanie.cho@clearbridgehq.com',
    access_level: 'member',
  },
  {
    id: 'EMP-008',
    name: 'Tariq Hassan',
    team: 'Support',
    role: 'Customer Readiness Lead',
    email: 'tariq.hassan@clearbridgehq.com',
    access_level: 'member',
  },
  {
    id: 'EMP-009',
    name: 'Natalie Romero',
    team: 'Security',
    role: 'Application Security Architect',
    email: 'natalie.romero@clearbridgehq.com',
    access_level: 'manager',
  },
  {
    id: 'EMP-010',
    name: 'Patrick Doyle',
    team: 'Finance',
    role: 'Billing & Revenue Operations Lead',
    email: 'patrick.doyle@clearbridgehq.com',
    access_level: 'admin',
  },
  {
    id: 'EMP-011',
    name: 'Grace Lin',
    team: 'Engineering',
    role: 'API Platform Lead',
    email: 'grace.lin@clearbridgehq.com',
    access_level: 'manager',
  },
  {
    id: 'EMP-012',
    name: 'Jordan Brooks',
    team: 'Sales',
    role: 'Solutions Engineering Manager',
    email: 'jordan.brooks@clearbridgehq.com',
    access_level: 'manager',
  },
  {
    id: 'EMP-013',
    name: 'Kavita Sharma',
    team: 'Support',
    role: 'Documentation & Enablement Specialist',
    email: 'kavita.sharma@clearbridgehq.com',
    access_level: 'member',
  },
  {
    id: 'EMP-014',
    name: 'Piotr Nowak',
    team: 'QA',
    role: 'Performance & Load Test Engineer',
    email: 'piotr.nowak@clearbridgehq.com',
    access_level: 'member',
  },
];

export const SEED_WORK_ITEMS: SeedWorkItem[] = [
  // Program 1: Orion v2.0 Product Launch
  {
    id: 'WI-101',
    title: 'Production Release Cutover & Deployment Pipeline',
    description: 'Freeze Platform v2.4 release branch, execute blue-green deployment checklist, and validate production cluster failover.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-002',
    team: 'Engineering',
    status: 'In Progress',
    priority: 'Critical',
    due_date: '2026-12-08',
    tags: ['launch', 'release', 'deployment', 'orion', 'engineering'],
  },
  {
    id: 'WI-102',
    title: 'End-to-End Regression & Staging Sign-off',
    description: 'Complete automated regression suite, multi-tenant smoke tests, and release candidate certification.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-004',
    team: 'QA',
    status: 'In Progress',
    priority: 'Critical',
    due_date: '2026-12-06',
    tags: ['launch', 'qa', 'testing', 'regression', 'orion'],
  },
  {
    id: 'WI-103',
    title: 'SOC2 Penetration Verification & Security Sign-off',
    description: 'Validate SSO token isolation patches and issue formal security clearance for production release.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-009',
    team: 'Security',
    status: 'At Risk',
    priority: 'Critical',
    due_date: '2026-12-05',
    tags: ['launch', 'security', 'sso', 'compliance', 'orion'],
  },
  {
    id: 'WI-104',
    title: 'Launch Day Paid Media & Email Campaign Rollout',
    description: 'Coordinate press embargo lift, paid acquisition bursts, social announcements, and customer webinar schedule.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-005',
    team: 'Marketing',
    status: 'Planned',
    priority: 'High',
    due_date: '2026-12-09',
    tags: ['launch', 'marketing', 'campaign', 'gtm', 'orion'],
  },
  {
    id: 'WI-105',
    title: 'Launch Messaging, Press Kit & Partner Co-Marketing',
    description: 'Finalize analyst briefing deck, partner press quotes, and product landing page copy for release day.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-006',
    team: 'Marketing',
    status: 'In Progress',
    priority: 'High',
    due_date: '2026-12-07',
    tags: ['launch', 'marketing', 'messaging', 'partner', 'campaign'],
  },
  {
    id: 'WI-106',
    title: 'Enterprise Customer Go-Live Commitments & SLAs',
    description: 'Communicate exact migration dates and contract milestones to 18 lighthouse enterprise accounts.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-007',
    team: 'Sales',
    status: 'In Progress',
    priority: 'High',
    due_date: '2026-12-10',
    tags: ['launch', 'sales', 'customers', 'commitments', 'enterprise'],
  },
  {
    id: 'WI-107',
    title: 'Tier-2 Support Readiness & Incident Runbooks',
    description: 'Staff extended launch-week shifts, finalize escalation trees, and verify incident triage macros.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-008',
    team: 'Support',
    status: 'Planned',
    priority: 'High',
    due_date: '2026-12-08',
    tags: ['launch', 'support', 'readiness', 'runbooks', 'operations'],
  },
  {
    id: 'WI-108',
    title: 'Help Center Guides & Customer Onboarding Playbooks',
    description: 'Publish release notes, migration walkthroughs, and admin configuration tutorials.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-013',
    team: 'Support',
    status: 'In Progress',
    priority: 'Medium',
    due_date: '2026-12-09',
    tags: ['launch', 'documentation', 'support', 'onboarding'],
  },
  {
    id: 'WI-109',
    title: 'High-Concurrency Load & Stress Benchmarking',
    description: 'Verify 50k RPS checkout and analytics pipeline stability under simulated launch-day surge.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-014',
    team: 'QA',
    status: 'In Progress',
    priority: 'High',
    due_date: '2026-12-07',
    tags: ['launch', 'qa', 'load', 'performance', 'testing'],
  },

  // Program 2: Payments Modernization
  {
    id: 'WI-201',
    title: 'Dual-Rail Payment Gateway Integration (Adyen + Stripe)',
    description: 'Implement tokenized checkout routing, webhook idempotency, and regional fallback rules.',
    program: 'Payments Modernization',
    assigned_employee_id: 'EMP-003',
    team: 'Engineering',
    status: 'In Progress',
    priority: 'Critical',
    due_date: '2026-12-15',
    tags: ['payment', 'gateway', 'billing', 'checkout', 'engineering'],
  },
  {
    id: 'WI-202',
    title: 'PCI-DSS Vault & Webhook Signature Audit',
    description: 'Verify cardholder data isolation, key rotation policy, and webhook HMAC verification.',
    program: 'Payments Modernization',
    assigned_employee_id: 'EMP-009',
    team: 'Security',
    status: 'Planned',
    priority: 'Critical',
    due_date: '2026-12-18',
    tags: ['payment', 'security', 'pci', 'compliance'],
  },
  {
    id: 'WI-203',
    title: 'Automated Ledger Reconciliation & Payout Mapping',
    description: 'Map settlement fee schedules, multi-currency tax codes, and ERP journal entries for dual gateways.',
    program: 'Payments Modernization',
    assigned_employee_id: 'EMP-010',
    team: 'Finance',
    status: 'Planned',
    priority: 'High',
    due_date: '2026-12-20',
    tags: ['payment', 'finance', 'billing', 'reconciliation', 'revenue'],
  },
  {
    id: 'WI-204',
    title: 'Checkout Sandbox Regression & Declined-Card Matrix',
    description: 'Execute 3DS2 challenge flows, refund reversals, and failed-payment retry testing across 12 currencies.',
    program: 'Payments Modernization',
    assigned_employee_id: 'EMP-004',
    team: 'QA',
    status: 'Planned',
    priority: 'High',
    due_date: '2026-12-19',
    tags: ['payment', 'qa', 'checkout', 'testing'],
  },
  {
    id: 'WI-205',
    title: 'Billing Dispute & Refund Triage Playbook',
    description: 'Update support escalation scripts for dual-gateway chargebacks and instant refund lookups.',
    program: 'Payments Modernization',
    assigned_employee_id: 'EMP-008',
    team: 'Support',
    status: 'Planned',
    priority: 'Medium',
    due_date: '2026-12-22',
    tags: ['payment', 'support', 'billing', 'refunds'],
  },

  // Program 3: Core API v3 & Feature Scope
  {
    id: 'WI-301',
    title: 'Core Public API v3 Schema & Versioning Rollout',
    description: 'Ship unified cursor pagination, strict ISO timestamps, and deprecation headers on v2 endpoints.',
    program: 'Core API v3',
    assigned_employee_id: 'EMP-011',
    team: 'Engineering',
    status: 'In Progress',
    priority: 'Critical',
    due_date: '2026-12-12',
    tags: ['api', 'schema', 'platform', 'breaking', 'engineering'],
  },
  {
    id: 'WI-302',
    title: 'Partner SDK & Enterprise Integration Migration Guide',
    description: 'Update TypeScript/Python SDK packages and deliver breaking-change migration briefs to solutions engineers.',
    program: 'Core API v3',
    assigned_employee_id: 'EMP-012',
    team: 'Sales',
    status: 'Planned',
    priority: 'High',
    due_date: '2026-12-16',
    tags: ['api', 'sdk', 'enterprise', 'migration', 'sales'],
  },
  {
    id: 'WI-303',
    title: 'Q1 Custom Cohort Analytics Module',
    description: 'Deliver drag-and-drop cohort builder and exportable executive dashboards for Pro tier.',
    program: 'Platform v2.4 Release',
    assigned_employee_id: 'EMP-001',
    team: 'Product',
    status: 'In Progress',
    priority: 'High',
    due_date: '2026-12-14',
    tags: ['scope', 'feature', 'analytics', 'roadmap', 'product'],
  },
  {
    id: 'WI-304',
    title: 'Enterprise Onboarding Delivery Milestone (Redwood & Beacon)',
    description: 'Complete dedicated tenant provisioning, SSO federation, and live admin training workshops.',
    program: 'Enterprise Readiness',
    assigned_employee_id: 'EMP-012',
    team: 'Sales',
    status: 'In Progress',
    priority: 'Critical',
    due_date: '2026-12-19',
    tags: ['delivery', 'deadline', 'enterprise', 'onboarding', 'sales'],
  },
  {
    id: 'WI-305',
    title: 'Enterprise Tenant Provisioning Scripts & Infra Quotas',
    description: 'Automate isolated database provisioning and dedicated throughput limits for strategic accounts.',
    program: 'Enterprise Readiness',
    assigned_employee_id: 'EMP-003',
    team: 'Engineering',
    status: 'In Progress',
    priority: 'High',
    due_date: '2026-12-14',
    tags: ['delivery', 'provisioning', 'engineering', 'enterprise'],
  },
  {
    id: 'WI-306',
    title: 'Revenue Recognition & Q4 Forecast Adjustment',
    description: 'Update ARR recognition schedule and enterprise billing start dates based on go-live commitments.',
    program: 'Enterprise Readiness',
    assigned_employee_id: 'EMP-010',
    team: 'Finance',
    status: 'Planned',
    priority: 'Medium',
    due_date: '2026-12-21',
    tags: ['finance', 'revenue', 'forecast', 'launch', 'delivery'],
  },
];

// Realistic multi-hop DAG + one deliberate bidirectional QA<->Engineering cycle (WI-102 <-> WI-109)
// to prove cycle-safe BFS traversal without infinite recursion or duplicate impacts.
export const SEED_DEPENDENCIES: SeedDependency[] = [
  // Orion v2.0 Launch dependency graph (3 hops deep)
  { id: 'DEP-01', source_work_item_id: 'WI-103', target_work_item_id: 'WI-101', dependency_type: 'blocks', direction: 'downstream' },
  { id: 'DEP-02', source_work_item_id: 'WI-101', target_work_item_id: 'WI-102', dependency_type: 'triggers', direction: 'downstream' },
  { id: 'DEP-03', source_work_item_id: 'WI-101', target_work_item_id: 'WI-104', dependency_type: 'triggers', direction: 'downstream' },
  { id: 'DEP-04', source_work_item_id: 'WI-101', target_work_item_id: 'WI-106', dependency_type: 'blocks', direction: 'downstream' },
  { id: 'DEP-05', source_work_item_id: 'WI-101', target_work_item_id: 'WI-107', dependency_type: 'requires', direction: 'downstream' },
  { id: 'DEP-06', source_work_item_id: 'WI-102', target_work_item_id: 'WI-109', dependency_type: 'requires', direction: 'bidirectional' },
  { id: 'DEP-07', source_work_item_id: 'WI-109', target_work_item_id: 'WI-101', dependency_type: 'informs', direction: 'downstream' }, // Intentional cycle back to WI-101!
  { id: 'DEP-08', source_work_item_id: 'WI-104', target_work_item_id: 'WI-105', dependency_type: 'requires', direction: 'downstream' },
  { id: 'DEP-09', source_work_item_id: 'WI-107', target_work_item_id: 'WI-108', dependency_type: 'triggers', direction: 'downstream' },
  { id: 'DEP-10', source_work_item_id: 'WI-106', target_work_item_id: 'WI-306', dependency_type: 'informs', direction: 'downstream' },
  { id: 'DEP-11', source_work_item_id: 'WI-106', target_work_item_id: 'WI-304', dependency_type: 'blocks', direction: 'downstream' },

  // Payments Modernization dependency graph
  { id: 'DEP-12', source_work_item_id: 'WI-201', target_work_item_id: 'WI-202', dependency_type: 'requires', direction: 'downstream' },
  { id: 'DEP-13', source_work_item_id: 'WI-201', target_work_item_id: 'WI-204', dependency_type: 'triggers', direction: 'downstream' },
  { id: 'DEP-14', source_work_item_id: 'WI-201', target_work_item_id: 'WI-203', dependency_type: 'blocks', direction: 'downstream' },
  { id: 'DEP-15', source_work_item_id: 'WI-204', target_work_item_id: 'WI-205', dependency_type: 'informs', direction: 'downstream' },
  { id: 'DEP-16', source_work_item_id: 'WI-203', target_work_item_id: 'WI-306', dependency_type: 'informs', direction: 'downstream' },
  { id: 'DEP-17', source_work_item_id: 'WI-202', target_work_item_id: 'WI-101', dependency_type: 'informs', direction: 'downstream' },

  // Core API v3 dependency graph
  { id: 'DEP-18', source_work_item_id: 'WI-301', target_work_item_id: 'WI-302', dependency_type: 'blocks', direction: 'downstream' },
  { id: 'DEP-19', source_work_item_id: 'WI-301', target_work_item_id: 'WI-102', dependency_type: 'triggers', direction: 'downstream' },
  { id: 'DEP-20', source_work_item_id: 'WI-302', target_work_item_id: 'WI-108', dependency_type: 'requires', direction: 'downstream' },
  { id: 'DEP-21', source_work_item_id: 'WI-302', target_work_item_id: 'WI-304', dependency_type: 'informs', direction: 'downstream' },

  // Feature Scope & Delivery dependencies
  { id: 'DEP-22', source_work_item_id: 'WI-303', target_work_item_id: 'WI-105', dependency_type: 'informs', direction: 'downstream' },
  { id: 'DEP-23', source_work_item_id: 'WI-303', target_work_item_id: 'WI-108', dependency_type: 'informs', direction: 'downstream' },
  { id: 'DEP-24', source_work_item_id: 'WI-303', target_work_item_id: 'WI-106', dependency_type: 'informs', direction: 'downstream' },
  { id: 'DEP-25', source_work_item_id: 'WI-305', target_work_item_id: 'WI-304', dependency_type: 'blocks', direction: 'downstream' },
  { id: 'DEP-26', source_work_item_id: 'WI-304', target_work_item_id: 'WI-107', dependency_type: 'requires', direction: 'downstream' },
  { id: 'DEP-27', source_work_item_id: 'WI-105', target_work_item_id: 'WI-104', dependency_type: 'blocks', direction: 'downstream' },
];

export const SEED_DECISIONS: SeedDecision[] = [
  {
    id: 'DEC-001',
    title: 'Product launch postponed by 14 days',
    description:
      'Platform v2.4 General Availability launch is rescheduled by +14 days to allow completion of SSO security penetration remediation and production failover verification before customer cutover.',
    confidential_notes:
      'CONFIDENTIAL EXECUTIVE CONTEXT: Postponement triggers a $185,000 Q4 ARR deferral across 3 enterprise contracts (Redwood Logistics, Beacon Health, First Harbor Bank) and requires board audit committee sign-off on the $42,000 paid-media rebooking credit negotiated with our media agency.',
    category: 'Launch & Release',
    department: 'Product',
    status: 'Approved',
    priority: 'Critical',
    effective_date: '2026-11-27',
    owner_id: 'EMP-001',
    confidentiality_level: 'Confidential',
    schedule_shift_days: 14,
    target_work_item_ids: ['WI-101', 'WI-103'],
    created_at: '2026-11-27T09:15:00.000Z',
  },
  {
    id: 'DEC-002',
    title: 'New payment gateway implementation (Adyen + Stripe dual-rail)',
    description:
      'Approve dual-rail payment gateway rollout introducing Adyen for EU/APAC settlement alongside Stripe for North America to improve authorization rates and reduce cross-border fees.',
    confidential_notes:
      'RESTRICTED FINANCIAL TERMS: Custom Adyen interchange-plus pricing of 0.48% saves an estimated $610,000 annually; contract includes a $1.2M minimum volume covenant for FY2027.',
    category: 'Payments & Billing',
    department: 'Finance',
    status: 'Approved',
    priority: 'High',
    effective_date: '2026-11-25',
    owner_id: 'EMP-010',
    confidentiality_level: 'Restricted',
    schedule_shift_days: 5,
    target_work_item_ids: ['WI-201'],
    created_at: '2026-11-25T14:30:00.000Z',
  },
  {
    id: 'DEC-003',
    title: 'Feature scope reduced for Q1 analytics module',
    description:
      'Defer custom SQL formula builder and scheduled PDF exports from the Q1 Cohort Analytics release to v2.1 so engineering can protect core stability and release readiness.',
    confidential_notes:
      'CONFIDENTIAL ROADMAP NOTE: Two mid-market prospects requested PDF exports during RFP scoring; Sales VP approved a 10% first-year discount authority if needed to hold deal closure.',
    category: 'Scope & Roadmap',
    department: 'Product',
    status: 'Draft',
    priority: 'High',
    effective_date: '2026-11-28',
    owner_id: 'EMP-001',
    confidentiality_level: 'Confidential',
    schedule_shift_days: 0,
    target_work_item_ids: ['WI-303'],
    created_at: '2026-11-27T11:20:00.000Z',
  },
  {
    id: 'DEC-004',
    title: 'Marketing campaign moved to align with partner summit',
    description:
      'Shift launch paid acquisition wave and co-marketing announcement by +7 days to coincide with the Global Cloud Partner Summit keynote.',
    confidential_notes:
      'INTERNAL BUDGET NOTE: Partner co-op fund covers $65,000 of event sponsorship if announcement runs within the keynote press window.',
    category: 'Marketing & GTM',
    department: 'Marketing',
    status: 'Approved',
    priority: 'Medium',
    effective_date: '2026-11-24',
    owner_id: 'EMP-006',
    confidentiality_level: 'Internal',
    schedule_shift_days: 7,
    target_work_item_ids: ['WI-105'],
    created_at: '2026-11-24T16:45:00.000Z',
  },
  {
    id: 'DEC-005',
    title: 'Core Public API v3 breaking schema change approved',
    description:
      'Enforce strict ISO-8601 UTC timestamps and cursor-based pagination across all v3 resource endpoints with a 90-day sunset header on v2.',
    confidential_notes:
      'INTERNAL ARCHITECTURE NOTE: Unifying pagination cuts p99 database read load by 38% and avoids a $90k/year read-replica cluster upgrade.',
    category: 'Architecture & API',
    department: 'Engineering',
    status: 'Approved',
    priority: 'Critical',
    effective_date: '2026-11-22',
    owner_id: 'EMP-011',
    confidentiality_level: 'Internal',
    schedule_shift_days: 3,
    target_work_item_ids: ['WI-301'],
    created_at: '2026-11-22T10:10:00.000Z',
  },
  {
    id: 'DEC-006',
    title: 'Enterprise delivery deadline accelerated by 7 days',
    description:
      'Pull forward Redwood Logistics & Beacon Health dedicated tenant provisioning and onboarding workshops by 7 days to close before customer fiscal year freeze.',
    confidential_notes:
      'CONFIDENTIAL DEAL TERMS: Early delivery unlocks $420,000 upfront multi-year prepayment and waives a $25,000 late-delivery SLA penalty clause.',
    category: 'Delivery & Operations',
    department: 'Sales',
    status: 'Draft',
    priority: 'High',
    effective_date: '2026-11-29',
    owner_id: 'EMP-012',
    confidentiality_level: 'Confidential',
    schedule_shift_days: -7,
    target_work_item_ids: ['WI-305', 'WI-304'],
    created_at: '2026-11-27T15:05:00.000Z',
  },
];
