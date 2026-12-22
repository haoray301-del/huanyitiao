#!/bin/bash
# 把改动推上去，再让网站更新（机器人推的改动，网站不会自己更新，要叫它一声）
set -e
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A drafts img feed.json 2>/dev/null || git add -A
git diff --cached --quiet && exit 0
git commit -qm "$1"
git pull -q --rebase origin "$GITHUB_REF_NAME"
git push -q origin "HEAD:$GITHUB_REF_NAME"
curl -fsS -X POST -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" "$GITHUB_API_URL/repos/$GITHUB_REPOSITORY/pages/builds" || echo "::warning::没能叫网站更新"
