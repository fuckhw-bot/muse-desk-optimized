#!/bin/sh
# Regression guard: Android vector drawables must use android:pathData.
# A plain d="..." attribute (SVG syntax) renders as an invisible icon.
set -e
cd "$(dirname "$0")"
fail=0
for f in app/src/main/res/drawable/ic_*.xml; do
  if grep -q ' d="' "$f"; then echo "BAD d= attribute: $f"; fail=1; fi
  if grep -q '<path' "$f" && ! grep -q 'android:pathData' "$f"; then
    echo "MISSING android:pathData: $f"; fail=1
  fi
done
[ "$fail" = 0 ] && echo "icon check OK"
exit $fail
