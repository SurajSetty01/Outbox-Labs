export type EmailStatus =
  | 'SCHEDULED'
  | 'QUEUED'
  | 'PROCESSING'
  | 'SENT'
  | 'FAILED'
  | 'CANCELLED';

export type MailboxTab = 'scheduled' | 'sent';

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
}

export interface Sender {
  id: string;
  fromName: string;
  fromEmail: string;
  smtpHost: string;
  smtpPort: number;
  hourlyLimit: number;
  isActive: boolean;
}

export interface SenderDefaults {
  perSenderHourlyLimit: number;
  globalHourlyLimit: number;
  minDelayBetweenEmailsMs: number;
}

export interface EmailListItem {
  id: string;
  campaignId: string;
  recipientEmail: string;
  recipientName: string | null;
  subject: string;
  preview: string;
  status: EmailStatus;
  scheduledAt: string;
  sentAt: string | null;
  attempts: number;
  rescheduleCount: number;
  previewUrl: string | null;
  messageId: string | null;
  lastError: string | null;
  fromEmail: string;
  fromName: string;
}

export interface EmailDetail extends EmailListItem {
  bodyHtml: string;
  bodyText: string;
  delayBetweenMs: number;
  hourlyLimit: number;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface MailboxCounts {
  scheduled: number;
  sent: number;
  failed: number;
  cancelled: number;
}

export interface ParsedRecipients {
  count: number;
  recipients: { email: string; name?: string }[];
  truncated: boolean;
  maxPerCampaign: number;
}

export interface ScheduleRequest {
  senderId?: string;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  recipients: { email: string; name?: string }[];
  startAt?: string;
  delayBetweenSeconds?: number;
  hourlyLimit?: number;
}

export interface ScheduleResponse {
  campaign: {
    id: string;
    subject: string;
    status: string;
    startAt: string;
    delayBetweenMs: number;
    hourlyLimit: number;
    totalRecipients: number;
  };
  schedule: {
    firstScheduledAt: string;
    lastScheduledAt: string;
    hourWindows: number;
    perWindow: { windowStart: string; count: number }[];
  };
  reused: boolean;
}

export interface AuthConfig {
  googleEnabled: boolean;
  passwordEnabled: boolean;
}

export interface SystemStats {
  queue: Record<string, number>;
  config: {
    workerConcurrency: number;
    minDelayBetweenEmailsMs: number;
    maxEmailsPerHourPerSender: number;
    maxEmailsPerHourGlobal: number;
    queueLimiter: string;
    workerInline: boolean;
  };
  rateLimit: {
    windowStart: string;
    windowEnd: string;
    globalUsed: number;
    globalLimit: number;
    senders: { id: string; fromEmail: string; used: number; limit: number }[];
  };
}
