const nodemailer = require("nodemailer");

const keys = ["EMAIL_USER", "CLIENT_ID", "CLIENT_SECRET", "REFRESH_TOKEN"];
const transporter = keys.every(key => process.env[key])
  ? nodemailer.createTransport({
    service: "gmail",
    auth: {
      type: "OAuth2",
      user: process.env.EMAIL_USER,
      clientId: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
      refreshToken: process.env.REFRESH_TOKEN,
    },
  })
  : null;

async function sendEmail(to, subject, text) {
  if (!transporter) return;
  try {
    await transporter.sendMail({ from: process.env.EMAIL_USER, to, subject, text });
  } catch {
    console.warn("An optional email notification could not be delivered.");
  }
}

function sendRegistrationEmail(email, name) {
  return sendEmail(email, "Welcome to Ledger", `Hello ${name}, your practice ledger account is ready.`);
}

function sendTransactionEmail(email, name, amount, toAccount) {
  return sendEmail(email, "Ledger transfer complete", `Hello ${name}, your transfer (amount: ${amount}) to account ${toAccount} completed.`);
}

module.exports = { sendRegistrationEmail, sendTransactionEmail };
