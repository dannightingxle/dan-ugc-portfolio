#!/bin/zsh
# Removes the TikTok Shop jobs from the Mac's scheduler. scheduler/uninstall.sh <account> removes that account's only.
P="uk.dansdailydeals${1:+.$1}"
for L in $P.nightly $P.cover $P.report $P.flash; do
  launchctl bootout "gui/$(id -u)/$L" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$L.plist"
  echo "Removed $L"
done
