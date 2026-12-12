// Brevo's web API. Hosts like Render's free plan block SMTP ports, but HTTPS always works.
// The key comes from Brevo > Settings > SMTP & API > API keys (not the SMTP key).
const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 15000;

// Must be a sender verified in Brevo (Senders, Domains & Dedicated IPs > Senders)
const FROM = {
  email: process.env.EMAIL_FROM_ADDRESS,
  name: process.env.EMAIL_FROM_NAME || 'MeetTask',
};

const missing = ['BREVO_API_KEY', 'EMAIL_FROM_ADDRESS'].filter((k) => !process.env[k]);
if (missing.length) console.error(`Missing ${missing.join(', ')} — emails will not be sent`);

const sendEmail = async ({ to, subject, html, text }) => {
  if (missing.length) throw new Error(`Email is not configured: set ${missing.join(', ')}`);

  const response = await fetch(BREVO_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'api-key': process.env.BREVO_API_KEY,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      sender: FROM,
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    throw new Error(`Brevo refused the email (${response.status}): ${detail?.message || 'no reason given'}`);
  }
  return response.json().catch(() => ({}));
};

const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';

export const sendVerificationEmail = async (toEmail, token) => {
  const url = `${frontendUrl}/verify-email?token=${token}`;

  await sendEmail({
    to: toEmail,
    subject: 'Verify your MeetTask account',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1a1a1a;">Welcome to MeetTask!</h2>
        <p style="color: #555;">Please verify your email address to get started.</p>
        <a href="${url}"
           style="display: inline-block; background: #6366f1; color: white; padding: 12px 24px;
                  border-radius: 8px; text-decoration: none; font-weight: bold; margin: 16px 0;">
          Verify Email
        </a>
        <p style="color: #999; font-size: 14px;">This link expires in 24 hours.</p>
        <p style="color: #999; font-size: 14px;">If you didn't create this account, ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin-top: 24px;" />
        <p style="color: #ccc; font-size: 12px;">MeetTask &mdash; Meeting &amp; Task Management</p>
      </div>
    `,
    text: `Welcome to MeetTask!\n\nVerify your email: ${url}\n\nThis link expires in 24 hours.`,
  });
};

export const sendPasswordResetEmail = async (toEmail, token) => {
  const url = `${frontendUrl}/reset-password?token=${token}`;

  await sendEmail({
    to: toEmail,
    subject: 'Reset your MeetTask password',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1a1a1a;">Reset Your Password</h2>
        <p style="color: #555;">You requested a password reset. Click below to set a new password.</p>
        <a href="${url}"
           style="display: inline-block; background: #6366f1; color: white; padding: 12px 24px;
                  border-radius: 8px; text-decoration: none; font-weight: bold; margin: 16px 0;">
          Reset Password
        </a>
        <p style="color: #999; font-size: 14px;">This link expires in 1 hour.</p>
        <p style="color: #999; font-size: 14px;">If you didn't request this, ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin-top: 24px;" />
        <p style="color: #ccc; font-size: 12px;">MeetTask &mdash; Meeting &amp; Task Management</p>
      </div>
    `,
    text: `Reset your MeetTask password: ${url}\n\nThis link expires in 1 hour.`,
  });
};

const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// One person's open tasks from one meeting. tasks: [{ title, due }]
export const sendTaskRecapEmail = async (toEmail, toName, { meetingTitle, senderName, workspaceName, tasks, url }) => {
  const count = `${tasks.length} task${tasks.length === 1 ? '' : 's'}`;
  await sendEmail({
    to: toEmail,
    subject: `Your ${count} from "${meetingTitle}"`.slice(0, 200),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1a1a1a;">Your tasks from "${escapeHtml(meetingTitle)}"</h2>
        <p style="color: #555;">Hi ${escapeHtml(toName)}, ${escapeHtml(senderName)} sent you the ${count} you own from this meeting in "${escapeHtml(workspaceName)}".</p>
        <ul style="color: #1a1a1a; padding-left: 20px;">
          ${tasks.map((t) => `<li style="margin-bottom: 6px;">${escapeHtml(t.title)}${t.due ? ` <span style="color: #777;">(due ${escapeHtml(t.due)})</span>` : ''}</li>`).join('')}
        </ul>
        <a href="${escapeHtml(url)}"
           style="display: inline-block; background: #1a1a1a; color: white; padding: 12px 24px;
                  border-radius: 8px; text-decoration: none; font-weight: bold; margin: 16px 0;">
          Open the meeting
        </a>
        <p style="color: #999; font-size: 14px;">If a task here is not yours, tell ${escapeHtml(senderName)}.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin-top: 24px;" />
        <p style="color: #ccc; font-size: 12px;">MeetTask &mdash; Meeting &amp; Task Management</p>
      </div>
    `,
    text: `Hi ${toName}, ${senderName} sent you the ${count} you own from "${meetingTitle}" in "${workspaceName}":\n\n${tasks.map((t) => `- ${t.title}${t.due ? ` (due ${t.due})` : ''}`).join('\n')}\n\nOpen the meeting: ${url}\nIf a task here is not yours, tell ${senderName}.`,
  });
};

export const emailIsConfigured = () => missing.length === 0;
export const appUrl = () => frontendUrl;

export const sendWorkspaceInviteEmail = async (toEmail, toName, inviterName, workspaceName, role) => {
  const roleLabel = role === 'manager' ? 'Manager' : role === 'admin' ? 'Admin' : 'Member';
  const loginUrl = `${frontendUrl}/login`;

  await sendEmail({
    to: toEmail,
    subject: `You've been invited to join "${workspaceName}" on MeetTask`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #1a1a1a;">You're invited!</h2>
        <p style="color: #555;">
          <strong>${escapeHtml(inviterName)}</strong> invited you to join
          <strong>"${escapeHtml(workspaceName)}"</strong> on MeetTask as a <strong>${roleLabel}</strong>.
        </p>
        <a href="${loginUrl}"
           style="display: inline-block; background: #1a1a1a; color: white; padding: 12px 24px;
                  border-radius: 8px; text-decoration: none; font-weight: bold; margin: 16px 0;">
          Open MeetTask
        </a>
        <p style="color: #999; font-size: 14px;">Log in with this email address, open Notifications and accept the invitation to join the workspace.</p>
        <hr style="border: none; border-top: 1px solid #eee; margin-top: 24px;" />
        <p style="color: #ccc; font-size: 12px;">MeetTask &mdash; Meeting &amp; Task Management</p>
      </div>
    `,
    text: `${inviterName} invited you to "${workspaceName}" on MeetTask as ${roleLabel}. Log in at ${loginUrl}, open Notifications and accept the invitation.`,
  });
};
