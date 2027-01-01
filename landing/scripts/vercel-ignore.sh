#!/usr/bin/env bash
# Vercel Ignored Build Step:
# Exit 0 -> cancel build (nothing inside landing/ changed; saves Vercel resources)
# Exit 1 -> proceed with build (landing/ changed or first deployment)

set -u

PREV_SHA="${VERCEL_GIT_PREVIOUS_SHA:-}"
CURR_SHA="${VERCEL_GIT_COMMIT_SHA:-HEAD}"

if [ -z "$PREV_SHA" ]; then
  echo "First Vercel deployment detected — proceeding with build."
  exit 1
fi

if ! git rev-parse --verify "$PREV_SHA" >/dev/null 2>&1; then
  echo "Previous commit $PREV_SHA unavailable in shallow clone — checking HEAD^ vs HEAD."
  if git rev-parse --verify HEAD^ >/dev/null 2>&1; then
    if git diff --quiet HEAD^ HEAD -- .; then
      echo "No changes in landing/ — skipping Vercel build."
      exit 0
    fi
  fi
  echo "Changes detected in landing/ — proceeding with build."
  exit 1
fi

if git diff --quiet "$PREV_SHA" "$CURR_SHA" -- .; then
  echo "No changes in landing/ between $PREV_SHA and $CURR_SHA — skipping Vercel build."
  exit 0
fi

echo "Changes detected in landing/ — proceeding with Vercel build."
exit 1
