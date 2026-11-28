import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import { getDb } from '../db.ts';
import {
  generateRippleBrief,
  interpretNaturalLanguageDecision,
} from '../services/aiService.ts';
import {
  redactDecisionForViewer,
  redactNotificationForViewer,
  runImpactAnalysis,
  seedDatabase,
} from '../services/impactEngine.ts';
import type {
  ActivityLogRow,
  ConfidentialityLevel,
  DecisionRow,
  DecisionStatus,
  DecisionVersionRow,
  DependencyRow,
  EmployeeRow,
  ImpactRecordRow,
  NotificationRow,
  PriorityLevel,
  WorkItemRow,
} from '../types.ts';

const ALLOWED_STATUS = new Set<DecisionStatus>(['Draft', 'Approved', 'Reversed']);
const ALLOWED_PRIORITY = new Set<PriorityLevel>(['Critical', 'High', 'Medium', 'Low']);
const ALLOWED_CONFIDENTIALITY = new Set<ConfidentialityLevel>([
  'Public',
  'Internal',
  'Confidential',
  'Restricted',
]);
const ALLOWED_ACK = new Set(['Unread', 'Acknowledged']);
const ALLOWED_ACTION_STATUS = new Set(['Pending', 'In Progress', 'Completed', 'Overdue']);

const ALLOWED_TEAMS = new Set([
  'Product',
  'Engineering',
  'Marketing',
  'Sales',
  'Support',
  'QA',
  'Finance',
  'Operations',
  'Security',
  'Legal',
]);

interface UserAccountRow {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  team: string;
  role: string;
  access_level: 'admin' | 'manager' | 'member';
  password_hash: string;
  password_salt: string;
  created_at: string;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const AUTH_RATE_WINDOW_MS = 15 * 60 * 1000;
const AUTH_RATE_MAX = 20;
const authAttemptsByIp = new Map<string, number[]>();

function isAuthRateLimited(req: Request): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const prev = (authAttemptsByIp.get(ip) ?? []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
  if (prev.length >= AUTH_RATE_MAX) {
    authAttemptsByIp.set(ip, prev);
    return true;
  }
  prev.push(now);
  authAttemptsByIp.set(ip, prev);
  return false;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

let cachedFirebaseProjectId: string | null | undefined;

function getFirebaseProjectId(): string | null {
  if (cachedFirebaseProjectId !== undefined) return cachedFirebaseProjectId;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) {
      cachedFirebaseProjectId = null;
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: string };
    const pid = typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
    if (!pid || pid === 'remixed-project-id') {
      cachedFirebaseProjectId = null;
      return null;
    }
    cachedFirebaseProjectId = pid;
    return pid;
  } catch {
    cachedFirebaseProjectId = null;
    return null;
  }
}

function getFirebaseVerifier() {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  const app = getApps().length ? getApp() : initializeApp({ projectId });
  return getFirebaseAdminAuth(app);
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.match(/^Bearer\s+([A-Fa-f0-9]{32,128})$/);
  return match ? match[1] : null;
}

function toPublicUser(account: UserAccountRow) {
  return {
    id: account.id,
    employee_id: account.employee_id,
    name: account.name,
    email: account.email,
    team: account.team,
    role: account.role,
    access_level: account.access_level,
  };
}

