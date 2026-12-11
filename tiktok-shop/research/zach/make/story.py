# v3 story pipeline: every second moves (TikTok flags "still frame content").
# One spec per video in research/zach/scripts/<name>.json. Run from tiktok-shop/:
#   BUDGET_SINCE=... BUDGET_MAX=9.5 python3 research/zach/make/story.py <name> [vo|sheet|kf|anim|build|all]
# Each stage skips work already done, so re-running only fills gaps.
#   vo    eleven-v3 voice → word timings → pauses cut to 0.25s, 1.15x (tighten.py)
#   sheet nano-banana-2.1 character sheet (or reuse "sheetId")
#   kf    nano-banana-2.1 keyframe per shot (sheet + real product photo on product shots), uploaded for Wan
#   anim  wan-3.0 720p clip per shot, long enough for its stretch of voiceover
#   build captions one word at a time, animated end card (sign swings in, basket, real-photo inset drifting)
import json, math, os, re, subprocess, sys, importlib.util
from concurrent.futures import ThreadPoolExecutor
NAME, STAGE = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "all")
Z = "research/zach"; SP = json.load(open(f"{Z}/scripts/{NAME}.json"))
W = f"{Z}/work/{NAME}"; os.makedirs(W, exist_ok=True)
STYLE = ("Stylised 3D cartoon render like a cosy animated short (soft clay / game-engine look, chunky sculpted hair, big expressive eyes, "
         "smooth matte skin, soft global illumination, gentle depth of field). Keep each character's face, hair and clothes exactly as on "
         "the reference sheet. Vertical 9:16 frame for a phone screen. No captions, no subtitles, no watermark.")
PRODUCT_RULE = ("Image 2 is the real product. Draw this exact product in the same cartoon style: same shape, same colours, same packaging "
                "design and brand look, same number of items. Do not invent extra products, boxes or items. Show it clearly, large in frame.")
MOVE_TAIL = (" Smooth natural character motion; camera steady with a slow, smooth push-in or gentle drift. No sudden cuts, no morphing, "
             "keep the characters, faces, product and set exactly as in the image. Stylised 3D cartoon. No text.")

def sh(*a, **k): return subprocess.run(list(a), check=True, **k)
def wivy(*a):
    r = subprocess.run(["node", "--env-file=.env", f"{Z}/make/wivy.mjs", *a], capture_output=True, text=True)
    if r.returncode:
        errs = [l for l in r.stderr.splitlines() if l.startswith("Error") or "BUDGET" in l]
        raise RuntimeError((errs[0] if errs else r.stderr.strip()[-300:])[:400])
    return r.stdout.strip()
def run_model(model, mode, inp, outbase, tries=3):
    json.dump(inp, open(outbase + ".json", "w"))
    for t in range(tries):
        try: return wivy("run", model, mode, outbase + ".json", outbase)
        except RuntimeError as e:
            print("  !", os.path.basename(outbase), e)
            if "BUDGET" in str(e) or t == tries - 1: raise
            import time; time.sleep(8 * (t + 1))
def upload(path, cache=f"{Z}/work/uploads.json"):
    c = json.load(open(cache)) if os.path.exists(cache) else {}
    key = f"{path}:{os.path.getmtime(path):.0f}"
    if key not in c:
        for t in range(3):
            try: c[key] = wivy("upload", path).splitlines()[-1].strip(); break
            except RuntimeError as e:
                if t == 2: raise
        c2 = json.load(open(cache)) if os.path.exists(cache) else {}; c2.update(c); json.dump(c2, open(cache, "w"), indent=0)
    return c[key]

# ---------- voice ----------
def stage_vo():
    if not os.path.exists(f"{Z}/work/{NAME}-vo-1.mp3"):
        run_model("eleven-v3", "text-to-speech", {"text": SP["vo"], "voice": "Lily", "stability": 0.5, "timestamps": True, "language_code": "en"},
                  f"{Z}/work/{NAME}-vo")
        sh("python3", f"{Z}/make/words.py", f"{Z}/work/{NAME}-vo-2.json", f"{Z}/work/{NAME}-words.json", stdout=subprocess.DEVNULL)
    if not os.path.exists(f"{Z}/work/{NAME}-words-fast.json"):
        sh("python3", f"{Z}/make/tighten.py", NAME)

def norm(w): return re.sub(r"[^a-z0-9']", "", w.lower().replace("’", "'"))
def timeline():
    words = json.load(open(f"{Z}/work/{NAME}-words-fast.json")); ws = [norm(w["w"]) for w in words]
    def find(phrase, after):
        p = [norm(x) for x in phrase.split()]
        for i in range(after, len(ws)):
            if ws[i:i + len(p)] == p: return i
        raise SystemExit(f"anchor not found: {phrase!r}")
    starts, k = [], 0
    for n, s in enumerate(SP["shots"] + [SP["end"]]):
        if n == 0: starts.append(0.0); continue
        k = find(s["at"], k); starts.append(words[k]["s"] - 0.05)
    total = round(words[-1]["e"] + 0.8, 2)
    spans = [(starts[i], starts[i + 1] if i + 1 < len(starts) else total) for i in range(len(starts))]
    return words, spans, total

