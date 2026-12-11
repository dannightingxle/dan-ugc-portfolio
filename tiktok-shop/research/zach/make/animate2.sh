#!/bin/bash
# Re-animate already-uploaded keyframes with a cheaper model (wan or grok), gentle camera.
# Run from tiktok-shop/: bash research/zach/make/animate2.sh wan medicube m1:3 m2:3 …
M=$1; V=$2; shift 2; W=research/zach/work/$V
for spec in "$@"; do id=${spec%%:*}; secs=${spec##*:}
 ( python3 - "$M" "$V" "$id" "$secs" <<'PY'
import json,sys
M,V,id,secs=sys.argv[1:]; W=f"research/zach/work/{V}"
aid=json.load(open(f"{W}/{id}-vid.json"))["start_image_id"]
move=[s["move"] for s in json.load(open("research/zach/make/shots.json"))[V]["shots"] if s["id"]==id][0]
prompt=(move+" Steady camera: locked off or a very slow, smooth push-in. Smooth natural character motion, no shaking, "
        "no sudden changes, no morphing; keep the characters, faces and set exactly as in the image. Stylised 3D cartoon. No text.")
if M=="wan": inp={"start_image_id":aid,"prompt":prompt,"duration":int(secs),"resolution":"720p","aspect_ratio":"9:16","audio":False}
else: inp={"image_id":aid,"prompt":prompt,"duration":int(secs),"resolution":"720p"}
json.dump(inp,open(f"{W}/{id}-{M}.json","w"))
PY
   model=$([ $M = wan ] && echo wan-3.0 || echo grok-imagine-video-1.5)
   for try in 1 2; do node --env-file=.env research/zach/make/wivy.mjs run $model image-to-video $W/$id-$M.json $W/$id-$M && break; sleep 10; done ) &
 sleep 1
done
wait
