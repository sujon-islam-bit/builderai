import "server-only";

import nodemailer from "nodemailer";

function appUrl() {
  return (process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function emailHtml(otp: string, verifyUrl: string, returnUrl: string) {
  return `<!doctype html>
<html>
<body style="margin:0;padding:0;background:#f6f6f6;font-family:Arial,Helvetica,sans-serif;color:#161616;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f6f6f6;padding:32px 16px;">
<tr>
<td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;">
<tr>
<td style="padding:12px 8px 36px;">
<span style="display:inline-block;width:22px;height:22px;background:#ffbcca;border-radius:6px;vertical-align:middle;"></span>
<span style="display:inline-block;margin-left:8px;font-weight:700;font-size:18px;vertical-align:middle;">BuilderAI</span>
</td>
</tr>
<tr>
<td style="padding:8px;font-size:16px;line-height:1.5;">
<p style="margin:0 0 16px;">Hi there,</p>
<p style="margin:0 0 20px;">Click the button below to verify your email:</p>
<p style="margin:0 0 28px;">
<a href="${verifyUrl}" style="display:inline-block;background:#ffbcca;color:#212121;text-decoration:none;font-weight:700;letter-spacing:0.04em;font-size:13px;padding:14px 28px;border-radius:999px;">VERIFY MY EMAIL</a>
</p>
<p style="margin:0 0 12px;">Or return to the page and enter this code:</p>
<p style="margin:0 0 20px;font-size:28px;font-weight:700;letter-spacing:0.08em;">${otp}</p>
<p style="margin:0 0 8px;"><a href="${returnUrl}" style="color:#161616;">Open the sign-in page</a></p>
<p style="margin:24px 0 0;">Thanks,<br>The BuilderAI team</p>
</td>
</tr>
<tr>
<td style="padding:48px 8px 8px;color:#8a8a8a;font-size:13px;line-height:1.5;">
BuilderAI, a visual canvas for agents<br>
© ${new Date().getFullYear()} BuilderAI
</td>
</tr>
</table>
</td>
</tr>
</table>
</body>
</html>`;
}

/**
 * How sign-in codes are delivered:
 * - "gmail": GMAIL_USER and GMAIL_APP_PASSWORD are set.
 * - "console": development without Gmail. The code is printed in the server terminal.
 * - "none": production without Gmail. Email codes are turned off.
 */
export function emailDelivery(): "gmail" | "console" | "none" {
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) return "gmail";
  return process.env.NODE_ENV === "production" ? "none" : "console";
}

/** Sends the sign-in code through Gmail (or the dev console, see `emailDelivery`). */
export async function sendOtpEmail(email: string, otp: string) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  const origin = appUrl();
  const query = `email=${encodeURIComponent(email)}&code=${encodeURIComponent(otp)}`;
  const verifyUrl = `${origin}/verify?${query}`;
  const returnUrl = `${origin}/sign-in?${query}`;

  if (!user || !pass) {
    if (emailDelivery() === "console") {
      console.info(`\n[mail] Gmail is not configured, so no email was sent.\n[mail] Code for ${email}: ${otp}\n[mail] Or open: ${verifyUrl}\n`);
      return;
    }
    throw new Error("Email is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD.");
  }

  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  await transport.sendMail({
    from: `BuilderAI <${user}>`,
    to: email,
    subject: "Verify your email for BuilderAI",
    text: 'Hi there,\n\nVerify your email: ${verifyUrl}\n\nOr enter this code: ${otp}\n\nThanks,\nThe BuilderAI team',
    html: emailHtml(otp, verifyUrl, returnUrl),
  });
}

/** A plain notification email (e.g. "your automation paused"). Same delivery
 * rules as the sign-in codes: Gmail when configured, console in dev. */
export async function sendNotificationEmail(to: string, subject: string, text: string) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    if (emailDelivery() === "console") {
      console.info(`\n[mail] Gmail is not configured, so no email was sent.\n[mail] To: ${to}\n[mail] Subject: ${subject}\n[mail] ${text}\n`);
      return;
    }
    throw new Error("Email is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD.");
  }

  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  await transport.sendMail({
    from: `BuilderAI <${user}>`,
    to,
    subject,
    text,
  });
}
