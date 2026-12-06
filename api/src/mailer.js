import nodemailer from 'nodemailer'

function getSmtpConfig() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, MODERATION_ALERT_TO } = process.env
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS || !SMTP_FROM || !MODERATION_ALERT_TO) {
    return null
  }

  const port = Number(SMTP_PORT)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT must be a valid TCP port.')
  }

  return {
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    from: SMTP_FROM,
    to: MODERATION_ALERT_TO,
  }
}

export async function sendSecurityReportAlert(report) {
  const config = getSmtpConfig()
  if (!config) return { sent: false, reason: 'SMTP is not configured.' }

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.auth,
  })

  await transporter.sendMail({
    from: config.from,
    to: config.to,
    subject: `Golast security report: ${report.category}`,
    text: [
      'A user-submitted security report was received.',
      `Username: ${report.username}`,
      `Category: ${report.category}`,
      `Details: ${report.details}`,
      `UTC timestamp: ${report.timestamp}`,
      '',
      'This report is for moderator review and does not automatically ban an account.',
    ].join('\n'),
  })

  return { sent: true }
}
