import type {
  AuthConfig,
  EmailDetail,
  EmailListItem,
  MailboxCounts,
  MailboxTab,
  Paginated,
  ParsedRecipients,
  ScheduleRequest,
  ScheduleResponse,
  Sender,
  SenderDefaults,
  SystemStats,
  User,
} from './types';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string = 'error',
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isUnauthorized() {
    return this.status === 401;
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  idempotencyKey?: string;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, idempotencyKey, headers, ...rest } = options;

  const init: RequestInit = {
    ...rest,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  };

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError(
      'Cannot reach the server. Is the backend running on ' + API_URL + '?',
      0,
      'network_error',
    );
  }

  if (response.status === 204) return undefined as T;

  const raw = await response.text();
  const payload = raw ? safeParse(raw) : undefined;

  if (!response.ok) {
    const err = (payload as { error?: { message?: string; code?: string } } | undefined)?.error;
    throw new ApiError(
      err?.message ?? `Request failed (${response.status})`,
      response.status,
      err?.code ?? 'error',
    );
  }

  return payload as T;
}

function safeParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

const qs = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') search.set(k, String(v));
  }
  const s = search.toString();
  return s ? `?${s}` : '';
};

export const api = {
  authConfig: () => request<AuthConfig>('/api/auth/config'),

  me: () => request<{ user: User }>('/api/auth/me'),

  login: (email: string, password: string, allowSignup = false) =>
    request<{ user: User }>('/api/auth/login', {
      method: 'POST',
      body: { email, password, allowSignup },
    }),

  register: (email: string, password: string, name?: string) =>
    request<{ user: User }>('/api/auth/register', {
      method: 'POST',
      body: { email, password, name },
    }),

  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),

  googleLoginUrl: (returnTo = '/') =>
    `${API_URL}/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`,

  emails: (tab: MailboxTab, params: { search?: string; page?: number; pageSize?: number } = {}) =>
    request<Paginated<EmailListItem>>(`/api/emails${qs({ tab, ...params })}`),

  counts: () => request<MailboxCounts>('/api/emails/counts'),

  email: (id: string) => request<{ email: EmailDetail }>(`/api/emails/${id}`),

  cancelEmail: (id: string) =>
    request<{ cancelled: boolean }>(`/api/emails/${id}/cancel`, { method: 'POST' }),

  senders: () => request<{ items: Sender[]; defaults: SenderDefaults }>('/api/senders'),

  parseRecipients: (content: string) =>
    request<ParsedRecipients>('/api/campaigns/parse-recipients', {
      method: 'POST',
      body: { content },
    }),

  schedule: (payload: ScheduleRequest, idempotencyKey?: string) =>
    request<ScheduleResponse>('/api/campaigns', {
      method: 'POST',
      body: payload,
      idempotencyKey,
    }),

  cancelCampaign: (id: string) =>
    request<{ cancelled: number }>(`/api/campaigns/${id}/cancel`, { method: 'POST' }),

  stats: () => request<SystemStats>('/api/stats'),
};
