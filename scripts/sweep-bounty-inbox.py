"""
Bounty inbox sweeper — labels, marks read, and archives all GitHub notification
emails related to bounty activity.  Reuses Greenleaf's token.json so no extra
auth setup is needed.

Usage:
    python scripts/sweep-bounty-inbox.py

Run this at the start of every pipeline session to keep the inbox clean.
"""

import sys
from pathlib import Path

# ── auth (reuse Greenleaf credentials) ───────────────────────────────────────
GREENLEAF_DIR = Path(r"C:\Users\tyler\Documents\Code\Greenleaf\mcp")
TOKEN_FILE = GREENLEAF_DIR / "token.json"
CREDENTIALS_FILE = GREENLEAF_DIR / "credentials.json"

SCOPES = [
    "https://www.googleapis.com/auth/gmail.modify",
]

def get_credentials():
    from google.oauth2.credentials import Credentials
    from google.auth.transport.requests import Request
    creds = None
    if TOKEN_FILE.exists():
        creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
            with open(TOKEN_FILE, "w") as f:
                f.write(creds.to_json())
        else:
            print("ERROR: No valid token found. Run the Greenleaf MCP server first to authenticate.")
            sys.exit(1)
    return creds

# ── Gmail helpers ─────────────────────────────────────────────────────────────
def gmail_svc():
    from googleapiclient.discovery import build
    return build("gmail", "v1", credentials=get_credentials())

def find_or_create_label(svc, name: str) -> str:
    existing = svc.users().labels().list(userId="me").execute().get("labels", [])
    label_id = next((l["id"] for l in existing if l["name"] == name), None)
    if not label_id:
        created = svc.users().labels().create(userId="me", body={"name": name}).execute()
        label_id = created["id"]
    return label_id

def search_inbox(svc, query: str, max_results: int = 100) -> list[str]:
    res = svc.users().messages().list(userId="me", q=query, maxResults=max_results).execute()
    return [m["id"] for m in res.get("messages", [])]

def label_and_archive(svc, ids: list[str], label_id: str):
    for mid in ids:
        svc.users().messages().modify(
            userId="me", id=mid,
            body={"addLabelIds": [label_id], "removeLabelIds": ["INBOX", "UNREAD"]}
        ).execute()

# ── Main sweep ────────────────────────────────────────────────────────────────
QUERIES = [
    # Direct bounty keyword hits from GitHub notifications
    "in:inbox from:notifications@github.com (bounty OR reward OR prize OR payout OR opire OR algora)",
    # GitHub notification threads we're subscribed to on bounty repos
    "in:inbox from:notifications@github.com (\"bounty-plaza\" OR \"bounty-board\" OR \"opire\" OR \"algora\" OR \"frantic\")",
    # Any remaining PR/issue notifications from known bounty repos
    "in:inbox from:notifications@github.com (Roxonn OR brobot-ops OR chalkbadger OR ADT-community OR \"pulsar-contracts\" OR rencfs OR pacta)",
]

LABEL = "Bounty Pipeline"

def main():
    print("── Bounty inbox sweep ──────────────────────────────────────────")
    svc = gmail_svc()
    label_id = find_or_create_label(svc, LABEL)
    print(f"Label '{LABEL}' id={label_id}")

    all_ids: set[str] = set()
    for q in QUERIES:
        found = search_inbox(svc, q)
        new = [mid for mid in found if mid not in all_ids]
        all_ids.update(new)
        print(f"  query '{q[:70]}...' → {len(found)} found, {len(new)} new")

    if not all_ids:
        print("Inbox clean — no bounty emails found.")
        return

    print(f"\nLabeling + archiving {len(all_ids)} email(s)...")
    label_and_archive(svc, list(all_ids), label_id)
    print(f"Done. {len(all_ids)} email(s) labeled '{LABEL}' and archived.")

if __name__ == "__main__":
    main()