function ensureEmployeeForAccount(
  db: ReturnType<typeof getDb>,
  account: UserAccountRow
): EmployeeRow {
  const existing = db
    .prepare('SELECT * FROM employees WHERE id = ?')
    .get(account.employee_id) as EmployeeRow | undefined;
  if (existing) return existing;

  const byEmail = db
    .prepare('SELECT * FROM employees WHERE lower(email) = lower(?)')
    .get(account.email) as EmployeeRow | undefined;
  if (byEmail) return byEmail;

  db.prepare(
    `INSERT OR IGNORE INTO employees (id, name, team, role, email, access_level)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    account.employee_id,
    account.name,
    account.team,
    account.role,
    account.email,
    account.access_level
  );

  return db
    .prepare('SELECT * FROM employees WHERE id = ?')
    .get(account.employee_id) as EmployeeRow;
}

function getAuthenticatedAccount(req: Request): UserAccountRow | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const db = getDb();
  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `SELECT u.*, s.expires_at AS session_expires_at
       FROM user_sessions s
       JOIN user_accounts u ON u.id = s.account_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as (UserAccountRow & { session_expires_at: string }) | undefined;

  if (!row) return null;
  if (Date.parse(row.session_expires_at) <= Date.now()) {
    db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return row;
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function getViewer(req: Request): EmployeeRow {
  const db = getDb();
  const authAccount = getAuthenticatedAccount(req);

  const headerId =
    (typeof req.headers['x-viewer-employee-id'] === 'string'
      ? req.headers['x-viewer-employee-id']
      : null) ??
    (typeof req.query.viewerId === 'string' ? req.query.viewerId : null);

  if (authAccount) {
    const authEmployee = ensureEmployeeForAccount(db, authAccount);
    // Admins may preview other role perspectives; non-admins are strictly bound to their own account
    if (authAccount.access_level === 'admin' && headerId) {
      const requested = db
        .prepare('SELECT * FROM employees WHERE id = ?')
        .get(headerId) as EmployeeRow | undefined;
      if (requested) return requested;
    }
    return authEmployee;
  }

  const effectiveId = headerId ?? 'EMP-001';
  const found = db
    .prepare('SELECT * FROM employees WHERE id = ?')
    .get(effectiveId) as EmployeeRow | undefined;

  if (found) return found;
  return db.prepare('SELECT * FROM employees LIMIT 1').get() as EmployeeRow;
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // Authentication: Register new account (scrypt hashed password + opaque Bearer session)
  router.post('/auth/register', (req: Request, res: Response) => {
    if (isAuthRateLimited(req)) {
      res.status(429).json({ error: 'Too many authentication attempts. Please wait a few minutes.' });
      return;
    }

    const db = getDb();
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawTeam = typeof req.body?.team === 'string' ? req.body.team.trim() : 'Product';
    const rawRole = typeof req.body?.role === 'string' ? req.body.role.trim() : 'Product Manager';

    if (rawName.length < 2 || rawName.length > 80) {
      res.status(400).json({ error: 'Please enter your full name (2–80 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) || rawEmail.length > 160) {
      res.status(400).json({ error: 'Please enter a valid work email address.' });
      return;
    }
    if (rawPassword.length < 8 || rawPassword.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const team = ALLOWED_TEAMS.has(rawTeam) ? rawTeam : 'Product';
    const role = rawRole.length >= 2 && rawRole.length <= 60 ? rawRole : 'Product Manager';

    const existing = db
      .prepare('SELECT id FROM user_accounts WHERE lower(email) = lower(?)')
      .get(rawEmail) as { id: string } | undefined;
    if (existing) {
      res.status(409).json({ error: 'An account with that email already exists. Try signing in.' });
      return;
    }

    const accountCount = (
      db.prepare('SELECT COUNT(*) AS count FROM user_accounts').get() as { count: number }
    ).count;
    const configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const accessLevel: 'admin' | 'manager' | 'member' =
      accountCount === 0 || (configuredAdminEmail && rawEmail === configuredAdminEmail)
        ? 'admin'
        : 'member';

    const matchedEmp = db
      .prepare('SELECT id FROM employees WHERE lower(email) = lower(?)')
      .get(rawEmail) as { id: string } | undefined;
    const employeeId = matchedEmp?.id ?? uid('EMP');

    const accountId = uid('USR');
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(rawPassword, salt);
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO user_accounts (
        id, employee_id, name, email, team, role, access_level, password_hash, password_salt, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(accountId, employeeId, rawName, rawEmail, team, role, accessLevel, passwordHash, salt, nowIso);

    const createdAccount = db
      .prepare('SELECT * FROM user_accounts WHERE id = ?')
      .get(accountId) as UserAccountRow;
    ensureEmployeeForAccount(db, createdAccount);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const expiresIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    db.prepare(
      `INSERT INTO user_sessions (token_hash, account_id, created_at, expires_at)
       VALUES (?, ?, ?, ?)`
    ).run(tokenHash, accountId, nowIso, expiresIso);

    res.status(201).json({
      token: rawToken,
      user: toPublicUser(createdAccount),
    });
  });

  // Authentication: Sign In with email & password
  router.post('/auth/login', (req: Request, res: Response) => {
    if (isAuthRateLimited(req)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
      return;
    }

    const db = getDb();
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawEmail || !rawPassword) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const account = db
      .prepare('SELECT * FROM user_accounts WHERE lower(email) = lower(?)')
      .get(rawEmail) as UserAccountRow | undefined;

    if (!account || !verifyPassword(rawPassword, account.password_salt, account.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    ensureEmployeeForAccount(db, account);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(rawToken);
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    db.prepare('DELETE FROM user_sessions WHERE expires_at <= ?').run(nowIso);
    db.prepare(
      `INSERT INTO user_sessions (token_hash, account_id, created_at, expires_at)
       VALUES (?, ?, ?, ?)`
    ).run(tokenHash, account.id, nowIso, expiresIso);

    res.json({
      token: rawToken,
      user: toPublicUser(account),
    });
  });

  // Authentication: Direct Google Sign-In via verified Firebase ID token
  router.post('/auth/google', async (req: Request, res: Response) => {
    if (isAuthRateLimited(req)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length > 8192) {
      res.status(400).json({ error: 'Valid Google sign-in token is required.' });
      return;
    }

    const verifier = getFirebaseVerifier();
    if (!verifier) {
      res.status(503).json({ error: 'Google Sign-In is not configured on this server yet.' });
      return;
    }

    try {
      const decoded = await verifier.verifyIdToken(idToken);
      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      if (!email || !decoded.email_verified) {
        res.status(401).json({ error: 'Google account email must be verified to sign in.' });
        return;
      }

      const displayName =
        (typeof decoded.name === 'string' && decoded.name.trim().slice(0, 80)) ||
        email.split('@')[0] ||
        'RippleAI User';
      const photoURL =
        typeof decoded.picture === 'string' && /^https:\/\//i.test(decoded.picture)
          ? decoded.picture.slice(0, 512)
          : undefined;

      const db = getDb();
      let account = db
        .prepare('SELECT * FROM user_accounts WHERE lower(email) = lower(?)')
        .get(email) as UserAccountRow | undefined;

      const nowIso = new Date().toISOString();

      if (!account) {
        const accountCount = (
          db.prepare('SELECT COUNT(*) AS count FROM user_accounts').get() as { count: number }
        ).count;
        const configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
        const isBootstrappedAdmin =
          accountCount === 0 ||
          email === 'vaasuagarwal01@gmail.com' ||
          (Boolean(configuredAdminEmail) && email === configuredAdminEmail);

        const matchedEmp = db
          .prepare('SELECT * FROM employees WHERE lower(email) = lower(?)')
          .get(email) as EmployeeRow | undefined;

        const employeeId = matchedEmp?.id ?? uid('EMP');
        const team = matchedEmp?.team ?? 'Product';
        const role = matchedEmp?.role ?? (isBootstrappedAdmin ? 'Workspace Admin' : 'Team Member');
        const accessLevel: 'admin' | 'manager' | 'member' =
          matchedEmp?.access_level ?? (isBootstrappedAdmin ? 'admin' : 'member');

        const accountId = uid('USR');
        const salt = crypto.randomBytes(16).toString('hex');
        // Unusable random password hash for OAuth-provisioned accounts
        const randomHash = hashPassword(crypto.randomBytes(32).toString('hex'), salt);

        db.prepare(
          `INSERT INTO user_accounts (
            id, employee_id, name, email, team, role, access_level, password_hash, password_salt, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          accountId,
          employeeId,
          displayName,
          email,
          team,
          role,
          accessLevel,
          randomHash,
          salt,
          nowIso
        );

        account = db
          .prepare('SELECT * FROM user_accounts WHERE id = ?')
          .get(accountId) as UserAccountRow;
      }

      ensureEmployeeForAccount(db, account);

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashSessionToken(rawToken);
      const expiresIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();

      db.prepare('DELETE FROM user_sessions WHERE expires_at <= ?').run(nowIso);
      db.prepare(
        `INSERT INTO user_sessions (token_hash, account_id, created_at, expires_at)
         VALUES (?, ?, ?, ?)`
      ).run(tokenHash, account.id, nowIso, expiresIso);

      res.json({
        token: rawToken,
        user: {
          ...toPublicUser(account),
          photoURL,
          authProvider: 'google' as const,
        },
      });
    } catch {
      res.status(401).json({ error: 'Google sign-in verification failed. Please try again.' });
    }
  });

  // Authentication: Verify current Bearer session
  router.get('/auth/me', (req: Request, res: Response) => {
    const account = getAuthenticatedAccount(req);
    if (!account) {
      res.status(401).json({ error: 'Not signed in.' });
      return;
    }
    ensureEmployeeForAccount(getDb(), account);
    res.json({ user: toPublicUser(account) });
  });

  // Authentication: Sign Out (revokes active Bearer token)
  router.post('/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      const db = getDb();
      db.prepare('DELETE FROM user_sessions WHERE token_hash = ?').run(hashSessionToken(token));
    }
    res.json({ ok: true });
  });

  // Bootstrap reference data (employees, work items, dependencies, viewer)
  router.get('/bootstrap', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const employees = db.prepare('SELECT * FROM employees ORDER BY id ASC').all() as EmployeeRow[];
    const workItems = (db.prepare('SELECT * FROM work_items ORDER BY id ASC').all() as WorkItemRow[]).map(
      (w) => ({
        ...w,
        tags: JSON.parse(w.tags || '[]') as string[],
      })
    );
    const dependencies = db.prepare('SELECT * FROM dependencies ORDER BY id ASC').all() as DependencyRow[];
    res.json({ viewer, employees, workItems, dependencies });
  });

  // Dashboard aggregated metrics (100% computed from actual DB rows)
  router.get('/dashboard', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);

    const decisions = db
      .prepare('SELECT * FROM decisions ORDER BY updated_at DESC')
      .all() as DecisionRow[];
    const employees = db.prepare('SELECT * FROM employees').all() as EmployeeRow[];
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const decMap = new Map(decisions.map((d) => [d.id, d]));

    const activeImpacts = db
      .prepare(`SELECT * FROM impact_records WHERE status = 'Active'`)
      .all() as ImpactRecordRow[];

    const activeNotifications = db
      .prepare(`SELECT * FROM notifications WHERE is_superseded = 0 ORDER BY created_at DESC`)
      .all() as NotificationRow[];

    const recentActivity = db
      .prepare(`SELECT * FROM activity_log ORDER BY created_at DESC LIMIT 12`)
      .all() as ActivityLogRow[];

    const impactedStakeholderSet = new Set(activeImpacts.map((i) => i.employee_id));
    const directImpacts = activeImpacts.filter((i) => i.impact_type === 'Direct').length;
    const indirectImpacts = activeImpacts.filter((i) => i.impact_type === 'Indirect').length;
    const highPriorityImpacts = activeImpacts.filter(
      (i) => i.risk_level === 'Critical' || i.risk_level === 'High'
    ).length;

    const pendingActions = activeNotifications.filter(
      (n) => n.action_status === 'Pending' || n.action_status === 'In Progress'
    ).length;
    const completedActions = activeNotifications.filter(
      (n) => n.action_status === 'Completed'
    ).length;
    const overdueActions = activeNotifications.filter(
      (n) => n.action_status === 'Overdue'
    ).length;
    const acknowledgedNotifications = activeNotifications.filter(
      (n) => n.ack_status === 'Acknowledged'
    ).length;

    // Team impact distribution
    const teamMap = new Map<string, { team: string; direct: number; indirect: number; total: number }>();
    for (const imp of activeImpacts) {
      const entry = teamMap.get(imp.team) ?? { team: imp.team, direct: 0, indirect: 0, total: 0 };
      if (imp.impact_type === 'Direct') entry.direct++;
      else entry.indirect++;
      entry.total++;
      teamMap.set(imp.team, entry);
    }
    const teamDistribution = Array.from(teamMap.values()).sort((a, b) => b.total - a.total);

    // Notification status breakdown
    const notificationStatus = [
      { status: 'Completed', count: completedActions },
      {
        status: 'In Progress',
        count: activeNotifications.filter((n) => n.action_status === 'In Progress').length,
      },
      {
        status: 'Pending',
        count: activeNotifications.filter((n) => n.action_status === 'Pending').length,
      },
      { status: 'Overdue', count: overdueActions },
    ];

    // Impact counts per decision
    const impactsByDecision = new Map<string, { total: number; direct: number; indirect: number }>();
    for (const imp of activeImpacts) {
      const curr = impactsByDecision.get(imp.decision_id) ?? { total: 0, direct: 0, indirect: 0 };
      curr.total++;
      if (imp.impact_type === 'Direct') curr.direct++;
      else curr.indirect++;
      impactsByDecision.set(imp.decision_id, curr);
    }

    const recentDecisions = decisions.slice(0, 6).map((d) => {
      const counts = impactsByDecision.get(d.id) ?? { total: 0, direct: 0, indirect: 0 };
      return {
        ...redactDecisionForViewer(d, viewer),
        owner_name: empMap.get(d.owner_id)?.name ?? 'Unknown',
        owner_role: empMap.get(d.owner_id)?.role ?? '',
        impact_counts: counts,
      };
    });

    const pendingActionItems = activeNotifications
      .filter((n) => n.action_status !== 'Completed')
      .slice(0, 8)
      .map((n) => {
        const dec = decMap.get(n.decision_id);
        const redacted = dec
          ? redactNotificationForViewer(n, dec, viewer)
          : { ...n, visible_context: n.redacted_context, is_redacted: false };
        return {
          ...redacted,
          employee_name: empMap.get(n.employee_id)?.name ?? 'Unknown',
          employee_role: empMap.get(n.employee_id)?.role ?? '',
          decision_title: dec?.title ?? n.decision_id,
        };
      });

    res.json({
      viewer,
      kpis: {
        totalDecisions: decisions.length,
        activeDecisions: decisions.filter((d) => d.status === 'Approved').length,
        draftDecisions: decisions.filter((d) => d.status === 'Draft').length,
        reversedDecisions: decisions.filter((d) => d.status === 'Reversed').length,
        totalImpactedStakeholders: impactedStakeholderSet.size,
        totalActiveImpacts: activeImpacts.length,
        directImpacts,
        indirectImpacts,
        highPriorityImpacts,
        notificationsSent: activeNotifications.length,
        acknowledgedNotifications,
        pendingAcknowledgements: activeNotifications.length - acknowledgedNotifications,
        pendingActions,
        completedActions,
        overdueActions,
      },
      teamDistribution,
      directVsIndirect: [
        { name: 'Direct Impact', value: directImpacts },
        { name: 'Indirect Impact', value: indirectImpacts },
      ],
      notificationStatus,
      recentDecisions,
      pendingActionItems,
      recentActivity,
    });
  });

  // List decisions with search & filters
  router.get('/decisions', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const priority = typeof req.query.priority === 'string' ? req.query.priority : '';

    const decisions = db
      .prepare('SELECT * FROM decisions ORDER BY updated_at DESC')
      .all() as DecisionRow[];
    const employees = db.prepare('SELECT * FROM employees').all() as EmployeeRow[];
    const empMap = new Map(employees.map((e) => [e.id, e]));

    const impacts = db
      .prepare(`SELECT decision_id, impact_type, team, employee_id, status FROM impact_records WHERE status = 'Active'`)
      .all() as Array<{
      decision_id: string;
      impact_type: string;
      team: string;
      employee_id: string;
      status: string;
    }>;

    const notifStats = db
      .prepare(`SELECT decision_id, ack_status, action_status FROM notifications WHERE is_superseded = 0`)
      .all() as Array<{ decision_id: string; ack_status: string; action_status: string }>;

    const filtered = decisions
      .filter((d) => {
        if (status && status !== 'All' && d.status !== status) return false;
        if (category && category !== 'All' && d.category !== category) return false;
        if (priority && priority !== 'All' && d.priority !== priority) return false;
        if (search) {
          const hay = `${d.id} ${d.title} ${d.description} ${d.department} ${d.category}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((d) => {
        const dImpacts = impacts.filter((i) => i.decision_id === d.id);
        const dNotifs = notifStats.filter((n) => n.decision_id === d.id);
        return {
          ...redactDecisionForViewer(d, viewer),
          owner_name: empMap.get(d.owner_id)?.name ?? 'Unknown',
          owner_role: empMap.get(d.owner_id)?.role ?? '',
          impact_summary: {
            total: dImpacts.length,
            direct: dImpacts.filter((i) => i.impact_type === 'Direct').length,
            indirect: dImpacts.filter((i) => i.impact_type === 'Indirect').length,
            teams: Array.from(new Set(dImpacts.map((i) => i.team))),
            stakeholders: new Set(dImpacts.map((i) => i.employee_id)).size,
            notificationsTotal: dNotifs.length,
            notificationsAcked: dNotifs.filter((n) => n.ack_status === 'Acknowledged').length,
            actionsCompleted: dNotifs.filter((n) => n.action_status === 'Completed').length,
          },
        };
      });

    res.json({ viewer, decisions: filtered });
  });

  // Create a new decision
  router.post('/decisions', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const body = req.body ?? {};

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const confidentialNotes =
      typeof body.confidential_notes === 'string' ? body.confidential_notes.trim() : '';
    const category =
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim()
        : 'Launch & Release';
    const department =
      typeof body.department === 'string' && body.department.trim()
        ? body.department.trim()
        : 'Product';
    const status: DecisionStatus = ALLOWED_STATUS.has(body.status) ? body.status : 'Draft';
    const priority: PriorityLevel = ALLOWED_PRIORITY.has(body.priority) ? body.priority : 'High';
    const confidentiality: ConfidentialityLevel = ALLOWED_CONFIDENTIALITY.has(
      body.confidentiality_level
    )
      ? body.confidentiality_level
      : 'Internal';
    const effectiveDate =
      typeof body.effective_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.effective_date)
        ? body.effective_date
        : new Date().toISOString().slice(0, 10);
    const ownerId =
      typeof body.owner_id === 'string' && body.owner_id.trim() ? body.owner_id.trim() : viewer.id;

    const shiftRaw = Number(body.schedule_shift_days ?? 0);
    const scheduleShiftDays = Number.isFinite(shiftRaw)
      ? Math.max(-90, Math.min(180, Math.round(shiftRaw)))
      : 0;

    const targetWorkItemIds = Array.isArray(body.target_work_item_ids)
      ? body.target_work_item_ids.filter((id: unknown): id is string => typeof id === 'string')
      : [];

    if (title.length < 3) {
      res.status(400).json({ error: 'Decision title must be at least 3 characters long.' });
      return;
    }
    if (description.length < 5) {
      res.status(400).json({ error: 'Decision description must be at least 5 characters long.' });
      return;
    }

    const ownerExists = db.prepare('SELECT id, name FROM employees WHERE id = ?').get(ownerId) as
      | { id: string; name: string }
      | undefined;
    if (!ownerExists) {
      res.status(400).json({ error: 'Invalid decision owner selected.' });
      return;
    }

    const existingCount = (db.prepare('SELECT COUNT(*) as c FROM decisions').get() as { c: number }).c;
    const decId = `DEC-${String(existingCount + 1).padStart(3, '0')}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO decisions (
        id, title, description, confidential_notes, category, department,
        status, priority, effective_date, owner_id, confidentiality_level,
        version, schedule_shift_days, target_work_item_ids, ai_summary, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL, ?, ?)`
    ).run(
      decId,
      title,
      description,
      confidentialNotes,
      category,
      department,
      status,
      priority,
      effectiveDate,
      ownerId,
      confidentiality,
      scheduleShiftDays,
      JSON.stringify(targetWorkItemIds),
      nowIso,
      nowIso
    );

    const verId = uid('VER');
    db.prepare(
      `INSERT INTO decision_versions (
        id, decision_id, version, change_type, title, description,
        schedule_shift_days, status, change_summary, changed_by, impact_count, created_at
      ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(
      verId,
      decId,
      status === 'Approved' ? 'Approved' : 'Created',
      title,
      description,
      scheduleShiftDays,
      status,
      status === 'Approved'
        ? 'Decision created and immediately approved for ripple impact propagation.'
        : 'Decision logged as Draft awaiting approval.',
      ownerExists.name,
      nowIso
    );

    db.prepare(
      `INSERT INTO activity_log (id, event_type, decision_id, actor_name, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      uid('ACT'),
      'decision_created',
      decId,
      ownerExists.name,
      `Created decision "${title}" (${status}, ${priority} priority).`,
      nowIso
    );

    let traversal = null;
    if (status === 'Approved') {
      traversal = runImpactAnalysis(db, decId, { actorName: ownerExists.name });
      db.prepare(`UPDATE decision_versions SET impact_count = ? WHERE id = ?`).run(
        traversal.impactsCreated,
        verId
      );
    }

    const created = db.prepare('SELECT * FROM decisions WHERE id = ?').get(decId) as DecisionRow;
    res.status(201).json({
      decision: redactDecisionForViewer(created, viewer),
      traversal,
    });
  });

  // Approve a Draft decision (or re-run analysis)
  router.post('/decisions/:id/approve', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const dec = db
      .prepare('SELECT * FROM decisions WHERE id = ?')
      .get(req.params.id) as DecisionRow | undefined;

    if (!dec) {
      res.status(404).json({ error: 'Decision not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const nextVersion = dec.status === 'Draft' ? dec.version + 1 : dec.version;

    db.prepare(
      `UPDATE decisions SET status = 'Approved', version = ?, updated_at = ? WHERE id = ?`
    ).run(nextVersion, nowIso, dec.id);

    const traversal = runImpactAnalysis(db, dec.id, {
      actorName: viewer.name,
      supersededReason: `Updated upon approval at v${nextVersion}`,
    });

    if (dec.status !== 'Approved') {
      db.prepare(
        `INSERT INTO decision_versions (
          id, decision_id, version, change_type, title, description,
          schedule_shift_days, status, change_summary, changed_by, impact_count, created_at
        ) VALUES (?, ?, ?, 'Approved', ?, ?, ?, 'Approved', ?, ?, ?, ?)`
      ).run(
        uid('VER'),
        dec.id,
        nextVersion,
        dec.title,
        dec.description,
        dec.schedule_shift_days,
        `Approved decision and propagated ${traversal.directCount} direct & ${traversal.indirectCount} indirect impacts across ${traversal.affectedTeams.length} teams.`,
        viewer.name,
        traversal.impactsCreated,
        nowIso
      );
    }

    const updated = db.prepare('SELECT * FROM decisions WHERE id = ?').get(dec.id) as DecisionRow;
    res.json({
      decision: redactDecisionForViewer(updated, viewer),
      traversal,
    });
  });

  // Modify an existing decision (triggers new version, supersedes outdated actions, generates fresh notifications)
  router.patch('/decisions/:id/modify', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const dec = db
      .prepare('SELECT * FROM decisions WHERE id = ?')
      .get(req.params.id) as DecisionRow | undefined;

    if (!dec) {
      res.status(404).json({ error: 'Decision not found.' });
      return;
    }

    const body = req.body ?? {};
    const title =
      typeof body.title === 'string' && body.title.trim().length >= 3
        ? body.title.trim()
        : dec.title;
    const description =
      typeof body.description === 'string' && body.description.trim().length >= 5
        ? body.description.trim()
        : dec.description;
    const shiftRaw =
      body.schedule_shift_days !== undefined
        ? Number(body.schedule_shift_days)
        : dec.schedule_shift_days;
    const scheduleShiftDays = Number.isFinite(shiftRaw)
      ? Math.max(-90, Math.min(180, Math.round(shiftRaw)))
      : dec.schedule_shift_days;
    const priority: PriorityLevel = ALLOWED_PRIORITY.has(body.priority)
      ? body.priority
      : dec.priority;
    const changeReason =
      typeof body.change_reason === 'string' && body.change_reason.trim()
        ? body.change_reason.trim()
        : `Schedule shift updated from ${dec.schedule_shift_days}d to ${scheduleShiftDays}d.`;

    const nextVersion = dec.version + 1;
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE decisions
       SET title = ?, description = ?, schedule_shift_days = ?, priority = ?, status = 'Approved', version = ?, ai_summary = NULL, updated_at = ?
       WHERE id = ?`
    ).run(title, description, scheduleShiftDays, priority, nextVersion, nowIso, dec.id);

    const traversal = runImpactAnalysis(db, dec.id, {
      actorName: viewer.name,
      supersededReason: `Superseded by Decision v${nextVersion} modification: ${changeReason}`,
    });

    db.prepare(
      `INSERT INTO decision_versions (
        id, decision_id, version, change_type, title, description,
        schedule_shift_days, status, change_summary, changed_by, impact_count, created_at
      ) VALUES (?, ?, ?, 'Modified', ?, ?, ?, 'Approved', ?, ?, ?, ?)`
    ).run(
      uid('VER'),
      dec.id,
      nextVersion,
      title,
      description,
      scheduleShiftDays,
      `${changeReason} Superseded prior version notifications and issued ${traversal.notificationsCreated} updated actions.`,
      viewer.name,
      traversal.impactsCreated,
      nowIso
    );

    const updated = db.prepare('SELECT * FROM decisions WHERE id = ?').get(dec.id) as DecisionRow;
    res.json({
      decision: redactDecisionForViewer(updated, viewer),
      traversal,
    });
  });

  // Reverse a decision: detects outdated actions, marks old notifications superseded, generates corrective actions
  router.post('/decisions/:id/reverse', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const dec = db
      .prepare('SELECT * FROM decisions WHERE id = ?')
      .get(req.params.id) as DecisionRow | undefined;

    if (!dec) {
      res.status(404).json({ error: 'Decision not found.' });
      return;
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Decision reversed; returning impacted work items to original baseline dates.';

    const supersededCountBefore = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM notifications WHERE decision_id = ? AND is_superseded = 0`
        )
        .get(dec.id) as { c: number }
    ).c;

    const nextVersion = dec.version + 1;
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE decisions
       SET status = 'Reversed', schedule_shift_days = 0, version = ?, ai_summary = NULL, updated_at = ?
       WHERE id = ?`
    ).run(nextVersion, nowIso, dec.id);

    const traversal = runImpactAnalysis(db, dec.id, {
      actorName: viewer.name,
      isReversal: true,
      supersededReason: `Reversed at v${nextVersion}: ${reason}`,
    });

    db.prepare(
      `INSERT INTO decision_versions (
        id, decision_id, version, change_type, title, description,
        schedule_shift_days, status, change_summary, changed_by, impact_count, created_at
      ) VALUES (?, ?, ?, 'Reversed', ?, ?, 0, 'Reversed', ?, ?, ?, ?)`
    ).run(
      uid('VER'),
      dec.id,
      nextVersion,
      dec.title,
      dec.description,
      `REVERSAL: ${reason} Marked ${supersededCountBefore} prior notifications as superseded and issued ${traversal.notificationsCreated} corrective actions.`,
      viewer.name,
      traversal.impactsCreated,
      nowIso
    );

    const updated = db.prepare('SELECT * FROM decisions WHERE id = ?').get(dec.id) as DecisionRow;
    res.json({
      decision: redactDecisionForViewer(updated, viewer),
      supersededCount: supersededCountBefore,
      traversal,
    });
  });

  // Detailed Impact Analysis & Interactive Ripple Graph payload for a decision
  router.get('/impacts/:decisionId', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const dec = db
      .prepare('SELECT * FROM decisions WHERE id = ?')
      .get(req.params.decisionId) as DecisionRow | undefined;

    if (!dec) {
      res.status(404).json({ error: 'Decision not found.' });
      return;
    }

    const employees = db.prepare('SELECT * FROM employees').all() as EmployeeRow[];
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const workItems = db.prepare('SELECT * FROM work_items').all() as WorkItemRow[];
    const wiMap = new Map(workItems.map((w) => [w.id, w]));
    const allDeps = db.prepare('SELECT * FROM dependencies').all() as DependencyRow[];

    const rawImpacts = db
      .prepare(
        `SELECT * FROM impact_records
         WHERE decision_id = ? AND decision_version = ?
         ORDER BY hop_distance ASC, impact_type ASC, work_item_id ASC`
      )
      .all(dec.id, dec.version) as ImpactRecordRow[];

    const impacts = rawImpacts.map((imp) => {
      const wi = wiMap.get(imp.work_item_id);
      const emp = empMap.get(imp.employee_id);
      return {
        ...imp,
        impact_path: JSON.parse(imp.impact_path || '[]') as string[],
        dependency_chain_labels: JSON.parse(imp.dependency_chain_labels || '[]') as string[],
        work_item_title: wi?.title ?? imp.work_item_id,
        work_item_program: wi?.program ?? '',
        work_item_status: wi?.status ?? '',
        employee_name: emp?.name ?? imp.employee_id,
        employee_role: emp?.role ?? '',
        employee_email: emp?.email ?? '',
      };
    });

    const impactedWiIds = new Set(impacts.map((i) => i.work_item_id));
    const impactByWi = new Map(impacts.map((i) => [i.work_item_id, i]));

    // Build dependency edges strictly among impacted nodes and detect cycle back-edges
    const graphEdges: Array<{
      id: string;
      source: string;
      target: string;
      dependencyType: string;
      direction: string;
      isCycleBackEdge: boolean;
    }> = [];

    // Direct edges from central decision node -> hop 1 direct work items
    for (const imp of impacts.filter((i) => i.impact_type === 'Direct')) {
      graphEdges.push({
        id: `EDGE-DEC-${imp.work_item_id}`,
        source: dec.id,
        target: imp.work_item_id,
        dependencyType: 'directly impacts',
        direction: 'downstream',
        isCycleBackEdge: false,
      });
    }

    const seenPair = new Set<string>();
    for (const dep of allDeps) {
      if (impactedWiIds.has(dep.source_work_item_id) && impactedWiIds.has(dep.target_work_item_id)) {
        const srcImp = impactByWi.get(dep.source_work_item_id)!;
        const tgtImp = impactByWi.get(dep.target_work_item_id)!;
        const isCycleBackEdge = tgtImp.hop_distance <= srcImp.hop_distance && srcImp.impact_path.includes(dep.target_work_item_id);
        const key = `${dep.source_work_item_id}->${dep.target_work_item_id}`;
        if (!seenPair.has(key)) {
          seenPair.add(key);
          graphEdges.push({
            id: dep.id,
            source: dep.source_work_item_id,
            target: dep.target_work_item_id,
            dependencyType: dep.dependency_type,
            direction: dep.direction,
            isCycleBackEdge,
          });
        }
      }
    }

    const notifications = (
      db
        .prepare(
          `SELECT * FROM notifications WHERE decision_id = ? AND decision_version = ? ORDER BY is_corrective DESC, priority ASC`
        )
        .all(dec.id, dec.version) as NotificationRow[]
    ).map((n) => ({
      ...redactNotificationForViewer(n, dec, viewer),
      employee_name: empMap.get(n.employee_id)?.name ?? n.employee_id,
      employee_role: empMap.get(n.employee_id)?.role ?? '',
      work_item_title: wiMap.get(n.work_item_id)?.title ?? n.work_item_id,
    }));

    // Summarize affected departments & employees
    const directTeams = Array.from(
      new Set(impacts.filter((i) => i.impact_type === 'Direct').map((i) => i.team))
    );
    const indirectTeams = Array.from(
      new Set(
        impacts
          .filter((i) => i.impact_type === 'Indirect' && !directTeams.includes(i.team))
          .map((i) => i.team)
      )
    );

    const affectedEmployees = Array.from(new Set(impacts.map((i) => i.employee_id))).map((empId) => {
      const emp = empMap.get(empId)!;
      const empImpacts = impacts.filter((i) => i.employee_id === empId);
      return {
        ...emp,
        impactCount: empImpacts.length,
        highestImpactType: empImpacts.some((i) => i.impact_type === 'Direct')
          ? 'Direct'
          : 'Indirect',
        workItems: empImpacts.map((i) => ({ id: i.work_item_id, title: i.work_item_title })),
      };
    });

    const versions = db
      .prepare(`SELECT * FROM decision_versions WHERE decision_id = ? ORDER BY version DESC`)
      .all(dec.id) as DecisionVersionRow[];

    res.json({
      viewer,
      decision: {
        ...redactDecisionForViewer(dec, viewer),
        owner_name: empMap.get(dec.owner_id)?.name ?? 'Unknown',
        owner_role: empMap.get(dec.owner_id)?.role ?? '',
      },
      summary: {
        totalImpacts: impacts.length,
        directCount: impacts.filter((i) => i.impact_type === 'Direct').length,
        indirectCount: impacts.filter((i) => i.impact_type === 'Indirect').length,
        directTeams,
        indirectTeams,
        affectedEmployeeCount: affectedEmployees.length,
        cyclesHandled: graphEdges.filter((e) => e.isCycleBackEdge).length,
        maxHopDepth: impacts.reduce((m, i) => Math.max(m, i.hop_distance), 0),
      },
      impacts,
      graphEdges,
      affectedEmployees,
      notifications,
      versions,
    });
  });

  // Notifications / Action Center listing
  router.get('/notifications', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);

    const decisionId = typeof req.query.decisionId === 'string' ? req.query.decisionId : '';
    const team = typeof req.query.team === 'string' ? req.query.team : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const includeSuperseded = req.query.includeSuperseded === 'true';
    const mineOnly = req.query.mineOnly === 'true';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const rows = db
      .prepare(`SELECT * FROM notifications ORDER BY is_superseded ASC, created_at DESC`)
      .all() as NotificationRow[];

    const employees = db.prepare('SELECT * FROM employees').all() as EmployeeRow[];
    const empMap = new Map(employees.map((e) => [e.id, e]));
    const decisions = db.prepare('SELECT * FROM decisions').all() as DecisionRow[];
    const decMap = new Map(decisions.map((d) => [d.id, d]));
    const workItems = db.prepare('SELECT * FROM work_items').all() as WorkItemRow[];
    const wiMap = new Map(workItems.map((w) => [w.id, w]));

    const filtered = rows
      .filter((n) => {
        if (!includeSuperseded && n.is_superseded === 1) return false;
        if (mineOnly && n.employee_id !== viewer.id) return false;
        if (decisionId && decisionId !== 'All' && n.decision_id !== decisionId) return false;
        if (team && team !== 'All' && n.team !== team) return false;
        if (status && status !== 'All') {
          if (status === 'Superseded') {
            if (n.is_superseded !== 1) return false;
          } else if (status === 'Corrective') {
            if (n.is_corrective !== 1) return false;
          } else if (status === 'Acknowledged') {
            if (n.ack_status !== 'Acknowledged') return false;
          } else if (status === 'Unread') {
            if (n.ack_status !== 'Unread') return false;
          } else if (n.action_status !== status) {
            return false;
          }
        }
        if (search) {
          const emp = empMap.get(n.employee_id);
          const dec = decMap.get(n.decision_id);
          const wi = wiMap.get(n.work_item_id);
          const hay =
            `${n.title} ${n.message} ${n.required_action} ${n.team} ${emp?.name ?? ''} ${dec?.title ?? ''} ${wi?.title ?? ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .map((n) => {
        const dec = decMap.get(n.decision_id);
        const emp = empMap.get(n.employee_id);
        const wi = wiMap.get(n.work_item_id);
        const redacted = dec
          ? redactNotificationForViewer(n, dec, viewer)
          : { ...n, visible_context: n.redacted_context, is_redacted: false };
        return {
          ...redacted,
          employee_name: emp?.name ?? n.employee_id,
          employee_role: emp?.role ?? '',
          employee_email: emp?.email ?? '',
          decision_title: dec?.title ?? n.decision_id,
          decision_status: dec?.status ?? 'Approved',
          decision_confidentiality: dec?.confidentiality_level ?? 'Internal',
          work_item_title: wi?.title ?? n.work_item_id,
          work_item_program: wi?.program ?? '',
        };
      });

    // Global action tracking summary (non-superseded)
    const activeAll = rows.filter((n) => n.is_superseded === 0);
    const tracking = {
      affectedEmployees: new Set(activeAll.map((n) => n.employee_id)).size,
      notificationsSent: activeAll.length,
      acknowledged: activeAll.filter((n) => n.ack_status === 'Acknowledged').length,
      pendingAck: activeAll.filter((n) => n.ack_status === 'Unread').length,
      completed: activeAll.filter((n) => n.action_status === 'Completed').length,
      inProgress: activeAll.filter((n) => n.action_status === 'In Progress').length,
      pending: activeAll.filter((n) => n.action_status === 'Pending').length,
      overdue: activeAll.filter((n) => n.action_status === 'Overdue').length,
      superseded: rows.filter((n) => n.is_superseded === 1).length,
    };

    res.json({ viewer, notifications: filtered, tracking });
  });

  // Update notification acknowledgement or action status
  router.patch('/notifications/:id', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const existing = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(req.params.id) as NotificationRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }

    if (existing.is_superseded === 1) {
      res.status(400).json({ error: 'Superseded notifications are read-only for audit integrity.' });
      return;
    }

    const body = req.body ?? {};
    const nextAck = ALLOWED_ACK.has(body.ack_status) ? body.ack_status : existing.ack_status;
    let nextAction = ALLOWED_ACTION_STATUS.has(body.action_status)
      ? body.action_status
      : existing.action_status;

    const nowIso = new Date().toISOString();
    // Completing or starting an action automatically acknowledges the notification
    const finalAck =
      nextAction === 'Completed' || nextAction === 'In Progress' ? 'Acknowledged' : nextAck;
    const acknowledgedAt =
      finalAck === 'Acknowledged' ? existing.acknowledged_at ?? nowIso : null;
    const completedAt = nextAction === 'Completed' ? nowIso : null;

    db.prepare(
      `UPDATE notifications
       SET ack_status = ?, action_status = ?, acknowledged_at = ?, completed_at = ?
       WHERE id = ?`
    ).run(finalAck, nextAction, acknowledgedAt, completedAt, existing.id);

    const emp = db
      .prepare('SELECT name FROM employees WHERE id = ?')
      .get(existing.employee_id) as { name: string } | undefined;

    db.prepare(
      `INSERT INTO activity_log (id, event_type, decision_id, actor_name, summary, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      uid('ACT'),
      'action_updated',
      existing.decision_id,
      viewer.name,
      `Updated ${emp?.name ?? existing.team}'s action for ${existing.work_item_id}: ${finalAck} / ${nextAction}.`,
      nowIso
    );

    const updated = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(existing.id) as NotificationRow;
    const dec = db
      .prepare('SELECT * FROM decisions WHERE id = ?')
      .get(existing.decision_id) as DecisionRow;

    res.json({
      notification: redactNotificationForViewer(updated, dec, viewer),
    });
  });

  // Decision History & Reversal tracking
  router.get('/history', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);

    const decisions = db
      .prepare('SELECT * FROM decisions ORDER BY updated_at DESC')
      .all() as DecisionRow[];
    const versions = db
      .prepare('SELECT * FROM decision_versions ORDER BY created_at DESC, version DESC')
      .all() as DecisionVersionRow[];
    const employees = db.prepare('SELECT * FROM employees').all() as EmployeeRow[];
    const empMap = new Map(employees.map((e) => [e.id, e]));

    const notifRows = db
      .prepare(
        `SELECT decision_id, decision_version, is_superseded, is_corrective, action_status FROM notifications`
      )
      .all() as Array<{
      decision_id: string;
      decision_version: number;
      is_superseded: number;
      is_corrective: number;
      action_status: string;
    }>;

    const enrichedDecisions = decisions.map((d) => {
      const decVersions = versions.filter((v) => v.decision_id === d.id);
      const decNotifs = notifRows.filter((n) => n.decision_id === d.id);
      return {
        ...redactDecisionForViewer(d, viewer),
        owner_name: empMap.get(d.owner_id)?.name ?? 'Unknown',
        versions: decVersions,
        stats: {
          totalVersions: decVersions.length,
          activeNotifications: decNotifs.filter((n) => n.is_superseded === 0).length,
          supersededNotifications: decNotifs.filter((n) => n.is_superseded === 1).length,
          correctiveNotifications: decNotifs.filter((n) => n.is_corrective === 1).length,
        },
      };
    });

    res.json({ viewer, decisions: enrichedDecisions, allVersions: versions });
  });

  // Organizational Analytics
  router.get('/analytics', (req: Request, res: Response) => {
    const db = getDb();

    const decisions = db.prepare('SELECT * FROM decisions').all() as DecisionRow[];
    const impacts = db
      .prepare(`SELECT * FROM impact_records WHERE status = 'Active'`)
      .all() as ImpactRecordRow[];
    const allNotifs = db
      .prepare(`SELECT * FROM notifications WHERE is_superseded = 0`)
      .all() as NotificationRow[];
    const workItems = db.prepare('SELECT * FROM work_items').all() as WorkItemRow[];
    const dependencies = db.prepare('SELECT * FROM dependencies').all() as DependencyRow[];
    const employees = db.prepare('SELECT * FROM employees').all() as EmployeeRow[];
    const empMap = new Map(employees.map((e) => [e.id, e]));

    // Impacts per department (direct vs indirect + completion rate)
    const deptSet = new Set<string>([
      ...impacts.map((i) => i.team),
      ...allNotifs.map((n) => n.team),
    ]);
    const impactsByDepartment = Array.from(deptSet)
      .map((team) => {
        const tImpacts = impacts.filter((i) => i.team === team);
        const tNotifs = allNotifs.filter((n) => n.team === team);
        const acked = tNotifs.filter((n) => n.ack_status === 'Acknowledged').length;
        const completed = tNotifs.filter((n) => n.action_status === 'Completed').length;
        return {
          department: team,
          direct: tImpacts.filter((i) => i.impact_type === 'Direct').length,
          indirect: tImpacts.filter((i) => i.impact_type === 'Indirect').length,
          total: tImpacts.length,
          ackRate: tNotifs.length > 0 ? Math.round((acked / tNotifs.length) * 100) : 100,
          completionRate: tNotifs.length > 0 ? Math.round((completed / tNotifs.length) * 100) : 100,
          pending: tNotifs.filter((n) => n.action_status !== 'Completed').length,
        };
      })
      .sort((a, b) => b.total - a.total);

    // Bottleneck detection: work items with highest downstream dependency fan-out + impact frequency
    const downstreamCount = new Map<string, number>();
    for (const dep of dependencies) {
      downstreamCount.set(
        dep.source_work_item_id,
        (downstreamCount.get(dep.source_work_item_id) ?? 0) + 1
      );
      if (dep.direction === 'bidirectional') {
        downstreamCount.set(
          dep.target_work_item_id,
          (downstreamCount.get(dep.target_work_item_id) ?? 0) + 1
        );
      }
    }

    const bottlenecks = workItems
      .map((wi) => {
        const hitCount = impacts.filter((i) => i.work_item_id === wi.id).length;
        const fanOut = downstreamCount.get(wi.id) ?? 0;
        const emp = empMap.get(wi.assigned_employee_id);
        return {
          id: wi.id,
          title: wi.title,
          team: wi.team,
          program: wi.program,
          owner: emp?.name ?? wi.assigned_employee_id,
          downstreamDependencies: fanOut,
          activeImpactHits: hitCount,
          bottleneckScore: fanOut * 2 + hitCount * 3,
          dueDate: wi.due_date,
          priority: wi.priority,
        };
      })
      .sort((a, b) => b.bottleneckScore - a.bottleneckScore)
      .slice(0, 7);

    // Risk & Category breakdown
    const riskBreakdown = (['Critical', 'High', 'Medium', 'Low'] as PriorityLevel[]).map(
      (level) => ({
        risk: level,
        count: impacts.filter((i) => i.risk_level === level).length,
      })
    );

    const categoryMap = new Map<string, { category: string; decisions: number; impacts: number }>();
    for (const d of decisions) {
      const curr = categoryMap.get(d.category) ?? {
        category: d.category,
        decisions: 0,
        impacts: 0,
      };
      curr.decisions++;
      curr.impacts += impacts.filter((i) => i.decision_id === d.id).length;
      categoryMap.set(d.category, curr);
    }

    const totalNotifs = allNotifs.length;
    const ackedCount = allNotifs.filter((n) => n.ack_status === 'Acknowledged').length;
    const completedCount = allNotifs.filter((n) => n.action_status === 'Completed').length;
    const overdueCount = allNotifs.filter((n) => n.action_status === 'Overdue').length;

    const avgShiftDays =
      decisions.filter((d) => d.status === 'Approved').length > 0
        ? Math.round(
            (decisions
              .filter((d) => d.status === 'Approved')
              .reduce((acc, d) => acc + Math.abs(d.schedule_shift_days), 0) /
              decisions.filter((d) => d.status === 'Approved').length) *
              10
          ) / 10
        : 0;

    res.json({
      summary: {
        ackRate: totalNotifs > 0 ? Math.round((ackedCount / totalNotifs) * 100) : 0,
        completionRate: totalNotifs > 0 ? Math.round((completedCount / totalNotifs) * 100) : 0,
        overdueCount,
        avgScheduleShiftDays: avgShiftDays,
        directRatio:
          impacts.length > 0
            ? Math.round(
                (impacts.filter((i) => i.impact_type === 'Direct').length / impacts.length) * 100
              )
            : 0,
        indirectRatio:
          impacts.length > 0
            ? Math.round(
                (impacts.filter((i) => i.impact_type === 'Indirect').length / impacts.length) * 100
              )
            : 0,
        totalDependencies: dependencies.length,
        totalWorkItems: workItems.length,
      },
      impactsByDepartment,
      bottlenecks,
      riskBreakdown,
      impactsByCategory: Array.from(categoryMap.values()),
      directVsIndirect: [
        { name: 'Direct', count: impacts.filter((i) => i.impact_type === 'Direct').length },
        { name: 'Indirect', count: impacts.filter((i) => i.impact_type === 'Indirect').length },
      ],
      actionStatusBreakdown: [
        { name: 'Completed', value: completedCount },
        {
          name: 'In Progress',
          value: allNotifs.filter((n) => n.action_status === 'In Progress').length,
        },
        { name: 'Pending', value: allNotifs.filter((n) => n.action_status === 'Pending').length },
        { name: 'Overdue', value: overdueCount },
      ],
    });
  });

  // AI Natural Language Decision Parser (with deterministic offline fallback)
  router.post('/ai/interpret-decision', async (req: Request, res: Response) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (text.length < 5) {
      res.status(400).json({ error: 'Please enter a decision description of at least 5 characters.' });
      return;
    }

    try {
      const db = getDb();
      const result = await interpretNaturalLanguageDecision(db, text);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to interpret decision text.',
      });
    }
  });

  // AI Grounded Ripple Explanation Brief (never invents dependencies, respects redaction)
  router.post('/ai/explain-impact/:decisionId', async (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    try {
      const brief = await generateRippleBrief(db, req.params.decisionId, viewer);
      res.json(brief);
    } catch (err) {
      res.status(404).json({
        error: err instanceof Error ? err.message : 'Unable to explain impact.',
      });
    }
  });

  // Hero inline widget overrides (persisted in SQLite so every hero label/value is editable)
  const HERO_KEY_REGEX = /^[a-zA-Z0-9_.:-]{1,80}$/;

  router.get('/hero-overrides', (_req: Request, res: Response) => {
    const db = getDb();
    const rows = db
      .prepare('SELECT key, value FROM hero_overrides')
      .all() as Array<{ key: string; value: string }>;
    const overrides: Record<string, string> = {};
    for (const row of rows) {
      overrides[row.key] = row.value;
    }
    res.json({ overrides });
  });

  router.put('/hero-overrides', (req: Request, res: Response) => {
    const db = getDb();
    const body = req.body ?? {};
    const nowIso = new Date().toISOString();

    const entries: Array<[string, string]> = [];
    if (typeof body.key === 'string' && typeof body.value === 'string') {
      entries.push([body.key, body.value]);
    } else if (body.overrides && typeof body.overrides === 'object' && !Array.isArray(body.overrides)) {
      for (const [k, v] of Object.entries(body.overrides)) {
        if (typeof v === 'string') entries.push([k, v]);
      }
    } else {
      res.status(400).json({ error: 'Provide { key, value } or { overrides } with string values.' });
      return;
    }

    if (entries.length > 100) {
      res.status(400).json({ error: 'Too many overrides in a single request (max 100).' });
      return;
    }

    const upsertStmt = db.prepare(
      `INSERT INTO hero_overrides (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    );
    const deleteStmt = db.prepare(`DELETE FROM hero_overrides WHERE key = ?`);

    const tx = db.transaction(() => {
      for (const [rawKey, rawVal] of entries) {
        if (!HERO_KEY_REGEX.test(rawKey)) {
          throw new Error(`Invalid override key: ${rawKey}`);
        }
        const cleaned = rawVal.trim().slice(0, 280);
        if (!cleaned) {
          deleteStmt.run(rawKey);
        } else {
          upsertStmt.run(rawKey, cleaned, nowIso);
        }
      }
    });

    try {
      tx();
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid hero override payload.',
      });
      return;
    }

    const rows = db
      .prepare('SELECT key, value FROM hero_overrides')
      .all() as Array<{ key: string; value: string }>;
    const overrides: Record<string, string> = {};
    for (const row of rows) {
      overrides[row.key] = row.value;
    }
    res.json({ overrides });
  });

  router.delete('/hero-overrides', (_req: Request, res: Response) => {
    const db = getDb();
    db.prepare('DELETE FROM hero_overrides').run();
    res.json({ ok: true, overrides: {} });
  });

  // Inline decision editing directly from the hero canvas (keeps RippleAI DB in sync)
  router.patch('/decisions/:id/inline', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const dec = db
      .prepare('SELECT * FROM decisions WHERE id = ?')
      .get(req.params.id) as DecisionRow | undefined;

    if (!dec) {
      res.status(404).json({ error: 'Decision not found.' });
      return;
    }

    if (redactDecisionForViewer(dec, viewer).is_redacted) {
      res.status(403).json({
        error: 'This decision is restricted for your current role perspective and cannot be edited inline.',
      });
      return;
    }

    const body = req.body ?? {};
    const title =
      typeof body.title === 'string' && body.title.trim().length >= 2
        ? body.title.trim().slice(0, 140)
        : dec.title;
    const department =
      typeof body.department === 'string' && body.department.trim().length >= 2
        ? body.department.trim().slice(0, 60)
        : dec.department;
    const category =
      typeof body.category === 'string' && body.category.trim().length >= 2
        ? body.category.trim().slice(0, 60)
        : dec.category;
    const description =
      typeof body.description === 'string' && body.description.trim().length >= 5
        ? body.description.trim().slice(0, 1000)
        : dec.description;
    const priority: PriorityLevel = ALLOWED_PRIORITY.has(body.priority)
      ? body.priority
      : dec.priority;
    const effectiveDate =
      typeof body.effective_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.effective_date)
        ? body.effective_date
        : dec.effective_date;

    const shiftProvided = body.schedule_shift_days !== undefined;
    const shiftRaw = shiftProvided ? Number(body.schedule_shift_days) : dec.schedule_shift_days;
    const scheduleShiftDays = Number.isFinite(shiftRaw)
      ? Math.max(-90, Math.min(180, Math.round(shiftRaw)))
      : dec.schedule_shift_days;

    const shiftChanged = shiftProvided && scheduleShiftDays !== dec.schedule_shift_days;
    const nowIso = new Date().toISOString();

    if (shiftChanged && dec.status === 'Approved') {
      const nextVersion = dec.version + 1;
      const reason = `Inline schedule adjustment from ${dec.schedule_shift_days}d to ${scheduleShiftDays}d.`;

      db.prepare(
        `UPDATE decisions
         SET title = ?, department = ?, category = ?, description = ?, priority = ?, effective_date = ?,
             schedule_shift_days = ?, version = ?, ai_summary = NULL, updated_at = ?
         WHERE id = ?`
      ).run(
        title,
        department,
        category,
        description,
        priority,
        effectiveDate,
        scheduleShiftDays,
        nextVersion,
        nowIso,
        dec.id
      );

      const traversal = runImpactAnalysis(db, dec.id, {
        actorName: viewer.name,
        supersededReason: `Superseded by inline edit at v${nextVersion}: ${reason}`,
      });

      db.prepare(
        `INSERT INTO decision_versions (
          id, decision_id, version, change_type, title, description,
          schedule_shift_days, status, change_summary, changed_by, impact_count, created_at
        ) VALUES (?, ?, ?, 'Modified', ?, ?, ?, 'Approved', ?, ?, ?, ?)`
      ).run(
        uid('VER'),
        dec.id,
        nextVersion,
        title,
        description,
        scheduleShiftDays,
        `${reason} Re-propagated ${traversal.impactsCreated} impacts.`,
        viewer.name,
        traversal.impactsCreated,
        nowIso
      );
    } else {
      db.prepare(
        `UPDATE decisions
         SET title = ?, department = ?, category = ?, description = ?, priority = ?, effective_date = ?,
             schedule_shift_days = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        title,
        department,
        category,
        description,
        priority,
        effectiveDate,
        scheduleShiftDays,
        nowIso,
        dec.id
      );

      db.prepare(
        `INSERT INTO activity_log (id, event_type, decision_id, actor_name, summary, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        uid('ACT'),
        'decision_inline_edited',
        dec.id,
        viewer.name,
        `Updated "${title}" metadata inline (${department} · ${priority}).`,
        nowIso
      );
    }

    const updated = db.prepare('SELECT * FROM decisions WHERE id = ?').get(dec.id) as DecisionRow;
    res.json({ decision: redactDecisionForViewer(updated, viewer) });
  });

  // Demo Reset: restores clean PS-02 dataset
  router.post('/demo/reset', (_req: Request, res: Response) => {
    const db = getDb();
    seedDatabase(db, true);
    db.prepare('DELETE FROM hero_overrides').run();
    res.json({ ok: true, message: 'Demo dataset reset to clean PS-02 baseline.' });
  });

  // One-click Demo Trigger: ensures DEC-001 ("Product launch postponed by 14 days") is active & freshly analyzed
  router.post('/demo/run-launch-scenario', (req: Request, res: Response) => {
    const db = getDb();
    const viewer = getViewer(req);
    const dec = db
      .prepare('SELECT * FROM decisions WHERE id = ?')
      .get('DEC-001') as DecisionRow | undefined;

    if (!dec) {
      seedDatabase(db, true);
    } else if (dec.status !== 'Approved' || dec.schedule_shift_days !== 14) {
      const nowIso = new Date().toISOString();
      const nextVer = dec.version + 1;
      db.prepare(
        `UPDATE decisions SET status = 'Approved', schedule_shift_days = 14, version = ?, updated_at = ? WHERE id = 'DEC-001'`
      ).run(nextVer, nowIso);
      const traversal = runImpactAnalysis(db, 'DEC-001', {
        actorName: viewer.name,
        supersededReason: `Re-activated PS-02 Launch Postponement demo scenario at v${nextVer}`,
      });
      db.prepare(
        `INSERT INTO decision_versions (
          id, decision_id, version, change_type, title, description,
          schedule_shift_days, status, change_summary, changed_by, impact_count, created_at
        ) VALUES (?, 'DEC-001', ?, 'Approved', ?, ?, 14, 'Approved', ?, ?, ?, ?)`
      ).run(
        uid('VER'),
        nextVer,
        dec.title,
        dec.description,
        'Re-activated PS-02 demo scenario (+14 days launch postponement) and regenerated ripple graph.',
        viewer.name,
        traversal.impactsCreated,
        nowIso
      );
    }

    res.json({ ok: true, decisionId: 'DEC-001' });
  });

  return router;
}
