// The emails StemPal sends, and sending them through Resend.
import { Problem } from './http.mjs';

export const CODE_MINUTES = 10;
const RESEND = 'https://api.resend.com/emails';

const NEVER_SHARE = 'Never share the code with anyone: StemPal will not ask you for it.';
const NOT_YOU = `If you did not create a StemPal account, you can ignore this email. The account cannot be used without the code. ${NEVER_SHARE}`;
const confirm = (role, next) => ({
  subject: 'is your StemPal code',
  title: 'Confirm your email',
  ask: `Enter this code on StemPal to finish creating your ${role} account.`,
  next: `Once your email is confirmed, you can ${next}`,
  ignore: NOT_YOU,
});

// StemPal sends two kinds of email and no others: to confirm a new account, and to reset a password.
const EMAILS = {
  student: confirm('student', 'ask Socrates your first question.'),
  teacher: confirm('teacher', 'create your first class and share its invite link.'),
  reset: {
    subject: 'is your StemPal password reset code',
    title: 'Reset your password',
    ask: 'Enter this code on StemPal and choose a new password.',
    next: 'Once it is saved, you are signed in straight away.',
    ignore: `If you did not ask for this, you can ignore this email. Your password stays the same. ${NEVER_SHARE}`,
  },
};

// Tables and inline styles, because that is what email programs understand.
// No hidden text and one plain link, because spam filters distrust both.
// Nothing typed by the person signing up goes in: it may be sent to someone else's address.
export function codeEmail({ code, kind, site }) {
  const { subject, title, ask, next, ignore } = EMAILS[kind];
  const font = "font-family:'Schibsted Grotesk',-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f3f5f4;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f5f4;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;">
  <tr><td bgcolor="#10382a" style="background:#10382a;padding:24px 32px;">
    <img src="${site}/email-logo.png" width="135" height="32" alt="StemPal" style="display:block;border:0;color:#ffffff;${font};font-size:22px;font-weight:700;">
  </td></tr>
  <tr><td style="padding:36px 32px 32px;${font};color:#12241d;font-size:16px;line-height:1.55;">
    <h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;font-weight:700;letter-spacing:-0.02em;">${title}</h1>
    <p style="margin:0 0 24px;">${ask}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td align="center" bgcolor="#e1eae5" style="background:#e1eae5;border-radius:12px;padding:20px 12px;font-family:Menlo,Consolas,'Courier New',monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:8px;color:#10382a;">${code}</td>
    </tr></table>
    <p style="margin:24px 0 0;">The code works for ${CODE_MINUTES} minutes. ${next}</p>
    <p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #dfe6e2;font-size:14px;color:#54665e;">${ignore}</p>
  </td></tr>
  </table>
  <p style="margin:20px 0 0;${font};font-size:13px;line-height:1.5;color:#54665e;">Sent by <a href="${site}" style="color:#54665e;">StemPal</a>. Replies to this address are not read.</p>
</td></tr>
</table>
</body>
</html>`;
  const text = `${title}

${ask}

${code}

The code works for ${CODE_MINUTES} minutes. ${next}

${ignore}

Sent by StemPal, ${site}. Replies to this address are not read.
`;
  return { subject: `${code} ${subject}`, html, text };
}

export function mailer({ mailKey, mailFrom, siteUrl, mailUrl = RESEND }) {
  if (!mailKey) return undefined;
  return async ({ to, code, kind }) => {
    let why;
    try {
      const answer = await fetch(mailUrl, {
        method: 'POST',
        headers: { authorization: `Bearer ${mailKey}`, 'content-type': 'application/json', 'user-agent': 'stempal/1.0' },
        body: JSON.stringify({ from: mailFrom, to: [to], ...codeEmail({ code, kind, site: siteUrl }) }),
        signal: AbortSignal.timeout(10_000),
      });
      if (answer.ok) return;
      why = `${answer.status} ${(await answer.json().catch(() => null))?.name ?? ''}`;
    } catch (error) {
      why = error.name;
    }
    console.error('email: Resend did not send a code:', why); // never the address or the code
    // Not 502: the browser's library and Cloudflare both hide the message of that one.
    throw new Problem(500, 'email_not_sent', 'We could not send your code. Check the email address and try again in a minute.');
  };
}
