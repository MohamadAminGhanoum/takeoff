import type { Session } from "next-auth";

export function actorOf(session: Session) {
  return {
    id: session.user.id,
    slackId: session.user.slack_id,
    email: session.user.email ?? undefined,
    name: session.user.name ?? session.user.id,
  };
}
