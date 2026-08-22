import { badRequest } from './errors';

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const STRICT_EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export interface Recipient {
  email: string;
  name?: string;
}

export const isEmail = (v: string) => STRICT_EMAIL_RE.test(v.trim());

export function extractRecipients(raw: string): Recipient[] {
  const out: Recipient[] = [];
  const seen = new Set<string>();

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue;

    const matches = line.match(EMAIL_RE);
    if (!matches) continue;

    const cells = line
      .split(/[,;\t]/)
      .map((c) => c.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);

    for (const match of matches) {
      const email = match.toLowerCase();
      if (seen.has(email)) continue;
      seen.add(email);

      const nameCell = cells.find((c) => c && !EMAIL_RE.test(c) && !/^\d+$/.test(c));
      EMAIL_RE.lastIndex = 0;

      out.push(nameCell ? { email, name: nameCell } : { email });
    }
  }

  return out;
}

export function normaliseRecipients(
  input: Array<string | Recipient>,
  max: number,
): Recipient[] {
  const seen = new Set<string>();
  const out: Recipient[] = [];

  for (const item of input) {
    const email = (typeof item === 'string' ? item : item.email ?? '').trim().toLowerCase();
    if (!email) continue;
    if (!isEmail(email)) throw badRequest(`"${email}" is not a valid email address`);
    if (seen.has(email)) continue;
    seen.add(email);

    const name = typeof item === 'string' ? undefined : item.name?.trim() || undefined;
    out.push(name ? { email, name } : { email });
  }

  if (!out.length) throw badRequest('At least one valid recipient is required');
  if (out.length > max) {
    throw badRequest(`Too many recipients: ${out.length} (maximum is ${max})`);
  }
  return out;
}
