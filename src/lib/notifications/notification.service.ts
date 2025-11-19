import nodemailer from "nodemailer";

interface SmsPayload {
  to: string;
  message: string;
}

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
}

export class NotificationService {
  private transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER
      ? {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        }
      : undefined,
  });

  async sendEmail(payload: EmailPayload) {
    if (!process.env.SMTP_HOST) {
      // eslint-disable-next-line no-console
      console.log(
        `[Email mock] To: ${payload.to} | Subject: ${payload.subject} | Body: ${payload.html}`
      );
      return;
    }

    await this.transporter.sendMail({
      from: process.env.SMTP_FROM ?? "no-reply@nayavyapar.com",
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
    });
  }

  async sendSms(payload: SmsPayload) {
    const smsApi = process.env.SMS_GATEWAY_API;
    const smsKey = process.env.SMS_GATEWAY_KEY;

    if (!smsApi || !smsKey) {
      // eslint-disable-next-line no-console
      console.log(`[SMS mock] To: ${payload.to} | Message: ${payload.message}`);
      return;
    }

    await fetch(smsApi, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${smsKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  }
}

