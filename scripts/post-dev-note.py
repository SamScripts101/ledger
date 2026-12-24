"""Post a developer note to the website after a push.

Runs in GitHub Actions. Reads the pushed commits, turns their messages into one
short note (title plus description) and adds it to the site's Supabase
`dev_notes` table. Put "[no note]" in a commit message to leave that commit out.

Needs two repository secrets: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
Without them it prints a reminder and exits without failing the build.
"""
import json
import os
import re
import sys
import urllib.request

TRAILER = re.compile(r"^(co-authored-by|claude-session|signed-off-by):", re.I)


def clean(message: str) -> tuple[str, str]:
    lines = [l.rstrip() for l in message.strip().splitlines() if not TRAILER.match(l.strip())]
    title = lines[0].strip() if lines else "Update"
    body = "\n".join(lines[1:]).strip()
    return title, body


def main() -> None:
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    app = os.environ.get("APP_NAME", "Update")
    if not url or not key:
        print("Skipping the developer note: add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY as repository secrets.")
        return

    with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as f:
        event = json.load(f)
    commits = [c for c in event.get("commits", []) if "[no note]" not in c.get("message", "").lower()]
    if not commits:
        print("No commits to note.")
        return

    items = [clean(c["message"]) for c in commits]
    if len(items) == 1:
        title = f"{app}: {items[0][0]}"
        body = items[0][1] or items[0][0]
    else:
        title = f"{app}: {len(items)} updates"
        body = "\n\n".join(f"{t}\n{b}".strip() for t, b in items)

    note = {"title": title[:120], "body": body[:2000], "image_urls": [], "author_email": "Posted automatically from GitHub"}
    req = urllib.request.Request(
        f"{url}/rest/v1/dev_notes",
        data=json.dumps(note).encode("utf-8"),
        method="POST",
        headers={
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            print(f"Posted developer note ({res.status}): {title}")
    except urllib.error.HTTPError as e:
        # Report it, but never block a deploy over a note.
        print(f"Could not post the developer note: {e.code} {e.read().decode('utf-8', 'replace')[:300]}", file=sys.stderr)


if __name__ == "__main__":
    main()
