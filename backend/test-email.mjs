// Sends one test email through Brevo SMTP using the settings in .env.
// Usage: node test-email.mjs you@example.com
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

const to = process.argv[2];
const port = Number(process.env.BREVO_SMTP_PORT || 587);
const from = { address: process.env.EMAIL_FROM_ADDRESS, name: process.env.EMAIL_FROM_NAME || 'MeetTask' };

if (!to) {
  console.error('Usage: node test-email.mjs <recipient-email>');
  process.exit(1);
}
const missing = ['BREVO_SMTP_LOGIN', 'BREVO_SMTP_KEY', 'EMAIL_FROM_ADDRESS'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing in .env: ${missing.join(', ')}`);
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: process.env.BREVO_SMTP_HOST || 'smtp-relay.brevo.com',
  port,
  secure: port === 465,
  auth: { user: process.env.BREVO_SMTP_LOGIN, pass: process.env.BREVO_SMTP_KEY },
});

try {
  await transporter.verify();
  console.log('SMTP login OK');
  console.log(`Sending test email from ${from.name} <${from.address}> to ${to} ...`);
  const info = await transporter.sendMail({
    from,
    to,
    subject: `MeetTask email test - ${new Date().toISOString()}`,
    text: `Email service is working! Sent at: ${new Date().toLocaleString()}`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px">
        <h2 style="color:#6366f1;margin-top:0">Email service working</h2>
        <p style="color:#374151">MeetTask can send email through Brevo.</p>
        <p style="color:#6b7280;font-size:14px">Sent from <strong>${from.address}</strong> at ${new Date().toISOString()}</p>
      </div>
    `,
  });
  console.log('\nSUCCESS — message id:', info.messageId);
} catch (err) {
  console.error('\nFAILED:', err.responseCode || '', err.response || err.message);
  process.exit(1);
}
