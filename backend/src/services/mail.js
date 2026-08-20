const env = require('../config/env');

function sendEmail({ to, subject, text }) {
  console.log(`[mail] to=${to} subject=${subject}\n${text}\n`);
}

function sendVerifyEmail(user, token) {
  const url = `${env.appBaseUrl}/verify-email?token=${encodeURIComponent(token)}`;
  sendEmail({
    to: user.email,
    subject: 'Verify your email',
    text: `Confirm your account: ${url}`,
  });
  return url;
}

module.exports = { sendEmail, sendVerifyEmail };
