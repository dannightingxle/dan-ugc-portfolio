#!/bin/bash
# Animate keyframes with kling-4 image-to-video (720p). Run from tiktok-shop/: bash research/zach/make/animate.sh medicube m1:4 m2:3 …
V=$1; shift; W=research/zach/work/$V
for spec in "$@"; do id=${spec%%:*}; secs=${spec##*:}
 ( aid=$(node --env-file=.env research/zach/make/wivy.mjs upload $W/$id-kf-1.png) || exit 1
   move=$(python3 -c "import json,sys;d=json.load(open('research/zach/make/shots.json'));print([s['move'] for s in d['$V']['shots'] if s['id']=='$id'][0])")
   python3 -c "import json,sys;json.dump({'start_image_id':sys.argv[1],'prompt':sys.argv[2]+' Stylised 3D cartoon animation, keep the characters and set exactly as in the image, smooth gentle camera, no text.','duration':int(sys.argv[3]),'resolution':'720p'},open('$W/$id-vid.json','w'))" "$aid" "$move" "$secs"
   node --env-file=.env research/zach/make/wivy.mjs run kling-4 image-to-video $W/$id-vid.json $W/$id-vid ) &
 sleep 2
done
wait
