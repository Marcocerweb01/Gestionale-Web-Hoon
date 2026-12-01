export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NODE_ENV === "production" &&
    process.env.RAILWAY_ENVIRONMENT_NAME === "production"
  ) {
    const { avviaCronChiusure } = await import("./lib/cron-report-chiusure");
    avviaCronChiusure();
  }
}
