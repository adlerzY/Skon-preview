export const IS_STAGING =
  process.env.VERCEL_ENV !== "production" &&
  (process.env.VERCEL_ENV === "preview" || process.env.APP_ENV === "staging");
