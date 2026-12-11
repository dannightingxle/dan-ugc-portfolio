# @tokwithzak video teardown (2026-12-11)

Six videos, contact sheets = one frame every 1.5s (left→right, top→bottom; tile N = N×1.5s).
ffmpeg here has no drawtext, so timestamps are not printed on tiles. Full frames at 0.0s / 1.0s / 2.5s saved as -0/-1/-2.jpg.
Cuts = ffmpeg scene score > 0.3 (undercounts: many of his "cuts" are camera moves inside one 3D scene).
No whisper on this Mac, so no transcript. Every video has burned-in **one-word-at-a-time captions** synced to a voice, and the audio never drops below -35 dB (no pauses) → continuous **voiceover narration over a music bed** on all six. Words below are read off the caption tiles.

| Video | Views | Length | Cuts >0.3 | Product | Audio |
|---|---|---|---|---|---|
| hairdresser | 2.2m | 45.6s | 7 | Bare Anatomy rosemary & rice water spray | VO + music (quietest mix, -26 dB mean) |
| car-rain | 1.6m | 39.0s | 4 | Straame car dehumidifier bags | VO + music |
| niece | 469k | 48.8s | 4 | Bare Anatomy rosemary & rice water spray | VO + music |
| spot | 306k | 34.4s | 12 | Medicube 3H drying lotion | VO + music |
| plouise | 3.7k | 43.8s | 9 | P.Louise "What a Treat" skincare set | VO + music |
| gelmask | 1.8k | 45.4s | 20 | Medicube pink collagen gel mask | VO + music |

Cut times (s):
- hairdresser: 3.6 11.4 18.0 26.3 30.7 32.8 35.6
- car-rain: 20.3 23.1 29.5 31.3
- niece: 11.7 13.8 20.0 39.7
- spot: 3.3 4.1 4.2 4.6 4.7 7.0 9.9 15.7 25.1 26.5 27.6 31.5
- plouise: 5.0 10.1 11.7 14.0 18.2 30.2 32.0 34.2 36.6
- gelmask: 4.5 5.9 7.3 11.7 12.9 13.4 13.5 13.9 16.1 18.3 19.9 23.7 26.0 28.3 30.0 33.8 35.2 35.6 37.4 39.1

## What they actually are
NOT AI-video-model clips (no Veo/Kling look). They are **stylised 3D animation** — clay/Pixar-ish rigged characters in simple
built sets (salon, UK terraced street, living room, kitchen), consistent characters across shots, real product packshots as 3D
props. Looks like a game-engine / Blender-style pipeline with stock rigs, then a VO + auto word captions on top.

## The formula (same in all six)
1. **0–3s: a person + a named relationship + a problem** — "hairdresser…", "my niece… auntie", "man's… windscreen",
   "spot… before [date]". Character on screen, sad face, problem visible (frizzy straw hair, steamed-up car, giant red spot).
2. **3–15s: the problem dramatised**, often with a **macro "science" cutaway** (hair strand cuticle lifting under heat on a red
   background; water droplets sticking on cold glass; spot cross-section). This is the "why it happens" bit.
3. **Product enters as the fix** (~15–25s) — real packshot sitting in the scene, character uses it (spray, put bags on dash,
   dab lotion, gel mask).
4. **After** — same character happy, problem gone, someone notices ("hairdresser asked what she's using", "photos", "weekend").
5. **Social proof line** — "360,000 sold", "63%…", "33%…" over the product.
6. **End card 4–6s**: product on table, hanging black **"ON A DEAL" sign** drops in, VO "…in the basket / left / you're…",
   orange **TikTok Shop basket icon** bottom-left.
- 35–49s long, word-by-word white bold captions centre-screen, constant camera motion, no human on camera, no talking head.
- Higher views = stronger relatable drama + named third person (hairdresser 2.2m, car 1.6m, niece 469k). The two weakest
  (P.Louise 3.7k, gel mask 1.8k) are busier (more cuts) and the hook is vaguer ("time… bottom…", "cooking 12…").

## Implications for us
- Our current AI clips (single 5–8s Veo/Kling shots of a product) are a different thing entirely: no story, no character, no VO.
- To get close with the AI models we have: write a 35–45s VO script in Zach's 6-beat shape, generate it as voice (Eleven v3/v4),
  make 6–8 shots with a **consistent stylised 3D character** (one character sheet image via Nano Banana / GPT Image, then
  image-to-video per shot with Kling 4 multi_prompt or Seedance 2.5 using the same start image), cut to the VO, add word captions
  and our own end card. Kling 4 takes multi-shot prompts up to 30s total with start/middle/end keyframes — closest fit.
- Veo 3.1 tops out at 8s per clip (4/6/8s) and generates its own audio; useful for single shots, not the whole story.
- No Sora on Wivy.
