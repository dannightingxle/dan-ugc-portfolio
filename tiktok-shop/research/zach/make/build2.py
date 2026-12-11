# v2 edit: tightened 1.15x voice, safe-zone layout, cheaper-model clips.
# python3 research/zach/make/build2.py medicube wan   → research/zach/out/medicube-wan.mp4
import json, subprocess, sys, os, importlib.util
V, M = sys.argv[1], sys.argv[2]
spec = importlib.util.spec_from_file_location("tighten", "research/zach/make/tighten.py"); T = importlib.util.module_from_spec(spec); spec.loader.exec_module(T)
_, _, vo_end, remap = T.load(V)
W = f"research/zach/work/{V}"; SEG = f"{W}/seg-{M}"; OUT = "research/zach/out"; os.makedirs(SEG, exist_ok=True)
BG = f"research/zach/work/{V}-bg-1.png"; FPS = 30
words = json.load(open(f"research/zach/work/{V}-words-fast.json"))
total = round(remap(vo_end) + 0.7, 2)
PLAN = {  # in ORIGINAL voiceover time, remapped below
 "medicube": [("clip","m1",0,3.5),("clip","m2",3.5,6.3),("clip","m3",6.3,10.1),("clip","m4",10.1,13.5),
              ("card","card1",13.5,16.6),("card","card1",16.6,19.6,"tight"),
              ("clip","m6",19.6,22.0),("clip","m7",22.0,24.8),("clip","m8",24.8,30.4),
              ("card","card2",30.4,35.0),("end","card1",35.0,None)],
 "plouise":  [("clip","p1",0,5.97),("clip","p2",5.97,10.1),("clip","p3",10.1,13.0),
              ("card","card1",13.0,16.7),("card","card2",16.7,20.46),
              ("clip","p5",20.46,23.6),("clip","p6",23.6,26.4),("clip","p7",26.4,31.2),("clip","p8",31.2,33.8),
              ("card","card3",33.8,37.0),("end","card1",37.0,None)],
}[V]
def run(args): subprocess.run(["ffmpeg","-v","error","-y",*args], check=True)
enc = ["-c:v","libx264","-crf","18","-preset","medium","-pix_fmt","yuv420p"]
# Layout (1080x1920, safe area x 60-960, y 220-1400)
PHOTO_W, CARD_PAD = 700, 60
card_png_w = round(PHOTO_W * (1 + 2 * CARD_PAD / 900))     # card.png has 60px shadow padding around a 900px photo
segs, card_spans, end_start = [], [], None
for n, (kind, src, a, b, *ex) in enumerate(PLAN):
    a2 = remap(a); b2 = total if b is None else remap(b); d = round(b2 - a2, 3)
    out = f"{SEG}/{n:02d}.mp4"; segs.append(out); frames = round(d * FPS)
    if kind == "clip" and not os.path.exists(f"{W}/{src}-{M}-1.mp4"):
        # no animated clip (e.g. Wivy balance ran out): slow push-in on the keyframe instead
        print("  still stand-in for", src)
        run(["-loop","1","-i",f"{W}/{src}-kf-1.png","-vf",
             f"scale=3240:5760:force_original_aspect_ratio=increase,crop=3240:5760,zoompan=z='1+0.05*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1080x1920:fps={FPS},setsar=1",
             "-frames:v",str(frames), *enc, out]); continue
    if kind == "clip":
        run(["-i", f"{W}/{src}-{M}-1.mp4", "-t", str(d), "-an", "-vf",
             f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps={FPS},setsar=1", *enc, out]); continue
    if kind == "card": card_spans.append((a2, b2))
    else: end_start = a2
    w = card_png_w if kind == "card" else round(card_png_w * 0.86)
    still = f"{SEG}/{n:02d}-still.png"
    # product photo centred, centre at y≈800 (card) / 760 (end card)
    cy = 800 if kind == "card" else 760
    run(["-i", BG, "-i", f"{W}/{src}.png", "-filter_complex",
         f"[0]scale=1080:1920,boxblur=6:1[b];[1]scale={w}:-1[c];[b][c]overlay=(W-w)/2:{cy}-h/2", "-frames:v","1", still])
    z0, z1 = (1.04, 1.09) if ex and ex[0] == "tight" else (1.0, 1.04)
    # zoom around the product's centre, on a 3x canvas so the move is smooth
    zoom = (f"scale=3240:5760,zoompan=z='{z0}+({z1}-{z0})*on/{frames}':x='iw/2-(iw/zoom/2)':"
            f"y='{cy*3}-({cy*3}/zoom)':d={frames}:s=1080x1920:fps={FPS},setsar=1")
    if kind == "card":
        run(["-loop","1","-i",still,"-vf",zoom,"-frames:v",str(frames), *enc, out])
    else:
        y = "if(lt(t,0.25),-600,0-520*exp(-6*(t-0.25))*cos(7*(t-0.25)))"
        run(["-loop","1","-i",still,"-i",f"{W}/ov/sign.png","-loop","1","-i",f"{W}/ov/basket.png","-filter_complex",
             f"[0]{zoom}[bg];[1]scale=round(iw*0.8):-1[sg];[bg][sg]overlay=x=(W-w)/2:y='{y}':eval=frame[s];"
             f"[2]format=rgba,fade=in:st=0.6:d=0.35:alpha=1[k];[s][k]overlay=x=(W-w)/2:y=1210",
             "-frames:v",str(frames), *enc, out])
with open(f"{SEG}/list.txt","w") as f: f.writelines(f"file '{os.path.basename(s)}'\n" for s in segs)
run(["-f","concat","-safe","0","-i",f"{SEG}/list.txt","-c","copy",f"{SEG}/pictures.mp4"])
# captions: centred (y≈850) on story shots, above the product on product shots, between product and basket on the end card
def cap_y(t):
    if end_start is not None and t >= end_start - 0.01: return 1000
    if any(a - 0.01 <= t < b for a, b in card_spans): return 170
    return 700
ins, chain, last = ["-i",f"{SEG}/pictures.mp4","-i",f"research/zach/work/{V}-vo-fast.m4a"], [], "0:v"
for i, w in enumerate(words):
    s = w["s"]; e = words[i+1]["s"] if i+1 < len(words) else w["e"] + 0.5
    if e - w["e"] > 0.4: e = w["e"] + 0.25
    ins += ["-i", f"{W}/ov/w{i:03d}.png"]
    chain.append(f"[{last}][{i+2}:v]overlay=x=0:y={cap_y(s)}:enable='between(t,{s:.3f},{e:.3f})'[c{i}]"); last = f"c{i}"
fc = ";".join(chain) + f";[{last}]format=yuv420p[v];[1:a]apad,atrim=0:{total},aformat=sample_rates=44100:channel_layouts=stereo,volume=4dB[a]"
open(f"{SEG}/filter.txt","w").write(fc)
os.makedirs(OUT, exist_ok=True); dst = f"{OUT}/{V}-{M}.mp4"
run([*ins,"-/filter_complex",f"{SEG}/filter.txt","-map","[v]","-map","[a]","-t",str(total),
     "-c:v","libx264","-profile:v","high","-crf","19","-preset","medium","-pix_fmt","yuv420p","-r",str(FPS),
     "-c:a","aac","-b:a","192k","-movflags","+faststart",dst])
run(["-i",dst,"-vf","fps=1/1.5,scale=360:-2,tile=5x5:padding=4:color=white","-frames:v","1","-q:v","3",f"{OUT}/{V}-{M}-sheet.jpg"])
print(dst, total)
