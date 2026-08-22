import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

type Mode = 'ethereal' | 'real';

const ENV_PATH = path.resolve(__dirname, '..', '.env');
const SAVED_KEY = '#SMTP_SENDERS_SAVED';

function strArg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

const positional = process.argv.slice(2).find((a) => !a.startsWith('--'));
const EMAIL = strArg('email');

const MODE: Mode | undefined =
  positional === 'ethereal'
    ? 'ethereal'
    : positional === 'real' || positional === 'hostinger' || positional === 'smtp'
      ? 'real'
      : undefined;

if (!MODE) {
  console.log(
    '\nUsage:\n' +
      '  npm run smtp:use -- ethereal  [--email you@gmail.com]\n' +
      '  npm run smtp:use -- hostinger [--email you@gmail.com]\n',
  );
  process.exit(1);
}

function setKey(text: string, key: string, value: string): string {
  const re = new RegExp(`^${key}=.*$`, 'm');
  return re.test(text) ? text.replace(re, `${key}=${value}`) : `${text.trimEnd()}\n${key}=${value}\n`;
}

function getKey(text: string, key: string): string {
  return new RegExp(`^${key}=(.*)$`, 'm').exec(text)?.[1] ?? '';
}

function main() {
  if (!fs.existsSync(ENV_PATH)) {
    console.error(`\nNo .env at ${ENV_PATH} — copy .env.example first.\n`);
    process.exit(1);
  }

  let env = fs.readFileSync(ENV_PATH, 'utf8');
  const currentSenders = getKey(env, 'SMTP_SENDERS');
  const savedSenders = getKey(env, SAVED_KEY);

  if (MODE === 'ethereal') {
    if (currentSenders.trim()) {
      env = setKey(env, SAVED_KEY, currentSenders);
    }
    env = setKey(env, 'ETHEREAL_AUTO_PROVISION', 'true');
    env = setKey(env, 'SMTP_HOST', 'smtp.ethereal.email');
    env = setKey(env, 'SMTP_PORT', '587');
    env = setKey(env, 'SMTP_SECURE', 'false');
    env = setKey(env, 'SMTP_SENDERS', '');
    env = setKey(env, 'MAX_EMAILS_PER_HOUR_PER_SENDER', '200');
    env = setKey(env, 'MAX_EMAILS_PER_HOUR_GLOBAL', '1000');
  } else {
    const restore = currentSenders.trim() || savedSenders.trim();
    if (!restore) {
      console.error(
        '\nNo real SMTP credentials found.\n' +
          'Set SMTP_SENDERS in backend/.env first (see .env.example for the JSON form).\n',
      );
      process.exit(1);
    }
    env = setKey(env, SAVED_KEY, restore);
    env = setKey(env, 'SMTP_SENDERS', restore);
    env = setKey(env, 'ETHEREAL_AUTO_PROVISION', 'false');

    let host = 'smtp.hostinger.com';
    let port = '465';
    try {
      const first = JSON.parse(restore)[0];
      if (first?.host) host = first.host;
      if (first?.port) port = String(first.port);
    } catch {
      host = getKey(env, 'SMTP_HOST') || host;
      port = getKey(env, 'SMTP_PORT') || port;
    }
    env = setKey(env, 'SMTP_HOST', host);
    env = setKey(env, 'SMTP_PORT', port);
    env = setKey(env, 'SMTP_SECURE', port === '465' ? 'true' : 'false');
    env = setKey(env, 'MAX_EMAILS_PER_HOUR_PER_SENDER', '50');
    env = setKey(env, 'MAX_EMAILS_PER_HOUR_GLOBAL', '150');
  }

  fs.writeFileSync(ENV_PATH, env);

  console.log(`\nbackend/.env switched to ${MODE === 'ethereal' ? 'ETHEREAL' : 'REAL SMTP'}:`);
  for (const k of [
    'ETHEREAL_AUTO_PROVISION',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_SECURE',
    'MAX_EMAILS_PER_HOUR_PER_SENDER',
    'MAX_EMAILS_PER_HOUR_GLOBAL',
  ]) {
    console.log(`  ${k.padEnd(32)} ${getKey(env, k)}`);
  }
  const s = getKey(env, 'SMTP_SENDERS');
  console.log(`  ${'SMTP_SENDERS'.padEnd(32)} ${s ? s.slice(0, 46) + '…' : '(empty — Ethereal)'}`);

  if (EMAIL) {
    console.log(`\nRe-pointing the sender pool for ${EMAIL} ...`);
    execFileSync(
      process.execPath,
      [
        path.resolve(__dirname, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs'),
        path.resolve(__dirname, 'senders-sync.ts'),
        '--email',
        EMAIL,
        '--replace',
      ],
      { stdio: 'inherit', cwd: path.resolve(__dirname, '..') },
    );
  } else {
    console.log('\nNext: re-point an account with');
    console.log('  npm run senders:sync -- --email you@gmail.com --replace');
  }

  console.log('\n>>> Restart the backend for this to take effect. <<<\n');
}

main();
