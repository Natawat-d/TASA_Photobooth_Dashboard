import nodemailer from "nodemailer";

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (transporter) return transporter;
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    throw new Error("GMAIL_USER and GMAIL_APP_PASSWORD must be set");
  }
  transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });
  return transporter;
}

export type SendEmailInput = {
  to: string[];
  subject: string;
  body: string;
};

export async function sendEmail({ to, subject, body }: SendEmailInput): Promise<void> {
  const from = process.env.GMAIL_USER;
  const tx = getTransporter();
  await tx.sendMail({
    from: `TASA Snap Studio <${from}>`,
    to: to.join(", "),
    subject,
    text: body,
  });
}
