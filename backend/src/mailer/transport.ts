import nodemailer, { type Transporter } from 'nodemailer';
import type { Sender } from '@prisma/client';
import { logger } from '../lib/logger';

export interface SendResult {
  messageId: string;
  previewUrl?: string;
  accepted: string[];
  rejected: string[];
}

export interface OutgoingMessage {
  to: string;
  toName?: string | null;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

const pool = new Map<string, Transporter>();

function buildTransport(sender: Sender): Transporter {
  // Offline fallback when Ethereal could not be reached at provisioning time.
  if (sender.smtpHost === 'stream') {
    return nodemailer.createTransport({
      streamTransport: true,
      newline: 'unix',
      buffer: true,
    });
  }

  return nodemailer.createTransport({
    host: sender.smtpHost,
    port: sender.smtpPort,
    secure: sender.smtpSecure,
    auth: { user: sender.smtpUser, pass: sender.smtpPass },
    pool: true,
    maxConnections: 3,
    maxMessages: 200,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });
}

export function getTransport(sender: Sender): Transporter {
  const cached = pool.get(sender.id);
  if (cached) return cached;
  const t = buildTransport(sender);
  pool.set(sender.id, t);
  return t;
}

export async function sendMail(sender: Sender, msg: OutgoingMessage): Promise<SendResult> {
  const transporter = getTransport(sender);

  const info = await transporter.sendMail({
    from: { name: sender.fromName, address: sender.fromEmail },
    to: msg.toName ? { name: msg.toName, address: msg.to } : msg.to,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    headers: msg.headers,
  });

  const previewUrl = nodemailer.getTestMessageUrl(info as never);

  return {
    messageId: info.messageId,
    previewUrl: typeof previewUrl === 'string' ? previewUrl : undefined,
    accepted: (info.accepted ?? []).map(String),
    rejected: (info.rejected ?? []).map(String),
  };
}

export async function closeTransports(): Promise<void> {
  for (const [id, t] of pool) {
    try {
      t.close();
    } catch (err) {
      logger.warn({ err, senderId: id }, 'failed to close transport');
    }
  }
  pool.clear();
}
