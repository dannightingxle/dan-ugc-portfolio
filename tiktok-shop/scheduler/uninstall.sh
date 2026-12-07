#!/bin/zsh
# Removes the TikTok Shop jobs from the Mac's scheduler.
for L in uk.dansdailydeals.nightly uk.dansdailydeals.report uk.dansdailydeals.flash; do
  launchctl bootout "gui/$(id -u)/$L" 2>/dev/null || true
  rm -f "$HOME/Library/LaunchAgents/$L.plist"
  echo "Removed $L"
done
