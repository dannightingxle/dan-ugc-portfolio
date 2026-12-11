# Tighten a voiceover: cut every pause longer than 0.25s down to 0.25s, then speed up 1.15x (pitch kept).
# Writes <V>-vo-fast.m4a and <V>-words-fast.json, and exposes remap(t) for shot times.
# python3 research/zach/make/tighten.py medicube   (prints the new shot times)
import json, subprocess, sys
SPEED, KEEP = 1.15, 0.25
def load(V):
    words = json.load(open(f"research/zach/work/{V}-words.json"))
    # pauses found in the audio itself (the text timings fold pauses into punctuation)
    log = subprocess.run(["ffmpeg","-i",f"research/zach/work/{V}-vo-1.mp3","-af","silencedetect=n=-40dB:d=0.25","-f","null","-"],
                         capture_output=True, text=True).stderr
    import re
    st = [float(x) for x in re.findall(r"silence_start: ([0-9.]+)", log)]; en = [float(x) for x in re.findall(r"silence_end: ([0-9.]+)", log)]
    cuts = [(a + KEEP / 2, b - KEEP / 2) for a, b in zip(st, en) if b - a > KEEP and a > 0.05]
    end = words[-1]["e"] + 0.3
    def remap(t):
        removed = sum(min(max(t - s, 0), e - s) for s, e in cuts)
        return round((min(t, end) - removed) / SPEED, 3)
    return words, cuts, end, remap
def build(V):
    words, cuts, end, remap = load(V)
    keep, pos = [], 0.0
    for s, e in cuts: keep.append((pos, s)); pos = e
    keep.append((pos, end))
    fc = "".join(f"[0:a]atrim={s:.3f}:{e:.3f},asetpts=PTS-STARTPTS[k{i}];" for i, (s, e) in enumerate(keep))
    fc += "".join(f"[k{i}]" for i in range(len(keep))) + f"concat=n={len(keep)}:v=0:a=1,atempo={SPEED}[a]"
    subprocess.run(["ffmpeg","-v","error","-y","-i",f"research/zach/work/{V}-vo-1.mp3","-filter_complex",fc,"-map","[a]",
                    "-c:a","aac","-b:a","192k",f"research/zach/work/{V}-vo-fast.m4a"], check=True)
    fast = [{"w": w["w"], "s": remap(w["s"]), "e": remap(w["e"])} for w in words]
    json.dump(fast, open(f"research/zach/work/{V}-words-fast.json", "w"), indent=0)
    return remap(end)
if __name__ == "__main__":
    V = sys.argv[1]; total = build(V); _, cuts, _, remap = load(V)
    print(V, "new length", total, "cuts", len(cuts))
    for t in map(float, sys.argv[2:]): print(f"  {t} -> {remap(t)}")
