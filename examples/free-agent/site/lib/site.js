const defaultOrigin = "https://next-ai-ready-agent.vercel.app";
export const siteUrl = new URL(
  process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : defaultOrigin),
).origin;
