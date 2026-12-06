# Slack, reviews and Unified Help

## Review systems

Takeoff reviews projects from two places at once.

| Source | Where it lives | Needs |
| --- | --- | --- |
| Sidekick | the Sidekick backend | `SIDEKICK_SECRET`, a connected repo |
| Native | Redis (`takeoff:native:*`) | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` |

`lib/review/source.ts` loads both. If Sidekick is down, the reviewer queue, the org dash and the admin console keep working
with native projects, and a banner says Sidekick is offline. New participant submissions are always stored natively.

Native rules:

- One vote per reviewer per submission. You can't review your own project.
- A ship is decided when one side reaches `reviewsRequired` votes (setting, 1 to 3, default 1). With 2, a 1-1 split waits for a third reviewer.
- Rejecting needs written feedback. The author sees it once the ship is decided and can ship again.
- Org can override a stuck ship from `/dashboard/admin`.

## Reviewer applications

Anyone signed in can apply at `/dashboard/apply` (switch it off in Settings or the admin console). Org decides in
**Org > Applications**. Accepting adds the person to the reviewer list and DMs them. Declining needs a note, and they can
reapply after a week.

## Slack

Slack calls go through `lib/slack.ts`: 8 second timeout, retries on rate limits and server errors (posts are not retried after a
timeout, to avoid double posting), Block Kit helpers, thread replies, message edits and a delivery log shown in Org > Messages and the admin console.

What gets sent (`lib/slack-notify.ts`):

- New submission to the review channel, with an **Open review** button and a **Claim** button.
- Votes and the final decision as thread replies; the original message is edited to show the result and loses its buttons.
- A DM to the author with feedback; an approval post in the shipped channel.
- Reviewer applications and their results.
- A queue digest (Org > Messages > Post queue digest, or `/takeoff queue`).

### Turning on `/takeoff` and the Claim button

Both need the **review** bot's Slack app and `SLACK_SIGNING_SECRET` (Basic Information > Signing Secret).

```json
{
  "features": {
    "bot_user": { "display_name": "Takeoff Review", "always_online": false },
    "slash_commands": [
      {
        "command": "/takeoff",
        "url": "https://YOUR-SITE/api/slack/commands",
        "description": "Review queue",
        "usage_hint": "queue | mine | help",
        "should_escape": false
      }
    ]
  },
  "oauth_config": {
    "scopes": { "bot": ["chat:write", "commands", "im:write", "users:read", "users:read.email"] }
  },
  "settings": {
    "interactivity": { "is_enabled": true, "request_url": "https://YOUR-SITE/api/slack/interactions" },
    "org_deploy_enabled": false,
    "socket_mode_enabled": false,
    "token_rotation_enabled": false
  }
}
```

Requests are rejected unless the signature checks out. Only people on the reviewer list (matched by Slack ID) can use the command or claim.
Approving always happens on the site, never from a Slack button.

## Unified Help

Set `UNIFIED_HELP_URL` (for example `https://unified.help.hackclub.com`). The reviewer page then links to the author's help history and a
ticket search, the Org Support tab links to the dashboard, and Slack submission posts include a help history link. These are deep links only, because
Unified Help's API needs a login session.

## Environment variables added

| Variable | Used for |
| --- | --- |
| `SLACK_SIGNING_SECRET` | verifying `/takeoff` and button clicks |
| `NEXT_PUBLIC_SITE_URL` | links inside Slack messages (falls back to `AUTH_URL`, then `https://takeoff.vercel.app`) |
| `UNIFIED_HELP_URL` | Unified Help deep links |