# ---------- pictures ----------
def sheet_id():
    if SP.get("sheetId"): return SP["sheetId"]
    out = f"{W}/sheet"
    if not os.path.exists(out + "-1.png"):
        run_model("nano-banana-2.1", "text-to-image", {"prompt": "Character reference sheet on a plain light grey background, each character shown "
                  "full body front view and a close-up of the face, side by side: " + SP["cast"] + " " + STYLE + " No text, no labels.",
                  "aspect_ratio": "16:9", "resolution": "1K", "output_format": "png", "num_images": 1}, out)
    return upload(out + "-1.png")
def product_id(): return upload(SP["photo"])
def stage_sheet(): print("sheet", sheet_id())
def kf_one(s, sid, pid):
    out = f"{W}/{s['id']}-kf"
    if os.path.exists(out + "-1.png"): return
    prod = s.get("product")
    prompt = ("Image 1 is the character reference sheet." + (" " + PRODUCT_RULE + " The product: " + SP["productLook"] if prod else "")
              + " Scene: " + s["img"] + " " + STYLE)
    run_model("nano-banana-2.1", "edit", {"prompt": prompt, "image_ids": [sid] + ([pid] if prod else []), "aspect_ratio": "9:16",
              "resolution": "1K", "output_format": "png", "num_images": 1}, out)
def stage_kf(only=None):
    sid, pid = sheet_id(), product_id()
    shots = [s for s in SP["shots"] + [SP["end"]] if not only or s["id"] in only]
    with ThreadPoolExecutor(4) as ex: list(ex.map(lambda s: kf_one(s, sid, pid), shots))
    sheet_kf()

def anim_one(s, d):
    out = f"{W}/{s['id']}-wan"
    if os.path.exists(out + "-1.mp4"): return
    if s.get("reuse") and os.path.exists(s["reuse"]): return
    aid = upload(f"{W}/{s['id']}-kf-1.png")
    run_model("wan-3.0", "image-to-video", {"start_image_id": aid, "prompt": s["move"] + MOVE_TAIL, "duration": max(2, math.ceil(d + 0.15)),
              "resolution": "720p", "aspect_ratio": "9:16", "audio": False}, out)
def stage_anim(only=None):
    _, spans, _ = timeline()
    jobs = [(s, b - a) for s, (a, b) in zip(SP["shots"] + [SP["end"]], spans) if not only or s["id"] in only]
    with ThreadPoolExecutor(4) as ex: list(ex.map(lambda j: anim_one(*j), jobs))

def sheet_kf():  # contact sheet of keyframes, to check the product looks right before animating
    ims = [f"{W}/{s['id']}-kf-1.png" for s in SP["shots"] + [SP["end"]] if os.path.exists(f"{W}/{s['id']}-kf-1.png")]
    if not ims: return
    ins = sum([["-i", p] for p in ims], [])
    fc = "".join(f"[{i}]scale=270:480:force_original_aspect_ratio=increase,crop=270:480[k{i}];" for i in range(len(ims)))
    fc += "".join(f"[k{i}]" for i in range(len(ims))) + f"hstack=inputs={len(ims)}" if len(ims) > 1 else "[k0]null"
    sh("ffmpeg", "-v", "error", "-y", *ins, "-filter_complex", fc, "-frames:v", "1", f"{W}/keyframes.jpg")

# ---------- edit ----------
FPS = 30
enc = ["-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p"]
def ff(*a): sh("ffmpeg", "-v", "error", "-y", *a)
def clip_path(s):
    return s["reuse"] if s.get("reuse") and os.path.exists(s["reuse"]) else f"{W}/{s['id']}-wan-1.mp4"
