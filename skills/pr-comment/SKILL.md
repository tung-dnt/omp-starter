---
name: pr-comment
description: Review a pull request through the Git host's API and post inline review comments and one-click fix suggestions in the house tone (short, direct, business-domain wording). Use when the user asks to comment on, review, or leave suggestions on a PR/MR by number or URL.
disable-model-invocation: true
---

# PR comment

Review a PR remotely and leave inline comments. Everything goes through the host API: never check out the PR branch or touch the user's working tree.

## 1. Resolve the PR

- Input: PR URL, or a number (repo = current directory's `origin`).
- Host from the URL / `git remote get-url origin`:
  - `github.com` → `gh`. For `blinxsolutions/*` repos use `gh-blinx` in place of `gh` in every command below: it supplies the work account's token. Never put `gh auth token` in a command line, because the shell display logs the expanded token.
  - GitLab → `glab api` (see section 6).
- Load the PR:
  ```sh
  gh pr view <N> -R <owner>/<repo> --json number,title,body,author,baseRefName,headRefName,headRefOid,files,url
  gh pr diff <N> -R <owner>/<repo>
  ```
- Linked ticket key in title/branch (e.g. `PAC2-1234`) → read the ticket for intent and acceptance criteria if a Jira tool is available. Comments judge the change against what the ticket asks for.
- Need more context than the diff? Read the file at the head commit, not locally:
  `gh api "repos/<owner>/<repo>/contents/<path>?ref=<headRefOid>" -H "Accept: application/vnd.github.raw"`
- Existing review threads, to avoid repeating them:
  `gh api "repos/<owner>/<repo>/pulls/<N>/comments" --paginate -q '.[] | {path, line, body: .body[0:120]}'`

## 2. Find what is worth a comment

Comment only on things that change behaviour or carry real risk:

- Wrong business outcome: wrong patient/org/case gets data, wrong status, booking or prescription state left inconsistent, a rule from the ticket not enforced.
- Data safety: missing org scoping or permission check, PII/patient data leaking into logs, responses or URLs.
- Failure handling: a failure that silently drops a write, double-writes, or leaves the user stuck.
- Missing or wrong tests for the new behaviour.
- Clear simplification with the same behaviour.

Skip: style a linter catches, personal taste, naming bikesheds, anything already raised in an open thread. No praise comments, no "nit" spam. If nothing matters, say so and post nothing.

## 3. Write each comment in the house tone

- 1–2 sentences. Lead with the business impact, then the ask.
- Business-domain language: say what happens to the clinician, patient, case, booking, org, report. Name code only when needed to locate the fix.
- No trace, no "I noticed that…", no restating the diff, no hedging, no emojis.
- Severity prefix only when it blocks merge: `Blocker:`. Everything else has no prefix.
- When the fix is local to the commented lines, attach a suggestion so it is one click to apply. Otherwise state the fix in one line.

Examples:

> Blocker: a clinician from another org can close this case: the update isn't scoped to their organisation.
> ```suggestion
>   .where({ id: caseId, bx_organisation_uuid: orgId })
> ```

> Cancelling here leaves the slot booked, so the patient can't rebook. Free the slot in the same transaction.

> Patient NHS number goes into the error log. Log the case id instead.

> No test for the "already booked" path, the one this ticket is about.

Suggestion block rules (GitHub): the content replaces the exact commented line range; keep the original indentation; one suggestion per comment; multi-line suggestions need `start_line` + `line` covering every replaced line.

## 4. Approval gate (required)

Show the drafts as a compact table: `file:line | comment (first ~80 chars) | suggestion?`. Then call `ask` with options:

- "Post all": post as one review.
- "Post selected": follow-up `ask` with `multi: true` listing each comment.
- "Revise": take the user's edits, show the table again.
- "Cancel": post nothing.

Never post without an explicit choice in this session.

## 5. Post (GitHub)

One review, `event: "COMMENT"` (never `APPROVE` / `REQUEST_CHANGES` unless the user asks). Lines must be inside the diff hunks on the `RIGHT` (new) side; move a comment to the nearest changed line or into the review body if it isn't.

```sh
cat > /tmp/pr-review.json <<'JSON'
{
  "commit_id": "<headRefOid>",
  "event": "COMMENT",
  "body": "",
  "comments": [
    { "path": "src/x.ts", "line": 42, "side": "RIGHT", "body": "..." },
    { "path": "src/y.ts", "start_line": 10, "line": 12, "side": "RIGHT", "start_side": "RIGHT", "body": "...\n```suggestion\n...\n```" }
  ]
}
JSON
gh api -X POST "repos/<owner>/<repo>/pulls/<N>/reviews" --input /tmp/pr-review.json -q .html_url
rm /tmp/pr-review.json
```

Write the JSON with the `write` tool when bodies contain quotes or backticks. A 422 "line must be part of the diff" means a line is outside a hunk: fix that comment and resend the whole review. Report the review URL.

## 6. GitLab

- MR: `glab api "projects/<url-encoded path>/merge_requests/<iid>"`; take `diff_refs.{base_sha,start_sha,head_sha}`.
- Diff: `glab api "projects/<id>/merge_requests/<iid>/changes"`.
- One inline comment per call:
  `glab api -X POST "projects/<id>/merge_requests/<iid>/discussions" -f body=... -f position[position_type]=text -f position[base_sha]=... -f position[start_sha]=... -f position[head_sha]=... -f position[new_path]=<path> -f position[new_line]=<line>`
- Suggestions use ```` ```suggestion:-0+0 ```` (lines above/below the commented one).
