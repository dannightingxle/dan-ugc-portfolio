import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

/* A set's slides as a short video, for accounts that can only tag products on videos (config.json "postAs": "video").
   Each slide stays up for a few seconds with a slow zoom, cut straight to the next; 1080x1920, 30fps, H.264, with a
   silent audio track (the sound is picked in TikTok Studio like a photo post's). Made once per set, next to its
   slides as video.mp4. Uses the ffmpeg-static package (a repo dependency), else ffmpeg on the PATH. */

const require = createRequire(import.meta.url);
function ffmpegPath() {
  try {
    const p = require("ffmpeg-static");
    if (p && existsSync(p)) return p;
  } catch {}
  return "ffmpeg";
}

export const SECONDS = [3.2, 2.8, 3.0]; // first slide (the hook) a touch longer, the last long enough to tap the link

/** The video for a set's slides. With `clip` (an AI clip's path, from `clip`), the clip takes the middle slide's place:
    hook slide → the clip (its own length, at most 6s, sat on a blurred copy of itself to fill 9:16) → last slide. */
export function makeVideo(files, { force = false, clip = null } = {}) {
  const out = join(dirname(files[0]), clip ? "video-clip.mp4" : "video.mp4");
  const inputs = [...files, ...(clip ? [clip] : [])];
  if (!force && existsSync(out) && inputs.every((f) => statSync(f).mtimeMs <= statSync(out).mtimeMs)) return out;
  const fps = 30;
  const args = ["-y", "-loglevel", "error"];
  const parts = [];
  // The segments in order: [file, seconds, isClip]
  const segs = files.map((f, i) => [f, SECONDS[i] ?? 2.8, false]);
  if (clip) {
    const mid = Math.min(1, segs.length - 1);
    segs.splice(mid, files.length >= 3 ? 1 : 0, [clip, 6, true]);
  }
  segs.forEach(([f, secs, isClip], i) => {
    if (isClip) {
      args.push("-t", String(secs), "-i", f);
      parts.push(
        `[${i}:v]fps=${fps},split[c${i}a][c${i}b];[c${i}a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=30:2[c${i}bg];` +
          `[c${i}b]scale=1080:1920:force_original_aspect_ratio=decrease[c${i}fg];[c${i}bg][c${i}fg]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v${i}]`,
      );
      return;
    }
    args.push("-framerate", String(fps), "-loop", "1", "-t", String(secs), "-i", f);
    const frames = Math.round(secs * fps);
    // Zoom from 1.00 to ~1.06 over the slide (alternating in and out), on a 2x frame so the zoom doesn't judder.
    const z = i % 2 ? `1.06-0.06*on/${frames}` : `1+0.06*on/${frames}`;
    parts.push(`[${i}:v]scale=2160:3840,zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=${fps},setsar=1,format=yuv420p[v${i}]`);
  });
  const total = segs.reduce((t, s) => t + s[1], 0);
  args.push("-f", "lavfi", "-t", String(total), "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
  const filter = `${parts.join(";")};${segs.map((_, i) => `[v${i}]`).join("")}concat=n=${segs.length}:v=1:a=0,format=yuv420p[v]`;
  args.push("-filter_complex", filter, "-map", "[v]", "-map", `${segs.length}:a`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-shortest", "-movflags", "+faststart", out);
  const r = spawnSync(ffmpegPath(), args, { encoding: "utf8" });
  if (r.error || r.status !== 0) throw new Error(`Couldn't make the video for ${dirname(files[0])}: ${r.error?.message ?? r.stderr}`);
  return out;
}
