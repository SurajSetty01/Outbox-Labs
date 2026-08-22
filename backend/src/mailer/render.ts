export interface RenderContext {
  name?: string | null;
  email: string;
  senderName: string;
  senderEmail: string;
}

const TOKEN_RE = /\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g;

export function renderTemplate(template: string, ctx: RenderContext): string {
  const fallbackName = ctx.name?.trim() || ctx.email.split('@')[0] || 'there';
  const lookup: Record<string, string> = {
    name: fallbackName,
    first_name: fallbackName.split(/\s+/)[0] ?? fallbackName,
    email: ctx.email,
    sender_name: ctx.senderName,
    sender_email: ctx.senderEmail,
  };
  return template.replace(TOKEN_RE, (match, key: string) => lookup[key] ?? match);
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

export function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '  - ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function wrapEmailHtml(bodyHtml: string): string {
  return [
    '<!doctype html>',
    '<html><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '</head>',
    '<body style="margin:0;padding:24px;background:#ffffff;',
    'font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;',
    'font-size:15px;line-height:1.7;color:#1c1c1c;">',
    '<div style="max-width:640px;margin:0 auto;">',
    bodyHtml,
    '</div></body></html>',
  ].join('');
}
