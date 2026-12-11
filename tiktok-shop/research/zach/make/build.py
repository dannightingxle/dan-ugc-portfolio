# Cut a story video to its voiceover: Kling shots + real-photo product cards + end card, one-word captions, voice only.
# Run from tiktok-shop/: python3 research/zach/make/build.py medicube
import json, subprocess, sys, os
V = sys.argv[1]
W = f"research/zach/work/{V}"; OUT = "research/zach/out"; os.makedirs(OUT, exist_ok=True); os.makedirs(f"{W}/seg", exist_ok=True)
BG = f"research/zach/work/{V}-bg-1.png"
words = json.load(open(f"research/zach/work/{V}-words.json"))
vo_len = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"research/zach/work/{V}-vo-1.mp3"]))
# (kind, source, from, to, extra)
PLAN = {
 "medicube": [("clip","m1",0,3.5),("clip","m2",3.5,6.3),("clip","m3",6.3,10.1),("clip","m4",10.1,13.5),
              ("card","card1",13.5,16.6,"wide"),("card","card1",16.6,19.6,"tight"),
              ("clip","m6",19.6,22.0),("clip","m7",22.0,24.8),("clip","m8",24.8,30.4),
              ("card","card2",30.4,35.0,"wide"),("end","card1",35.0,None)],
 "plouise":  [("clip","p1",0,5.97),("clip","p2",5.97,10.1),("clip","p3",10.1,13.0),
              ("card","card1",13.0,16.7,"wide"),("card","card2",16.7,20.46,"wide"),
              ("clip","p5",20.46,23.6),("clip","p6",23.6,26.4),("clip","p7",26.4,31.2),("clip","p8",31.2,33.8),
              ("card","card3",33.8,37.0,"wide"),("end","card1",37.0,None)],
}[V]
total = round(vo_len + 1.0, 2)
FPS = 30
def run(args): subprocess.run(["ffmpeg","-v","error","-y",*args], check=True)
segs = []
for n, (kind, src, a, b, *ex) in enumerate(PLAN):
    b = total if b is None else b
    d = round(b - a, 3); out = f"{W}/seg/{n:02d}.mp4"; segs.append(out)
    if kind == "clip":
        run(["-i", f"{W}/{src}-vid-1.mp4", "-t", str(d), "-an", "-vf",
             f"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps={FPS},setsar=1,format=yuv420p",
             "-c:v","libx264","-crf","18","-preset","medium", out])
        continue
    frames = round(d * FPS)
    z0, z1 = (1.0, 1.07) if (ex and ex[0] == "wide") or kind == "end" else (1.12, 1.22)
    cardY = "(H-h)/2+80" if kind == "card" else "990"
    cardW = 960 if kind == "card" else 640
    still = f"{W}/seg/{n:02d}-still.png"
    run(["-i", BG, "-i", f"{W}/{src}.png", "-filter_complex",
         f"[0]scale=1080:1920,boxblur=6:1[b];[1]scale={cardW}:-1[c];[b][c]overlay=(W-w)/2:{cardY}", "-frames:v","1", still])
    zoom = f"zoompan=z='{z0}+({z1}-{z0})*on/{frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={frames}:s=1080x1920:fps={FPS}"
    if kind == "card":
        run(["-loop","1","-i",still,"-vf",f"scale=2160:3840,{zoom},setsar=1,format=yuv420p","-frames:v",str(frames),
             "-c:v","libx264","-crf","18","-preset","medium", out])
    else:  # end card: sign drops in and swings to rest, basket badge fades in
        sign, basket = f"{W}/ov/sign.png", f"{W}/ov/basket.png"
        y = "if(lt(t,0.3),-700,90-760*exp(-5*(t-0.3))*cos(9*(t-0.3)))"
        run(["-loop","1","-i",still,"-i",sign,"-loop","1","-i",basket,"-filter_complex",
             f"[0]scale=2160:3840,{zoom},setsar=1[bg];[bg][1]overlay=x=(W-w)/2:y='{y}':eval=frame[s];"
             f"[2]format=rgba,fade=in:st=0.8:d=0.4:alpha=1[k];[s][k]overlay=x=30:y=H-h-50,format=yuv420p",
             "-frames:v",str(frames),"-c:v","libx264","-crf","18","-preset","medium", out])
# concat the pictures
with open(f"{W}/seg/list.txt","w") as f: f.writelines(f"file '{os.path.basename(s)}'\n" for s in segs)
run(["-f","concat","-safe","0","-i",f"{W}/seg/list.txt","-c","copy",f"{W}/seg/pictures.mp4"])
# captions: each word from its start to the next word's start (or a beat after it ends, at a pause)
ins, chain = ["-i",f"{W}/seg/pictures.mp4","-i",f"research/zach/work/{V}-vo-1.mp3"], []
last = "0:v"
for i, w in enumerate(words):
    s = w["s"]; e = words[i+1]["s"] if i+1 < len(words) else w["e"] + 0.6
    if e - w["e"] > 0.5: e = w["e"] + 0.35
    ins += ["-i", f"{W}/ov/w{i:03d}.png"]
    chain.append(f"[{last}][{i+2}:v]overlay=x=0:y=(H-h)/2-40:enable='between(t,{s:.3f},{e:.3f})'[c{i}]"); last = f"c{i}"
fc = ";".join(chain) + f";[{last}]format=yuv420p[v];[1:a]apad,atrim=0:{total},aformat=sample_rates=44100:channel_layouts=stereo[a]"
open(f"{W}/seg/filter.txt","w").write(fc)
run([*ins,"-/filter_complex",f"{W}/seg/filter.txt","-map","[v]","-map","[a]","-t",str(total),
     "-c:v","libx264","-profile:v","high","-crf","19","-preset","medium","-pix_fmt","yuv420p","-r",str(FPS),
     "-c:a","aac","-b:a","192k","-movflags","+faststart",f"{OUT}/{V}-story.mp4"])
print(f"{OUT}/{V}-story.mp4  {total}s")
