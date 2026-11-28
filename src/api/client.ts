import type {
  ActionTrackingStats,
  AnalyticsPayload,
  AuthUser,
  DashboardPayload,
  Decision,
  Dependency,
  Employee,
  HistoryDecision,
  ImpactAnalysisPayload,
  InterpretedDecision,
  NotificationItem,
  RippleIntelligenceBrief,
  WorkItem,
} from '../types';

let activeViewerEmployeeId = 'EMP-001';
let activeAuthToken: string | null = null;

export function setApiViewerId(employeeId: string) {
  activeViewerEmployeeId = employeeId;
}

export function getApiViewerId(): string {
  return activeViewerEmployeeId;
}

export function setApiAuthToken(token: string | null) {
  activeAuthToken = token;
}

export function getApiAuthToken(): string | null {
  return activeAuthToken;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers ?? {});
  headers.set('x-viewer-employee-id', activeViewerEmployeeId);
  if (activeAuthToken) {
    headers.set('Authorization', `Bearer ${activeAuthToken}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) errMsg = data.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(errMsg);
  }

  return res.json() as Promise<T>;
}

export const api = {
  getBootstrap: () =>
    request<{
      viewer: Employee;
      employees: Employee[];
      workItems: WorkItem[];
      dependencies: Dependency[];
    }>('/bootstrap'),

  getDashboard: () => request<DashboardPayload>('/dashboard'),

  getDecisions: (params?: {
    search?: string;
    status?: string;
    category?: string;
    priority?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.status && params.status !== 'All') sp.set('status', params.status);
    if (params?.category && params.category !== 'All') sp.set('category', params.category);
    if (params?.priority && params.priority !== 'All') sp.set('priority', params.priority);
    const qs = sp.toString();
    return request<{ viewer: Employee; decisions: Decision[] }>(
      `/decisions${qs ? `?${qs}` : ''}`
    );
  },

  createDecision: (payload: {
    title: string;
    description: string;
    confidential_notes: string;
    category: string;
    department: string;
    status: 'Draft' | 'Approved';
    priority: 'Critical' | 'High' | 'Medium' | 'Low';
    effective_date: string;
    owner_id: string;
    confidentiality_level: 'Public' | 'Internal' | 'Confidential' | 'Restricted';
    schedule_shift_days: number;
    target_work_item_ids: string[];
  }) =>
    request<{ decision: Decision; traversal: unknown }>('/decisions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  approveDecision: (id: string) =>
    request<{ decision: Decision; traversal: unknown }>(`/decisions/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
    }),

  modifyDecision: (
    id: string,
    payload: {
      title?: string;
      description?: string;
      schedule_shift_days?: number;
      priority?: string;
      change_reason?: string;
    }
  ) =>
    request<{ decision: Decision; traversal: unknown }>(`/decisions/${encodeURIComponent(id)}/modify`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reverseDecision: (id: string, reason: string) =>
    request<{ decision: Decision; supersededCount: number; traversal: unknown }>(
      `/decisions/${encodeURIComponent(id)}/reverse`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }
    ),

  getImpactAnalysis: (decisionId: string) =>
    request<ImpactAnalysisPayload>(`/impacts/${encodeURIComponent(decisionId)}`),

  getNotifications: (params?: {
    decisionId?: string;
    team?: string;
    status?: string;
    includeSuperseded?: boolean;
    mineOnly?: boolean;
    search?: string;
  }) => {
    const sp = new URLSearchParams();
    if (params?.decisionId && params.decisionId !== 'All') sp.set('decisionId', params.decisionId);
    if (params?.team && params.team !== 'All') sp.set('team', params.team);
    if (params?.status && params.status !== 'All') sp.set('status', params.status);
    if (params?.includeSuperseded) sp.set('includeSuperseded', 'true');
    if (params?.mineOnly) sp.set('mineOnly', 'true');
    if (params?.search) sp.set('search', params.search);
    const qs = sp.toString();
    return request<{
      viewer: Employee;
      notifications: NotificationItem[];
      tracking: ActionTrackingStats;
    }>(`/notifications${qs ? `?${qs}` : ''}`);
  },

  updateNotification: (
    id: string,
    payload: {
      ack_status?: 'Unread' | 'Acknowledged';
      action_status?: 'Pending' | 'In Progress' | 'Completed' | 'Overdue';
    }
  ) =>
    request<{ notification: NotificationItem }>(`/notifications/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getHistory: () =>
    request<{ viewer: Employee; decisions: HistoryDecision[] }>('/history'),

  getAnalytics: () => request<AnalyticsPayload>('/analytics'),

  interpretDecision: (text: string) =>
    request<InterpretedDecision>('/ai/interpret-decision', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  explainImpact: (decisionId: string) =>
    request<RippleIntelligenceBrief>(`/ai/explain-impact/${encodeURIComponent(decisionId)}`, {
      method: 'POST',
    }),

  getHeroOverrides: () =>
    request<{ overrides: Record<string, string> }>('/hero-overrides'),

  saveHeroOverride: (key: string, value: string) =>
    request<{ overrides: Record<string, string> }>('/hero-overrides', {
      method: 'PUT',
      body: JSON.stringify({ key, value }),
    }),

  resetHeroOverrides: () =>
    request<{ ok: boolean; overrides: Record<string, string> }>('/hero-overrides', {
      method: 'DELETE',
    }),

  inlineUpdateDecision: (
    id: string,
    payload: {
      title?: string;
      department?: string;
      category?: string;
      description?: string;
      priority?: string;
      effective_date?: string;
      schedule_shift_days?: number;
    }
  ) =>
    request<{ decision: Decision }>(`/decisions/${encodeURIComponent(id)}/inline`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  resetDemo: () =>
    request<{ ok: boolean; message: string }>('/demo/reset', {
      method: 'POST',
    }),

  runLaunchDemo: () =>
    request<{ ok: boolean; decisionId: string }>('/demo/run-launch-scenario', {
      method: 'POST',
    }),

  register: (payload: {
    name: string;
    email: string;
    password: string;
    team: string;
    role: string;
  }) =>
    request<{ token: string; user: AuthUser }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginWithGoogle: (idToken: string) =>
    request<{ token: string; user: AuthUser }>('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    }),

  getCurrentUser: () => request<{ user: AuthUser }>('/auth/me'),

  logout: () =>
    request<{ ok: boolean }>('/auth/logout', {
      method: 'POST',
    }),
};
