#!/bin/zsh
# Sets up the Mac's scheduler (launchd) for the TikTok Shop tool:
#   - every night at 02:30:   node tiktok-shop/shop.mjs nightly  (prices, slides, that day's plan, schedules it -
#                             overnight so the tool's Chrome isn't popping up while Dan's using the Mac)
#   - Monday at 07:45:        node tiktok-shop/shop.mjs report --email
#   - 09:05, 12:35, 17:05:    node tiktok-shop/shop.mjs flash --go  (price posts, only on config.json flash.days; does nothing otherwise)
# If the Mac is asleep at those times, macOS runs the job when it wakes.
# Logs: tiktok-shop/out/logs/. Run again to update; scheduler/uninstall.sh removes both.
# A second account: scheduler/install.sh <account> (accounts/<account>/ must exist). Its jobs run 90 minutes after the
# main nightly (04:00) and 10 minutes after the main flash/report times, with logs in accounts/<account>/out/logs/.
set -e
SHOP="$(cd "$(dirname "$0")/.." && pwd)"
ACCOUNT="${1:-}"
if [ -n "$ACCOUNT" ]; then
  [ -f "$SHOP/accounts/$ACCOUNT/config.json" ] || { echo "No accounts/$ACCOUNT/config.json"; exit 1; }
  PREFIX="uk.dansdailydeals.$ACCOUNT"; FLAG=" --account $ACCOUNT"; LOGS="$SHOP/accounts/$ACCOUNT/out/logs"
  NIGHT_H=4; NIGHT_M=0; REPORT_M=55; FLASH_M=(15 45 15)
else
  PREFIX="uk.dansdailydeals"; FLAG=""; LOGS="$SHOP/out/logs"
  NIGHT_H=2; NIGHT_M=30; REPORT_M=45; FLASH_M=(5 35 5)
fi
REPO="$(cd "$SHOP/.." && pwd)"
NODE="$(command -v node)"
[ -n "$NODE" ] || { echo "node isn't on your PATH"; exit 1; }
AGENTS="$HOME/Library/LaunchAgents"
mkdir -p "$AGENTS" "$LOGS"

plist() { # label, command, calendar-interval XML
  cat > "$AGENTS/$1.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$1</string>
  <key>ProgramArguments</key><array>
    <string>/bin/zsh</string><string>-c</string>
    <string>cd "$REPO" &amp;&amp; echo "--- \$(date)" &amp;&amp; "$NODE" tiktok-shop/shop.mjs $2$FLAG</string>
  </array>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NODE"):/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartCalendarInterval</key>$3
  <key>StandardOutPath</key><string>$LOGS/$1.log</string>
  <key>StandardErrorPath</key><string>$LOGS/$1.log</string>
</dict></plist>
PLIST
  launchctl bootout "gui/$(id -u)/$1" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$AGENTS/$1.plist"
  echo "Installed $1"
}

plist $PREFIX.nightly "nightly" "<dict><key>Hour</key><integer>$NIGHT_H</integer><key>Minute</key><integer>$NIGHT_M</integer></dict>"
plist $PREFIX.report "report --email" "<dict><key>Weekday</key><integer>1</integer><key>Hour</key><integer>7</integer><key>Minute</key><integer>$REPORT_M</integer></dict>"
plist $PREFIX.flash "flash --go" "<array><dict><key>Hour</key><integer>9</integer><key>Minute</key><integer>${FLASH_M[1]}</integer></dict><dict><key>Hour</key><integer>12</integer><key>Minute</key><integer>${FLASH_M[2]}</integer></dict><dict><key>Hour</key><integer>17</integer><key>Minute</key><integer>${FLASH_M[3]}</integer></dict></array>"
echo "Done. Node: $NODE, repo: $REPO"
