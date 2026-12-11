#!/bin/zsh
# Sets up the Mac's scheduler (launchd) for the TikTok Shop tool:
#   - every night at 02:30:   node tiktok-shop/shop.mjs nightly  (prices, slides, that day's plan, schedules it -
#                             overnight so the tool's Chrome isn't popping up while Dan's using the Mac)
#   - Monday at 07:45:        node tiktok-shop/shop.mjs report --email
#   - 09:05, 11:05, 13:35, 16:05, 18:35, 20:35: node tiktok-shop/shop.mjs flash --go  (price posts, only on config.json flash.days; does nothing otherwise)
# If the Mac is asleep at those times, macOS runs the job when it wakes.
# Logs: tiktok-shop/out/logs/. Run again to update; scheduler/uninstall.sh removes both.
set -e
SHOP="$(cd "$(dirname "$0")/.." && pwd)"
REPO="$(cd "$SHOP/.." && pwd)"
NODE="$(command -v node)"
[ -n "$NODE" ] || { echo "node isn't on your PATH"; exit 1; }
AGENTS="$HOME/Library/LaunchAgents"
mkdir -p "$AGENTS" "$SHOP/out/logs"

plist() { # label, command, calendar-interval XML
  cat > "$AGENTS/$1.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$1</string>
  <key>ProgramArguments</key><array>
    <string>/bin/zsh</string><string>-c</string>
    <string>cd "$REPO" &amp;&amp; echo "--- \$(date)" &amp;&amp; "$NODE" tiktok-shop/shop.mjs $2</string>
  </array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartCalendarInterval</key>$3
  <key>StandardOutPath</key><string>$SHOP/out/logs/$1.log</string>
  <key>StandardErrorPath</key><string>$SHOP/out/logs/$1.log</string>
</dict></plist>
PLIST
  launchctl bootout "gui/$(id -u)/$1" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$AGENTS/$1.plist"
  echo "Installed $1"
}

plist uk.dansdailydeals.nightly "nightly" "<dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>30</integer></dict>"
plist uk.dansdailydeals.report "report --email" "<dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>7</integer><key>Minute</key><integer>45</integer></dict>"
plist uk.dansdailydeals.flash "flash --go" "<array><dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>5</integer></dict><dict><key>Hour</key><integer>11</integer><key>Minute</key><integer>5</integer></dict><dict><key>Hour</key><integer>13</integer><key>Minute</key><integer>35</integer></dict><dict><key>Hour</key><integer>16</integer><key>Minute</key><integer>5</integer></dict><dict><key>Hour</key><integer>18</integer><key>Minute</key><integer>35</integer></dict><dict><key>Hour</key><integer>20</integer><key>Minute</key><integer>35</integer></dict></array>"
echo "Done. Node: $NODE, repo: $REPO"
