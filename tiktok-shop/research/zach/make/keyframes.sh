#!/bin/bash
# Make one 9:16 keyframe per shot by editing from the character sheet (plus the product photo for product shots).
# Run from tiktok-shop/: bash research/zach/make/keyframes.sh medicube [shot ids…]
set -e
V=$1; shift
W=research/zach/work; mkdir -p $W/$V
python3 - "$V" "$@" <<'PY' | while read id; do
import json,sys
d=json.load(open('research/zach/make/shots.json')); v=sys.argv[1]; want=sys.argv[2:]
for s in d[v]['shots']:
  if want and s['id'] not in want: continue
  ids=[d[v]['sheet']]+([d[v]['product']] if s.get('product') else [])
  ref="Image 1 is the character reference sheet." + (" Image 2 is the real product photo: copy the product's packaging, colours, logo and shape exactly." if s.get('product') else "")
  json.dump({"prompt":ref+" "+s['img']+" "+d['style'],"image_ids":ids,"aspect_ratio":"9:16","resolution":"2K","output_format":"png","num_images":1},open(f"research/zach/work/{v}/{s['id']}-kf.json","w"))
  print(s['id'])
PY
  node --env-file=.env research/zach/make/wivy.mjs run nano-banana-pro edit $W/$V/$id-kf.json $W/$V/$id-kf &
done
wait
