import 'dotenv/config';
import nodemailer from 'nodemailer';
import { configuredSenders, type SenderSeed } from '../src/mailer/provision';
import { env } from '../src/config/env';

function strArg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

const SEND_TO = strArg('send');

const mask = (s: string) => (s.length <= 4 ? '****' : `${s.slice(0, 2)}${'*'.repeat(6)}`);

function transportFor(s: SenderSeed) {
  return nodemailer.createTransport({
    host: s.smtpHost,
    port: s.smtpPort,
    secure: s.smtpSecure,
    auth: { user: s.smtpUser, pass: s.smtpPass },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

async function main() {
  let senders: SenderSeed[];
  try {
    senders = configuredSenders();
  } catch (err) {
    console.error(`\nSMTP_SENDERS is invalid:\n  ${(err as Error).message}\n`);
    process.exitCode = 1;
    return;
  }

  if (!senders.length) {
    console.log(
      '\nSMTP_SENDERS is empty — the app is using auto-provisioned Ethereal mailboxes.' +
        '\nSet SMTP_SENDERS (and ETHEREAL_AUTO_PROVISION=false) to use real SMTP.\n',
    );
    return;
  }

  console.log(`\nVerifying ${senders.length} configured sender(s)...\n`);

  let failures = 0;

  for (const s of senders) {
    const label = `${s.fromEmail} via ${s.smtpHost}:${s.smtpPort}${s.smtpSecure ? ' (TLS)' : ' (STARTTLS)'}`;
    process.stdout.write(`  ${label}\n    auth as ${s.smtpUser} / ${mask(s.smtpPass)} ... `);

    const transporter = transportFor(s);
    try {
      await transporter.verify();
      console.log('CONNECTED');
    } catch (err) {
      failures++;
      console.log('FAILED');
      console.log(`    -> ${(err as Error).message}`);
      transporter.close();
      continue;
    }

    if (SEND_TO) {
      try {
        const info = await transporter.sendMail({
          from: { name: s.fromName, address: s.fromEmail },
          to: SEND_TO,
          subject: `SMTP check from ${s.fromEmail}`,
          text: `This sender is configured correctly.\n\nhost: ${s.smtpHost}:${s.smtpPort}\nfrom: ${s.fromEmail}\n`,
          html: `<p>This sender is configured correctly.</p><ul><li>host: <code>${s.smtpHost}:${s.smtpPort}</code></li><li>from: <code>${s.fromEmail}</code></li></ul>`,
        });
        console.log(`    test message accepted: ${info.messageId}`);
        const preview = nodemailer.getTestMessageUrl(info as never);
        if (preview) console.log(`    preview: ${preview}`);
      } catch (err) {
        failures++;
        console.log(`    send FAILED: ${(err as Error).message}`);
      }
    }

    transporter.close();
  }

  console.log(
    `\n${senders.length - failures}/${senders.length} sender(s) usable.` +
      (SEND_TO ? ` Test mail addressed to ${SEND_TO}.` : ' Re-run with --send <address> to post a real test.'),
  );
  console.log(
    `\nCurrent limits: ${env.MAX_EMAILS_PER_HOUR_PER_SENDER}/hour per sender, ` +
      `${env.MAX_EMAILS_PER_HOUR_GLOBAL}/hour global, ` +
      `${env.MIN_DELAY_BETWEEN_EMAILS_MS}ms minimum gap.\n`,
  );

  if (failures) process.exitCode = 1;
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
