const nodemailer = require('nodemailer');
const { UserEmail } = require('../database/models');
const db = require('../database/db');

let transporter = null;

function initMailer() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    console.log('[Email] SMTP not configured — email features disabled');
    return null;
  }
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
  console.log('[Email] SMTP transporter initialized');
  return transporter;
}

async function sendTicketEmail(to, subject, htmlBody, ticketId, guildId, senderId) {
  if (!transporter) {
    transporter = initMailer();
    if (!transporter) throw new Error('Email is not configured. Set SMTP_* environment variables.');
  }

  const info = await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject: `[Nexus] ${subject}`,
    html: `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; background: #1e1f22; color: #dbdee1; padding: 24px; border-radius: 8px;">
        <div style="border-left: 4px solid #7c3aed; padding-left: 16px; margin-bottom: 20px;">
          <h2 style="color: #fff; margin: 0;">Nexus Tickets</h2>
        </div>
        ${htmlBody}
        <hr style="border: none; border-top: 1px solid #3f4147; margin: 24px 0;">
        <p style="color: #949ba4; font-size: 12px;">This email was sent via the Nexus Ticket System. Do not reply directly to this message.</p>
      </div>
    `
  });

  db.prepare(`
    INSERT INTO email_logs (ticket_id, guild_id, sender_id, recipient_email, subject, status)
    VALUES (?, ?, ?, ?, ?, 'sent')
  `).run(ticketId || null, guildId, senderId, to, subject);

  return info;
}

async function notifyUser(userId, subject, message, ticketId = null, guildId = null) {
  const record = UserEmail.get(userId);
  if (!record || !record.email) return false;
  try {
    await sendTicketEmail(record.email, subject, `<p>${message}</p>`, ticketId, guildId || '0', 'system');
    return true;
  } catch (e) {
    console.error('[Email] Failed to notify user:', e.message);
    return false;
  }
}

module.exports = { initMailer, sendTicketEmail, notifyUser };
