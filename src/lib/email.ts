import 'server-only';

export type Mail = { to: string[]; subject: string; text: string };

/**
 * Email behind one small interface so the provider can be swapped.
 * With RESEND_API_KEY set, mail goes through Resend; otherwise only a one-line notice
 * (no addresses, no content) is logged on the server.
 */
export async function sendMail(mail: Mail): Promise<void> {
  const to = [...new Set(mail.to.filter(Boolean))];
  if (!to.length) return;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.info(`[email] not sent (no RESEND_API_KEY): "${mail.subject}" to ${to.length} recipient(s)`);
    return;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? 'C.L.A.Y. <onboarding@resend.dev>', to, subject: mail.subject, text: mail.text }),
    });
    if (!res.ok) console.error('[email] provider error', res.status);
  } catch {
    console.error('[email] provider unreachable');
  }
}
