const path = require("node:path");
const { z } = require("zod");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default("60m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),
  EXTRA_ORIGINS: z.string().optional().default(""),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(""),
  CLOUDINARY_API_KEY: z.string().optional().default(""),
  CLOUDINARY_API_SECRET: z.string().optional().default(""),
  GOOGLE_WEB_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_CLIENT_ID: z.string().optional().default(""),
  GOOGLE_ANDROID_CLIENT_ID: z.string().optional().default(""),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${details}`);
}

const env = parsed.data;

env.isProd = env.NODE_ENV === "production";
env.isTest = env.NODE_ENV === "test";
env.origins = [env.FRONTEND_URL, ...env.EXTRA_ORIGINS.split(",")]
  .map((origin) => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

// The frontend proxies /api/v1 server-side but forwards the browser's Origin
// header. In development the app is often opened through 127.0.0.1 or a LAN
// address (for example from a phone), so accept those local origins too. This
// only applies outside production; deployed origins still come from
// FRONTEND_URL and EXTRA_ORIGINS.
function isLocalDevOrigin(origin) {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname === "0.0.0.0" ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
    );
  } catch {
    return false;
  }
}

env.isAllowedOrigin = (origin) => {
  if (!origin) return false;
  if (env.origins.includes(origin)) return true;
  return !env.isProd && isLocalDevOrigin(origin);
};
env.cloudinaryEnabled = Boolean(
  env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
);
if (!env.GOOGLE_WEB_CLIENT_ID && env.GOOGLE_CLIENT_ID) env.GOOGLE_WEB_CLIENT_ID = env.GOOGLE_CLIENT_ID;
// Accept every configured Google audience: the web client used by the website,
// the Android "server" web client used by Credential Manager, and any legacy
// Android client ID. Deduplicate so a shared value is checked once.
env.googleClientIds = [
  env.GOOGLE_WEB_CLIENT_ID,
  env.GOOGLE_CLIENT_ID,
  env.GOOGLE_ANDROID_CLIENT_ID,
]
  .map((id) => id?.trim())
  .filter(Boolean);
env.googleClientIds = [...new Set(env.googleClientIds)];

module.exports = env;