def dur(p): return float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True).stdout)
def stage_build():
    words, spans, total = timeline()
    ov = f"{W}/ov"
    if not os.path.exists(f"{ov}/basket.png"): sh("node", f"{Z}/make/overlays.mjs", f"{Z}/work/{NAME}-words-fast.json", ov)
    if not os.path.exists(f"{W}/inset.png"): sh("node", f"{Z}/make/card.mjs", SP["photo"], f"{W}/inset.png", SP.get("insetCrop", "-"), "560")
    SEG = f"{W}/seg"; os.makedirs(SEG, exist_ok=True); segs = []
    allshots = SP["shots"] + [SP["end"]]
    for n, (s, (a, b)) in enumerate(zip(allshots, spans)):
        d = round(b - a, 3); src = clip_path(s); have = dur(src); out = f"{SEG}/{n:02d}.mp4"; segs.append(out)
        # a clip a little short is slowed to fit (never frozen); one much too short is an error to fix
        slow = max(1.0, (d + 0.05) / (have - 0.05))
        if slow > 1.45: raise SystemExit(f"{s['id']}: clip {have:.1f}s too short for {d:.1f}s")
        vf = f"setpts={slow:.4f}*PTS,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps={FPS},setsar=1"
        if s is SP["end"]:
            # end card: moving scene + real-photo inset bobbing + sign swinging in + basket badge
            y = "if(lt(t,0.3),-600,-520*exp(-6*(t-0.3))*cos(7*(t-0.3)))"
            fc = (f"[0]{vf}[bg];[1]scale=340:-1,format=rgba[ins];"
                  f"[bg][ins]overlay=x='600+8*sin(2*PI*t/3.1)':y='560+10*sin(2*PI*t/2.3)':eval=frame[b1];"
                  f"[2]scale=round(iw*0.8):-1,format=rgba,rotate=a='0.035*sin(2.3*t)':c=none:ow=iw*1.04:oh=ih[sg];"
                  f"[b1][sg]overlay=x=(W-w)/2:y='{y}':eval=frame[b2];"
                  f"[3]format=rgba,fade=in:st=0.6:d=0.35:alpha=1[k];[b2][k]overlay=x=(W-w)/2:y=1210")
            ff("-i", src, "-loop", "1", "-i", f"{W}/inset.png", "-loop", "1", "-i", f"{ov}/sign.png", "-loop", "1", "-i", f"{ov}/basket.png",
               "-filter_complex", fc, "-t", str(d), "-an", *enc, out)
        else:
            ff("-i", src, "-t", str(d), "-an", "-vf", vf, *enc, out)
    with open(f"{SEG}/list.txt", "w") as f: f.writelines(f"file '{os.path.basename(s)}'\n" for s in segs)
    ff("-f", "concat", "-safe", "0", "-i", f"{SEG}/list.txt", "-c", "copy", f"{SEG}/pictures.mp4")
    prod_spans = [sp for s, sp in zip(allshots, spans) if s.get("product")]
    end_start = spans[-1][0]
    def cap_y(t):
        if t >= end_start - 0.01: return 1000
        if any(a - 0.01 <= t < b for a, b in prod_spans): return 230   # product shots: caption up top, product clear
        return 700
    ins, chain, last = ["-i", f"{SEG}/pictures.mp4", "-i", f"{Z}/work/{NAME}-vo-fast.m4a"], [], "0:v"
    for i, w in enumerate(words):
        s = w["s"]; e = words[i + 1]["s"] if i + 1 < len(words) else w["e"] + 0.5
        if e - w["e"] > 0.4: e = w["e"] + 0.25
        ins += ["-i", f"{ov}/w{i:03d}.png"]
        chain.append(f"[{last}][{i + 2}:v]overlay=x=0:y={cap_y(s)}:enable='between(t,{s:.3f},{e:.3f})'[c{i}]"); last = f"c{i}"
    fc = ";".join(chain) + f";[{last}]format=yuv420p[v];[1:a]apad,atrim=0:{total},aformat=sample_rates=44100:channel_layouts=stereo,volume=4dB[a]"
    open(f"{SEG}/filter.txt", "w").write(fc)
    dst = f"{Z}/out/{NAME}.mp4"; os.makedirs(f"{Z}/out", exist_ok=True)
    ff(*ins, "-/filter_complex", f"{SEG}/filter.txt", "-map", "[v]", "-map", "[a]", "-t", str(total), "-c:v", "libx264", "-profile:v", "high",
       "-crf", "19", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", str(FPS), "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", dst)
    ff("-i", dst, "-vf", "fps=1/1.5,scale=360:-2,tile=6x4:padding=4:color=white", "-frames:v", "1", "-q:v", "3", f"{Z}/out/{NAME}-sheet.jpg")
    print(dst, total)

only = sys.argv[3].split(",") if len(sys.argv) > 3 else None
if STAGE in ("vo", "all"): stage_vo()
if STAGE == "times":
    _, spans, total = timeline()
    for s, (a, b) in zip(SP["shots"] + [SP["end"]], spans): print(f"  {s['id']:6} {a:6.2f}-{b:6.2f} ({b - a:4.1f}s)")
    print("  total", total)
if STAGE in ("sheet",): stage_sheet()
if STAGE in ("kf", "all"): stage_kf(only)
if STAGE in ("anim", "all"): stage_anim(only)
if STAGE in ("build", "all"): stage_build()
