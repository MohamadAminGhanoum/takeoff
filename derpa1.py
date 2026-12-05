import json
import os
from slack_bolt import App
from slack_bolt.adapter.socket_mode import SocketModeHandler
from .env.local import BOT_TOKEN, APP_TOKEN

TICKETS_CHANNEL_ID = "C0CFFU03QMD"
HELP_CHANNEL_ID = "C0BALU3A3TR"

app = App(token=BOT_TOKEN)
COUNTS_FILE = "ticket_counts.json"

def load_counts():
    if os.path.exists(COUNTS_FILE):
        with open(COUNTS_FILE, "r") as f:
            return json.load(f)
    return {}

def save_counts(counts):
    with open(COUNTS_FILE, "w") as f:
        json.dump(counts, f)

@app.event("message")
def handle_help_messages(event, client):
    if event.get("channel") != HELP_CHANNEL_ID:
        return
    if event.get("bot_id") or event.get("subtype"):
        return
    if event.get("thread_ts"):
        return

    user_id = event["user"]
    issue_text = event.get("text", "").strip()
    help_thread_ts = event["ts"]

    if not issue_text:
        return
    
    counts = load_counts()
    counts[user_id] = counts.get(user_id, 0) + 1
    save_counts(counts)

    sorted_counts = sorted(counts.items(), key=lambda x: x[1], reverse=True)
    leaderboard = "\n".join([f"• <@{uid}>: *{count}* ticket(s)" for uid, count in sorted_counts])

    client.chat_postMessage(
        channel=TICKETS_CHANNEL_ID,
        text=f"New ticket from <@{user_id}>: {issue_text}",
        blocks=[
            {
                "type": "section",
                "text": {
                    "type": "mrkdwn",
                    "text": f"✈️ *New #takeoff Ticket from <@{user_id}>*\n> {issue_text}"
                }
            },
            {
                "type": "section",
                "text": {
                    "type": "mrkdwn",
                    "text": f"📊 *Tickets Per Person:*\n{leaderboard}"
                }
            },
            {
                "type": "actions",
                "elements": [
                    {
                        "type": "button",
                        "text": {
                            "type": "plain_text",
                            "text": "✅ Resolve"
                        },
                        "style": "primary",
                        "value": f"{user_id}|{help_thread_ts}|{issue_text}",
                        "action_id": "resolve_ticket_btn"
                    }
                ]
            }
        ]
    )
    client.chat_postMessage(
        channel=HELP_CHANNEL_ID,
        thread_ts=help_thread_ts,
        text=f"yo <@{user_id}>, got ur ticket! 🛫 chill for a sec, someone from the #takeoff crew will pull up and help u soon."
    )

@app.action("resolve_ticket_btn")
def handle_resolve_button(ack, body, client):
    ack()
    resolver_id = body["user"]["id"]
    tickets_channel_id = body["channel"]["id"]
    ticket_msg_ts = body["message"]["ts"]

    raw_value = body["actions"][0]["value"]
    requester_id, help_thread_ts, issue_text = raw_value.split("|", 2)

    client.chat_update(
        channel=tickets_channel_id,
        ts=ticket_msg_ts,
        text=f"Ticket from <@{requester_id}> resolved by <@{resolver_id}>",
        blocks=[
            {
                "type": "section",
                "text": {
                    "type": "mrkdwn",
                    "text": f"✈️ *#takeoff Ticket from <@{requester_id}>*\n> {issue_text}"
                }
            },
            {
                "type": "context",
                "elements": [
                    {
                        "type": "mrkdwn",
                        "text": f"✅ *Resolved by <@{resolver_id}>*"
                    }
                ]
            }
        ]
    )
    client.chat_postMessage(
        channel=HELP_CHANNEL_ID,
        thread_ts=help_thread_ts,
        text=f"✅ yo <@{requester_id}>, this ticket has been marked as resolved by <@{resolver_id}>! safe flights 🚀"
    )

if __name__ == "__main__":
    print("🛫 CO-PILOT is listening to #help!")
    SocketModeHandler(app, APP_TOKEN).start()