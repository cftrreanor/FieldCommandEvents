#!/bin/bash
# Vercel's "Ignored Build Step": exit 0 skips the build, exit 1 builds.
# Skip only when nothing but docs, notes, or screenshots changed. Anything else, or any doubt, builds.
#
# Works without the network: Vercel's build machine has a shallow copy of the repo (the last few commits) and can't
# fetch from GitHub, so the comparison point has to be in that copy. (The first version fetched main, which failed
# there, so every notes-only PR built anyway; owner, 2026-12-13.)
#   main: compare with the last deployed commit when it's in the copy, else with the commit before this merge.
#   other branches (previews): compare with where the branch left main: the newest "Merge pull request #…" commit
#   on the branch's own line, the way main's history looks here (the owner merges PRs on GitHub). A preview is
#   rebuilt whenever the branch has any code change, even if the latest push was only notes.
paths=(. ':(exclude)docs' ':(exclude)*.md' ':(exclude).claude')
has() { [ -n "$1" ] && git cat-file -e "$1^{commit}" 2>/dev/null; }

# A Redeploy (same commit as the last deploy) always builds: it's how a changed setting, like a password, reaches the
# site. Without this it looked like "nothing changed", and Vercel cancelled it (owner, 2026-12-20).
[ -n "$VERCEL_GIT_COMMIT_SHA" ] && [ "$VERCEL_GIT_PREVIOUS_SHA" = "$VERCEL_GIT_COMMIT_SHA" ] && exit 1

if [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then
  base=""
  if has "$VERCEL_GIT_PREVIOUS_SHA" && git merge-base --is-ancestor "$VERCEL_GIT_PREVIOUS_SHA" HEAD 2>/dev/null; then
    base="$VERCEL_GIT_PREVIOUS_SHA"
  elif has "HEAD^"; then
    base="HEAD^"
  fi
else
  base=$(git log --first-parent --format=%H --grep='^Merge pull request #' HEAD^ 2>/dev/null | head -n 1)
fi

has "$base" || exit 1
git diff --quiet "$base" HEAD -- "${paths[@]}" && exit 0 || exit 1
