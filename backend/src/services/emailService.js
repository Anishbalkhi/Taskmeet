import nodemailer from 'nodemailer';

// Brevo SMTP relay. Login and key come from Brevo > Settings > SMTP & API > SMTP.
const SMTP_HOST = process.env.BREVO_SMTP_HOST || 'smtp-relay.brevo.com';
const SMTP_PORT = Number(process.env.BREVO_SMTP_PORT || 587);

// Must be a sender verified in Brevo (Senders, Domains & Dedicated IPs > Senders)
const FROM = {
  address: process.env.EMAIL_FROM_ADDRESS,
  name: process.env.EMAIL_FROM_NAME || 'MeetTask',
};

const missing = ['BREVO_SMTP_LOGIN', 'BREVO_SMTP_KEY', 'EMAIL_FROM_ADDRESS'].filter((k) => !process.env[k]);
if (missing.length) console.error(`Missing ${missing.join(', ')} — emails will not be sent`);

let transporter = null;

const sendEmail = async ({ to, subject, html, text }) => {
  if (missing.length) throw new Error(`Email is not configured: set ${missing.join(', ')}`);

  transporter ||= nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465, // 587 upgrades to TLS via STARTTLS
    auth: { user: process.env.BREVO_SMTP_LOGIN, pass: process.env.BREVO_SMTP_KEY },
    // Fail fast when the mail server cannot be reached instead of hanging for minutes
    connectionTimeout: 7000,
    greetingTimeout: 7000,
    socketTimeout: 15000,
  });

  return transporter.sendMail({ from: FROM, to, subject, html, text });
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
          <strong>${inviterName}</strong> invited you to join
          <strong>"${workspaceName}"</strong> on MeetTask as a <strong>${roleLabel}</strong>.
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
