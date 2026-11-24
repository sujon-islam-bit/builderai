import "server-only";

import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { graphToJson } from "@/lib/agents/data";
import { getTemplate } from "@/lib/agents/templates";
import { getAdminSettings, getAdminSettingsCached } from "@/lib/admin/settings";
import { emailDelivery, sendOtpEmail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";

/** GitHub sign-in is enabled only when both OAuth credentials are configured. */
export const githubEnabled = Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
/** Google sign-in is enabled only when both OAuth credentials are configured. */
export const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const SEND_CODE_PATH = "/email-otp/send-verification-otp";

/**
 * Better Auth sends the code inside a try/catch and still answers "success",
 * so a failed email would leave the user waiting for a code that never comes.
 * We remember the failure here and turn it into an error in the `after` hook.
 */
const failedCodeEmails = new Map<string, string>();

export const auth = betterAuth({
  appName: "BuilderAI",
  database: prismaAdapter(prisma, { provider: "postgresql" }),

  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    // Accounts are created through a verified email code (or Google/GitHub).
    // Passwords are added afterwards on /welcome, so the raw sign-up endpoint
    // stays closed: it would let anyone register any address without proving it.
    disableSignUp: true,
  },

  socialProviders: {
    ...(githubEnabled
      ? {
          github: {
            clientId: process.env.GITHUB_CLIENT_ID as string,
            clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
          },
        }
      : {}),
    ...(googleEnabled
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID as string,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          },
        }
      : {}),
  },

  session: {
    // Cache the session in a signed cookie for 5 minutes so most requests
    // don't need a database round-trip to authenticate.
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === SEND_CODE_PATH && emailDelivery() === "none") {
        throw new APIError("BAD_REQUEST", {
          message: "Email codes are not set up on this server yet. Sign in with a password, Google or GitHub.",
        });
      }
      // Admin panel: the owner can switch email-code sign-in off.
      if (ctx.path === SEND_CODE_PATH) {
        const emailOn = await getAdminSettings()
          .then((s) => s.emailSignIn)
          .catch(() => true);
        if (!emailOn) {
          throw new APIError("FORBIDDEN", {
            message: "Email sign-in is switched off right now. Use a password or a provider button.",
          });
        }
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== SEND_CODE_PATH) return;
      const email = typeof ctx.body?.email === "string" ? ctx.body.email.toLowerCase() : "";
      const failure = failedCodeEmails.get(email);
      if (!failure) return;
      failedCodeEmails.delete(email);
      throw new APIError("BAD_GATEWAY", {
        message: "We couldn't send the code. Check the address and try again in a minute.",
      });
    }),
  },

  databaseHooks: {
    user: {
      create: {
        // Admin panel gates: closed signups and disposable-email blocking.
        before: async (user) => {
          try {
            const settings = await getAdminSettings();
            if (!settings.openSignups) {
              throw new APIError("FORBIDDEN", { message: "Signups are closed right now." });
            }
            if (settings.abuse.blockDisposableEmails) {
              const domain = (user.email ?? "").split("@")[1]?.toLowerCase() ?? "";
              const DISPOSABLE = [
                "mailinator.com", "guerrillamail.com", "tempmail.com", "10minutemail.com",
                "yopmail.com", "throwawaymail.com", "getnada.com", "maildrop.cc",
                "temp-mail.org", "fakeinbox.com",
              ];
              if (DISPOSABLE.includes(domain)) {
                throw new APIError("BAD_REQUEST", {
                  message: "Please use a regular email address, not a disposable one.",
                });
              }
            }
          } catch (error) {
            if (error instanceof APIError) throw error;
            // Settings unavailable: allow the signup (fail open).
          }
        },
        // Easy first-agent creation: every new account starts with a ready-to-chat agent.
        after: async (user) => {
          await prisma.user.update({ where: { id: user.id }, data: { plan: "free" } }).catch(() => undefined);
          const template = getTemplate("general-chat");
          if (!template) return;
          await prisma.agent
            .create({
              data: {
                userId: user.id,
                name: "My First Agent",
                description: "A friendly assistant with memory. Open it and say hi!",
                templateId: template.id,
                graph: graphToJson(template.build()),
              },
            })
            .catch((error) => console.error(error));
        },
      },
    },
  },

  // nextCookies must stay last so it can set cookies from server actions.
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      async sendVerificationOTP({ email, otp }) {
        const key = email.toLowerCase();
        failedCodeEmails.delete(key);
        try {
          await sendOtpEmail(email, otp);
        } catch (error) {
          failedCodeEmails.set(key, error instanceof Error ? error.message : "Email failed");
          throw error; // Better Auth logs it; the 'after' hook tells the user.
        }
      },
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
