/**
 * Links into a Unified Help instance (github.com/Bobert3D/unified-help).
 * Set UNIFIED_HELP_URL, for example https://unified.help.hackclub.com. When it is unset
 * every helper returns null and the UI simply hides the link.
 *
 * Unified Help only exposes session-protected pages, so these are deep links, not API calls.
 */
export function unifiedHelpBase(): string | null {
  const raw = process.env.UNIFIED_HELP_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && u.hostname === "localhost")) return null;
    return u.origin;
  } catch {
    return null;
  }
}

export const unifiedHelpConfigured = () => unifiedHelpBase() !== null;

const join = (path: string) => {
  const base = unifiedHelpBase();
  return base ? `${base}${path}` : null;
};

/** Home page of the instance. */
export const helpHome = () => join("/");

/** Everything one Slack user has asked or answered. */
export const helpProfileUrl = (slackId: string) =>
  /^[UW][A-Z0-9]{6,}$/i.test(slackId) ? join(`/profile/${encodeURIComponent(slackId.toUpperCase())}`) : null;

/** A ticket by the Slack message timestamp, e.g. 1700000000.123456. */
export const helpTicketUrl = (messageTs: string) =>
  /^\d{9,11}\.\d{1,6}$/.test(messageTs) ? join(`/t/${encodeURIComponent(messageTs)}`) : null;

/** A program's ticket page. */
export const helpProgramUrl = (programId: string) => join(`/programs/${encodeURIComponent(programId)}`);

/** Search across every program's tickets. */
export const helpSearchUrl = (query: string) => join(`/search?searchTerm=${encodeURIComponent(query.slice(0, 200))}`);
