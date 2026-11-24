import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Better Auth handles every /api/auth/* request (sign-in, sign-up, OAuth callbacks, sessions).
export const { GET, POST } = toNextJsHandler(auth);
