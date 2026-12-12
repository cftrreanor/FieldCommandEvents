#!/bin/bash
# Vercel's "Ignored Build Step": exit 0 skips the build, exit 1 builds.
# Skip only when nothing but docs, notes, or screenshots changed.
#   main: compare with the last deployed commit (or the one before).
#   other branches (previews): compare with where the branch left main, so a
#   preview is rebuilt whenever the branch has any code change, even if the
#   latest push was only notes. If main can't be fetched, build.
paths=(. ':(exclude)docs' ':(exclude)*.md' ':(exclude).claude')
if [ "$VERCEL_GIT_COMMIT_REF" = "main" ]; then
  base="${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}"
else
  git fetch -q --deepen=200 2>/dev/null
  git fetch -q --depth=200 origin +main:refs/remotes/origin/main 2>/dev/null || exit 1
  base=$(git merge-base HEAD origin/main 2>/dev/null) || exit 1
fi
[ -n "$base" ] || exit 1
git diff --quiet "$base" HEAD -- "${paths[@]}" && exit 0 || exit 1
