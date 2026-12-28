/** Playwright uses the locally installed browser selected for these checks. */
export function browserChannel(value = process.env.BROWSER_CHANNEL) {
  return value?.trim() || "msedge";
}
