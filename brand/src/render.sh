#!/bin/zsh
# Renders the PDF, the social card and the PNG icons with headless Chromium. Run after build_logos.py and build.py.
set -e
HERE=${0:A:h}; BRAND=${HERE:h}
CH="$HOME/Library/Caches/ms-playwright/chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell"
TMP=$(mktemp -d)
run() { "$CH" --disable-gpu --hide-scrollbars --allow-file-access-from-files --user-data-dir=$TMP/p --virtual-time-budget=3000 "$@" >/dev/null 2>&1; }
NAME=$(ls $BRAND/*-brand-guide.html | head -1); NAME=${NAME:t:r}; SLUG=${NAME%-brand-guide}

run --no-pdf-header-footer --print-to-pdf=$BRAND/$NAME.pdf "file://$BRAND/$NAME.html"
run --force-device-scale-factor=1 --window-size=1200,630 --screenshot=$BRAND/og-image.png "file://$HERE/og.html"
png() { # svg, size, out
  print "<body style='margin:0;background:transparent'><img src='file://$1' style='display:block;width:$2px;height:$2px'>" > $TMP/i.html
  run --force-device-scale-factor=1 --default-background-color=00000000 --window-size=$2,$2 --screenshot=$3 "file://$TMP/i.html"
}
png $BRAND/logo/$SLUG-app-icon.svg 512 $BRAND/logo/$SLUG-app-icon-512.png
png $BRAND/logo/$SLUG-app-icon-square.svg 180 $BRAND/logo/$SLUG-app-icon-180.png
png $BRAND/logo/favicon.svg 32 $BRAND/logo/favicon-32.png
rm -rf $TMP
ls -la $BRAND/*.pdf $BRAND/og-image.png $BRAND/logo/*.png
