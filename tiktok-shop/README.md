# TikTok Shop slideshows

Affiliate slideshows for TikTok Shop UK, made in bulk from code. Separate from Creator Desk: plain Node scripts and JSON files in this folder, run in a Claude Code session (or on a Mac).

- **find** - UK TikTok Shop best-sellers by video sales, with commission and growth.
- **watch** - what the slideshow accounts we learn from are posting, grouped by product, plus their sounds.
- **render** - draws each set as 1080x1920 slides in TikTok Sans (white text, black outline), with the price circled, a slightly different crop per set, and writes a zip, `captions.txt` and a preview sheet.
- **results** - our own account's posts by product, with what to do next (make more / keep going / drop).

- **post / nightly** - schedules the posts through TikTok Studio in Chrome on Dan's Mac, every night at 02:00 for that day, with a weekly report by email (see below).

## How we work it (Dan + Claude)

1. **Claude** runs `find` and `watch` and suggests products. Dan picks.
2. **Dan** screenshots each product's page in the TikTok app (with the voucher price, the "lowest price" badge and the sold count showing) and grabs 1-3 product photos. Send them in the chat, or drop them in `assets/<product-id>/` as `screenshot.jpg` and `photo-1.jpg`, `photo-2.jpg`…
3. **Claude** fills in the product in `products.json` (price, where the price is on the screenshot), writes 10+ sets, runs `render`, checks the preview and sends the zip back.
4. **Dan** saves the slides to his phone and posts them through the day, then marks them posted.
5. Every few days **Claude** runs `results` and we make more of what's breaking out and drop what isn't.

## Setup

Needs Node 20+ and Playwright's Chromium. In Claude's cloud sessions both are already there. On a Mac, from the repo root:

```sh
npm install                      # fflate (already a dependency of the repo)
npm i --no-save playwright && npx playwright install chromium
```

Apify: set `APIFY_TOKEN` for `find`, `watch` and `results` to run Apify themselves. Without it, start the run some other way (Claude's Apify connection) and pass the run's dataset id: `--dataset <id>` (comma-separate several), or a saved JSON file: `--from file.json`.

## Commands

Run from the repo root: `node tiktok-shop/shop.mjs <command>`.

| Command | What it does |
| --- | --- |
| `find [--words "fleece,cologne"] [--period 1\|7\|30] [--sort video\|all\|growth\|commission\|units]` | Top 25 per word (or overall). About $0.07 per word on Apify. Saved to `data/finds/<date>.json`. |
| `add 3 [7 …]` | Adds rows from today's find to `products.json`. |
| `watch [--handles a,b] [--per 60] [--slides 5]` | Latest posts of the accounts in `config.json` → per-account stats, products by best post, sounds. `--slides` saves the slides of the top posts to look at. About $0.003 a post. |
| `results [--handle x]` | Our latest 100 posts, matched to products by hashtags, with a verdict per product. |
| `list` | Our products, their sets, and what each still needs. |
| `templates <product> [--count 10]` | Adds meme-format sets from templates (quick filler; Claude-written sets are better). |
| `render <product> [--all \| --sets a,b]` | Draws the sets not yet rendered → `out/<date>-<product>/` (slides, `captions.txt`, zip, `preview.jpg`). |
| `winners [--days 14] [--min <views>] [--fresh] [--json]` | Our sets that broke out (from the latest `results`/`report` run, or `--fresh`), with how many versions of each are written and how many more to write. A post counts from **3x our median views (at least 800)**: 5 more versions, 10 from 5k. `plan` puts remakes (`variantOf`) first. |
| `prune [--posts 8] [--go]` | Products that had their chance: 8+ posts over 2+ days and none over the winner bar. Lists them; `--go` marks them `dropped` in `products.json`. |
| `scene <product> [--count 3] [--setting "…"]` | The product in a real setting (in a hand in a car, on a bed with fairy lights, half unwrapped) made from its real photo through Wivy's image model (`sceneModel` in config, default `nano-banana`; WIVY_API_KEY). Saved as `assets/<product>/scene-N.jpg`, listed as `scenes`; slides use `"image": "scene"` / `"scene:N"` (until a product has scenes, its photos stand in). **Check each against the real product**: AI mangles small print. |
| `scene --mood <name> --prompt "…" [--label "…"]` | A hook picture for `moods/` (no product): a wet motorway at night, a couple on the sofa, someone loaded with bags in the snow. Our own AI pictures only, never film stills. Slides use `"image": "mood"` / `"mood:<file>"`. |
| `cover [--dry] [--check] [--tomorrow]` | Fills today (and tomorrow) up to `perDay` posts. See "On repeat". |
| `posted <product> <set> […]` | Marks sets as posted. |
| `prices` | Re-checks every live product's price on TikTok Shop and updates it. **Run it the morning you post**: prices jumped back after Cyber Monday and move day to day. `render` refuses to draw price slides from a price older than 24 hours. |

## Posting automatically (on Dan's Mac)

The tool posts through TikTok Studio on the web, in its own Chrome window on Dan's Mac (its own profile in `.chrome-profile/`, logged in once as the shop account, kept open). Claude runs it from a session connected to the Mac.

1. `login` - opens that window at TikTok's login; log in as the shop account (QR code from the app is easiest) and leave it open. `whoami` checks which account it's on.
2. `render <product>` - the slides.
3. `plan 2026-12-04 [--per 20] [--from 12:00] [--to 23:30]` - a day's schedule (the window defaults to `config.json` → `window`, 12:00-23:30) from unposted sets, round-robin across products, in `plans/<date>.json`.
4. `day plans/<date>.json` - a dry run of the first post (fills everything in, stops before the button, leaves the tab open). Then `day plans/<date>.json --go` schedules them all, one at a time with a 40-90 second pause, stopping at the first problem.

Each post: Photos tab → the 3 slides → caption (typed, hashtags included) → a sound (searched by name, rotating through `config.json` → `sounds`) → the product from the showcase by its ID → Schedule (date and time, UK) → Schedule. Before it posts it checks:
- it's logged in as `config.json` → `handle`, else nothing happens;
- the product is in the showcase (add it in the TikTok app first);
- the showcase price matches the price on the slides (only when `priceOnSlides` is on);
- the date and time shown are the ones asked for.

Screenshots of every step are saved in `out/browser/`. If TikTok asks for a verification, it stops: Dan does it in that Chrome window and the run is restarted (posted sets are skipped).

### On repeat

**Run it from the home-folder copy, `~/dansdailydeals`, not from the WorkDrive.** macOS won't let a background job start from an external drive (launchd says "spawn failed", exit 78): that's why nothing posted on Fri 5 / Sat 6 Dec. `~/dansdailydeals` is a git worktree of this repo with its own `.env`, `local-state.json`, `plans/`, `node_modules` and `.chrome-profile`; the jobs run there and its run state is the real one. Update it with `git -C ~/dansdailydeals merge --ff-only <sha>`.

`tiktok-shop/scheduler/install.sh` (run once on the Mac, from `~/dansdailydeals`) adds these jobs to macOS's scheduler:

- **Every night at 02:00 - `nightly`**: hides old price posts, then schedules **today's** `perDay` posts (they go out 12:00-23:30). Nothing runs in the day, so the tool's Chrome never pops up while Dan's using the Mac (Dan, 28 Dec). When fewer than two days of sets are left it says so.
- **Hourly, 03:10-06:10 - `cover`**: the safety net, at night only. If today is short of `perDay` it schedules what's missing. The early tries are quiet; the 06:10 one emails if the day is still short (then a catch-up has to be run by hand: `cover`). When the day is full it does nothing and doesn't open Chrome. `cover --dry` shows what it would do; `--check` counts on TikTok even if the last count was full; `--tomorrow` includes tomorrow.
- **Trade-off:** if the Mac is off or asleep all night, that day is short until someone runs `cover`. Keep it plugged in.
- **Sale days, 09:05 / 11:05 / 13:35 / 16:05 / 18:35 / 20:35 - `flash --go`**: one live price post each, only on `flash.days` (see the price lane below). Other days it does nothing.
- **Monday 07:45 - `report --email`**: posts per day against the target (short days marked), the last 7 days by product and format, top and weakest posts, and what to do next. If Apify can't be used, the numbers come from TikTok Studio. Saved to `out/reports/`. Then open Claude and say "Monday review".

How `nightly` and `cover` keep a day full:
- They count the day on TikTok Studio's own Posts list, not from our records. A post that went through just as a run died is spotted and marked posted, so nothing goes out twice.
- A problem on one post (a button that didn't load) no longer ends the night: it counts again and carries on, leaves out a set that fails twice, and stops only after three problems in a row with nothing scheduled in between, or a login problem. The next night `cover` try carries on.
- TikTok holds about 50 scheduled posts at most and quietly refuses more (`maxWaiting`, 49). That's why the night run schedules today, not tomorrow: at 02:00 yesterday's are all out, so today's 30 fit.
- Sounds (`config.json` sounds) are searches, not song titles, so the top result is always something; a post with no match goes up without a sound instead of failing. The Christmas songs came out on 28 Dec.
- They keep the Mac awake while they run. On 15 and 16 Dec 2026 it was on battery, kept falling asleep mid-run, and the days got 1 and 0 posts. With the lid shut on battery it sleeps anyway: `cover` catches up once it's awake. Leave it plugged in overnight.
- If the sets run out they write simple meme sets to fill the gap and commit them. From Boxing Day, sets that mention Christmas are used last.
- A day that's still short is emailed, once, with the reason. If the email can't be sent (Apify's monthly limit), it's kept in `out/unsent.json` and sent later, with a Mac notification meanwhile.
- `out/posting.lock` stops two runs overlapping. `out/cover.json` is the last count.

The Mac has to be on (asleep is fine - the job runs when it wakes) with the tool's Chrome window logged in. Logs: `out/logs/`. `scheduler/uninstall.sh` removes both jobs.

`tiktok-shop/.env` (not in git) holds `APIFY_TOKEN=…` and `REPORT_EMAIL=…`; emails go through Apify's Send Email actor.

Products the last showcase check didn't find, or found sold out ("Unavailable", stock 0), are left out of the plan until they're back (the run says which). If one sells out between the check and its post, that post and the product's others that night are skipped and the rest go ahead.

Run state (rendered, posted, price checks, showcase) lives in `local-state.json` (not in git), so running the tool never changes `products.json`.

### More than one account

Each extra TikTok account gets a folder, `accounts/<name>/`, and every command takes `--account <name>` (or `SHOP_ACCOUNT=<name>`). Without it, the tool works on the main account (@dansdailydeals) in `tiktok-shop/` as before.

- `accounts/<name>/config.json` - only what differs from the main `config.json`: at least `handle`, plus `perDay`, `audience`, `sounds`, `flash`… as needed. `chromePort` if there are more than two accounts (main 9333, others 9334 by default).
- `accounts/<name>/products.json` - that account's products and sets. Assets and memes are shared (`assets/…` paths still work).
- Its own `local-state.json`, `plans/`, `out/` and `.chrome-profile/` (its own Chrome window and login), all kept out of git.

Setting one up: make the folder and its `config.json`, then `login --account <name>` (log in as that account in the window that opens), `whoami --account <name>`, and `scheduler/install.sh <name>`: its nightly runs at 04:00, its report at 07:55 on Mondays, its flash runs 10 minutes after the main ones. `scheduler/uninstall.sh <name>` removes them.

An account whose posts can only tag products on videos (TikTok rolls product links on photo posts out account by account) sets `"postAs": "video"`: each set's slides go up as a ~9-second video (slow zoom, `video.mp4` next to the slides, made with ffmpeg-static), and the showcase check uses a video draft too. The sound is picked as for photos when Studio offers "Add sound" for the video; otherwise it goes up silent and the run says so.

**AI clips (Wivy).** `clip <product> [--count 2] [--model seedance-2.5] [--seconds 5]` makes short AI clips of a product from its photos through [Wivy](https://wivy.ai/docs) (`WIVY_API_KEY` in `.env`), saved as `assets/<product>/clip-N.mp4` and listed on the product (`clips`). A video account's posts then use them in turn as the middle shot: hook slide → clip → last slide (`video-clip.mp4`). `clip --models` lists Wivy's models, `clip --schema <model>` a model's image-to-video fields. Seedance 2.5 is about $0.04 a second, Grok Imagine about $0.01 (720p).

Each account needs its own niche and its own sets: TikTok Shop treats running several accounts to game the system as manipulation, and copied posts as unoriginal content.

## Files

- `config.json` - our TikTok Shop handle, accounts to watch, finder words, audience, posts per day.
- `products.json` - every product and its sets.
- `assets/<product-id>/` - its shop screenshot and product photos.
- `moods/` - hook pictures for scene slides, labelled in `moods/moods.json`; `moods/to-make.json` lists the ones to make next (`scene --mood <name> --prompt "<prompt>"`).
- `memes/` - reaction pictures for slide 1, labelled in `memes/memes.json` (`[{ "file": "shocked-phone.jpg", "label": "man staring at phone in shock" }]`). Ideally our own faces.
- `data/` - saved finder, watch and results runs.
- `out/` - rendered slides (not kept in git).

### A product

```jsonc
{
  "id": "trespass-fleece",
  "brand": "Trespass", "name": "Half Zip Fleece",
  "url": "https://shop.tiktok.com/gb/pdp/…",
  "price": "£6.79", "wasPrice": "£35.00", "forWho": "him",
  "hashtags": ["trespass", "fleece"],          // brand first; our posts are matched to it by these
  "commission": 15, "status": "testing",       // testing | winner | dropped
  "screenshot": "assets/trespass-fleece/screenshot.jpg",
  "priceSpot": { "x": 0.22, "y": 0.69 },       // where the price is on the screenshot (0-1): the red circle goes here
  "priceBar": [0.59, 0.73],                    // the band of the screenshot with the price, for "sticker" slides
  "photos": ["assets/trespass-fleece/photo-1.jpg"],
  "sets": [ … ]
}
```

### A set

**`"format": "meme"`** - the 3-slide default: reaction meme + FOMO line / screenshot with the price circled / product shot with who it's for and where to buy. Until a product has a shop screenshot, slide 2 is the next product photo with its price line (`priceLine`, or "wasPrice ❌ now price ✅"); until there are memes, slide 1 is a product photo. Square shop photos sit whole on a blurred copy of themselves (`fit: "product"`).

```json
{ "id": "a1", "format": "meme",
  "meme": "Me after missing the Trespass sale last year…",
  "deal": "Lowest it's been all year 😭",
  "gift": "Perfect gift for him 🎁", "cta": "on sale here 👇👇",
  "memeFile": "shocked-phone.jpg",              // optional; otherwise the next meme in turn
  "caption": "", "hashtags": ["trespass", "fleece", "blackfriday"] }
```

**`"format": "slides"`** - any number of slides, each written out (problem → fix, glow-up lists, stat stories):

```json
{ "id": "b1", "format": "slides", "slides": [
    { "image": "photo", "dim": 0.35, "text": "How to smell expensive for under £50", "at": 0.45, "size": 74 },
    { "image": "screenshot", "circle": true, "text": "Lowest it's been all year 😭" },
    { "image": "photo:1", "sticker": { "at": 0.3 }, "text2": "Claim the voucher 👇👇", "at2": 0.72 }
  ], "caption": "", "hashtags": ["azzaro", "cologne"] }
```

Two more slide types (from @nazshopfnds' 308k post): `"chat": { "name": "Mum ❤️", "messages": [{ "me": true, "text": "what do I get…" }, { "me": false, "text": "…" }] }` draws a text conversation (generic look, no app branding), and `"notify": { "from": "Mum", "text": "Don't spend much on me this year love x" }` lays a phone notification over the slide's photo.

**`"format": "duo"`** - two slides, the @shoppytokky2 way (580k on a medicube kit, 257k on Philips OneBlade heads): a **landscape** meme (1600x900) with one big line, then a cosy product photo with the gift line and the call to action. Set `memeFile` to a landscape picture in `memes/`.

```json
{ "id": "d1", "format": "duo", "memeFile": "running-car-park.jpg",
  "meme": "Me running to get all the girls in the family this for Xmas…",
  "gift": "The PERFECT stocking filler 🎁", "cta": "link below 👇👇👇",
  "caption": "", "hashtags": ["medicube", "giftforher", "christmas"] }
```

**Two doors** (@shoppytokky2, 340k and 103k): a `slides` set whose first slide is a doors picture with a line over each door, using `texts`: `{ "image": "meme:doors-him.jpg", "landscape": true, "fit": "cover", "texts": [{ "text": "Getting her a boring gift she'll forget…", "at": 0.13, "x": 0.42, "width": 0.24, "size": 46 }, { "text": "Getting her a gift she'll never forget", "at": 0.13, "x": 0.66, "width": 0.24, "size": 46 }] }`. The door pictures are kept out of `memes.json` so meme sets never pick them; their label spots: doors-santa x 0.38 / 0.71, doors-him x 0.42 / 0.66, doors-her x 0.39 / 0.62 (width 0.2).

**"Mine's better"** (@trenton.giles17: 10m views on "What did you get your girlfriend for Christmas?", split screen, one gift against another): a `slides` set whose first slide is two pictures stacked with `split`, the usual boring gift as a flat grey panel with a big emoji, our product underneath, a question hook on top and a red VS on the line. Slide 2 names the boring gift's flaw and the fix ("A candle is gone in a week…" / "she'll wake up glowing with these all winter ✨"); slide 3 is the gift line and "link below 👇👇". No prices.

```json
{ "split": ["grey", "photo:0"], "texts": [
    { "text": "Be honest, what did you get your girlfriend?", "at": 0.08, "size": 60 },
    { "text": "🕯️", "at": 0.25, "size": 220 },
    { "text": "Another candle 😴", "at": 0.43, "size": 56 },
    { "text": "VS", "at": 0.5, "size": 60, "box": true },
    { "text": "Overnight glow masks ✨", "at": 0.565, "size": 56 } ] }
```

`split` takes two picture references (top, bottom); `"grey"` or a `"#rrggbb"` is a flat panel. Hooks that worked for him: "What did you get her/him for Christmas?", "Who got her the better gift?", "What's better, this or this?", "Last year's gift vs this year's gift".

**Scene hooks** (Dec 2026 deep dive: the 200k-3m gift slideshows open on a scene, not an ad). Three more slide types:

- `"comments": { "count": "2,418", "at": 0.45, "items": [{ "name": "jess.x", "text": "I can't afford to spend a fortune on my man this year", "likes": "18.2K" }, { "name": "megan_h", "text": "neither can I 😂", "likes": "9,104", "reply": true }] }` - a comment sheet over the lower part of the slide's picture (generic look). The comments are the *setup* only (a budget worry, "what do I get him"): never a review of the product, never a claim about it, no £ amounts.
- `"search": { "query": "when is christmas 2026", "answer": "Christmas Day is Friday 25 December. You've got **{daysToXmas}** left to stop pretending you've sorted her present." }` on `"image": "black"` - a phone web search with a short answer (generic look, no search-engine branding); `**…**` goes on a red pill.
- `"image": "mood"` / `"mood:<file>"` - one of our hook pictures from `moods/` with one quiet line ("If you found the woman you want to grow old with…").

`{daysToXmas}` / `{daysTo:2027-02-14}` in any text becomes "5 days" when the slide is drawn (the night before it posts). `plan` leaves out sets past their date: a `{daysToXmas}` set after 24 Dec, a `{daysTo:…}` set on or after its date, any set with `"until": "2026-12-24"` (UK date) past it, and any set with `"from": "2026-12-26"` before it (write the New Year sets ahead).

**Text styles.** `"style"` on a set (or a slide, or one of its `texts`): `"classic"` (default, big white text with a black outline), or the app's quieter looks, drawn smaller: `"whitebox"` (black text on white labels - the winners' favourite), `"plain"` (white with a soft shadow) and `"yellow"` (stacked yellow, for products aimed at women).

Slide fields: `{price}` in a text is replaced with the price line. `image` (`screenshot`, `photo` = next in turn, `photo:N`, `meme`, `meme:<file>`, `black`, or a path in this folder), `fit` (`cover`, `contain`, `product`, `fill`, `screenshot`; picked by default), `photoAt` (product fit: where the photo sits), `text`/`at`/`size` and `text2`/`at2`/`size2` (`at` = 0-1 down the frame), `texts` (extra lines, each with `text`, `at`, `x` = 0-1 across, `width` = 0-1 to wrap in, `size`, `box`), `box`/`box2` (white text on a red label, the shop "Someone's…" look), `landscape` (a 1600x900 slide), `circle` (ring the price), `sticker` (lay the screenshot's price bar on top), `dim` (darken 0-1).

## Playbook

### Dec 2026 deep dive (read this first)

From ~50 videos by slideshow affiliates with real numbers (@samtbf UK, @wrightac_ UK, @its.evancope $300k month, @coreyshops, Taro's account breakdowns) and 8 gift slideshows at 27k-1.2m views, against ours (median 350 views, nothing over 1k in 144 posts):

1. **Test many products, drop the duds.** Aim for `productTarget` (60) live products. Each auto-find run adds up to 10 new ones (commission > 0, sold count rising, under ~800 creators, a big brand's new listing with few videos is gold) with 4 sets each. `prune --go` before writing: 8+ posts over 2+ days with nothing over the winner bar → dropped. One product per set, and a day's posts spread across as many products as possible.
2. **Remake winners first and hard.** `winners` now counts anything from 3x our median (≥800): write the versions it asks for (5, or 10 from 5k), same product and pictures, new hook line, new caption. `plan` posts remakes first. Keep remaking a product that's selling even when a few versions flop.
3. **Open on a scene, not an ad.** At least half of every top-up uses the scene hooks and quiet text styles:
   - comment section: budget/indecision setup → "got him this instead" → "on a crazy Christmas sale, check the price in the basket 👇";
   - text-message chat (`chat`): "what do I get dad, he says he wants nothing" → product;
   - search countdown: "when is christmas" + `{daysToXmas}` → "get her something she'll actually use";
   - mood picture + one quiet emotional line: "If you found the woman you want to grow old with…" → "Get her this ❤️ a little reminder she'll carry everywhere" → "Get her this before someone else does ⬇️";
   - call out exactly who + their hobby or problem: "BOY MUMS 😱", "if your husband lives in the garage", "for the girl who's always cold" (not "for your uncle");
   - two paths: "the gift she'll forget" vs "the one she'll actually use";
   - emotional: "psa don't give him this unless you want him in tears".
   Use `"style": "whitebox"` or `"plain"` on these. 3-4 slides: hook → product in a real setting → why it's a good gift → CTA to the basket.
4. **Show the product for real.** Use `scene` pictures (in hand, in a car, on a bed, under the tree) for the product slides, not white-background packshots, once a product has them (`scene <product> --count 3` on the Mac, ~4 per product, checked by eye).
5. **Seasons.** `{daysToXmas}` sets stop on 24 Dec. From 26 Dec: New Year (gym, self-care, "new year new me", January sales, Blue Monday treats); from mid-January: Valentine's (`{daysTo:2027-02-14}`), then Mother's Day UK (`{daysTo:2027-03-07}`).
6. **Safety.** Our own pictures and words only: never screenshot another creator's slide and run it through AI (link removals and impersonation bans), no film stills or celebrities. Comments and chats are setups, never fake reviews. No prices (Dan's rule) outside the price lane: "on a crazy Christmas sale, check the price in the basket 👇" says it without a number. Slides take 12-48 hours to get pushed: judge a post after 2 days.

### Nov 2026

What we've learnt from the accounts doing it (Nov 2026):

- **@lztzy** (106k followers): ~40 posts a day, all 3-slide meme sets. Most get 200-500 views; about 1 in 10 breaks out (10k-250k). Breakouts: gaming chair 248k, Trespass fleece 66k, Azzaro 57k - gifts for men.
- **@samcomebackshop** (6.6k followers, a dedicated shop account): ~40 a day, scheduled on the quarter hour. Hits of 1-4.5M on a small account. 60% of posts are marked as ads, and likes are tiny compared with views, so brands look to be paying to push the affiliate posts that sell. Make posts a brand would want to put money behind.
- **@shoppytokky2** (UK, 12.4k followers, ~10 a day, 35 on Black Friday; 68% marked as ads, so brands are boosting his posts): **2 slides** - a relatable meme or hook, then a cosy at-home product shot with "claim your discount 👇". Best: 580k on a medicube mini gift kit ("Me running to get all the girls in the family this for Xmas…"), 89k/44k on an "I Love You Mummy" book *after* the sales ("From the little one who can't say it yet 🥺"). His price-drop posts mostly got 300-1.5k. Accept brands' ad-authorisation requests: that's free reach.
- **@nazshopfnds** (~18 a day, posted 1-4am so scheduled; 60% marked as ads): breakouts of 308k and 108k. The 308k one: a text chat as slide 1 ("i literally can't afford a gift for mum rn 😭" / "have you not seen the Christmas gift basket??"), then cosy (AI-looking) Christmas shots of the product, then "here's the discount ⬇️". Sells *a gift for someone*, which works after the sales end.
- **After Cyber Monday** prices went back up (Trespass £4.34 → £19.49, Myprotein advent £50 → £115.99): lead with the gift, not the price drop, and check prices daily.
- **Products:** big names at a price that makes people stop - the brand does the work. Pick from `find` by video sales, with commission (0% = no open affiliate plan). Take the screenshot when the voucher, "lowest price" badge and sold count show.
- **Formats that work:**
  - Meme / screenshot with the price circled / product: "Me after missing the Azzaro sale…", "Lowest it's been all year 😭", "Perfect gift for him 🎁 … on sale here 👇👇".
  - Problem → myth → fix → price: "How to genuinely unf**k your teeth" / "Get RID of the whitening strips (they don't work)" / the product with labels / old prices ❌ new prices ✅ "Claim discount!" (2.3M).
  - Glow-up list: "How to go from a 6 to a 9" / 1. get rid of this… / 2. and this… / 3. AND THIS… / the product (1.8M).
  - Faceless stat story: calm photos, one surprising stat per slide, the product as the fix (4.5M on a book bundle).
  - The price bar as a sticker on a real product photo instead of its own slide.
- **Volume:** 5-15 posts per product, every one a different meme, line and sound. Spread them through the day.
- **When to stop:** 12 posts with nothing over 2k → drop. Anything over 10k → 10 more variations straight away.
- **Remake winners first** (@trenton.giles17: "one viral video can turn into 10"). Before writing new sets, run `winners`: for each set it lists, write the versions it asks for, a copy of the set with `"variantOf": "<set id>"`, the same product, format and pictures, and a new hook / first line and caption (each caption must differ, so the report can tell them apart). Then try the winning format on similar products. Fresh product sets come after that.
- **Captions:** a few words at most. Hashtags: brand, product type, the moment.

**No prices on slides (default, `"priceOnSlides": false` in config.json).** Prices on TikTok Shop change by the hour (Krispy Kreme whey went £14.49 → £16.99 in an hour on 3 Dec), posts are scheduled hours ahead and stay up for years, and TikTok Shop gives violations for prices that no longer exist (Dan has had them on two-year-old videos). The product link shows the live price. So: no £, no "x% off", no "on sale"/"lowest price"/"voucher" claims in slide text or captions. `{price}` in a slide is dropped (or becomes "link below 👇👇"). Set `priceOnSlides` to true only for a post going up straight away, and then the price is checked against the showcase before posting.

**The price lane (sale days only).** Price posts ("Someone's f\*cked up the price 😭", "£19 ❌ now £12.78 ✅") are sets with `"lane": "flash"`. They are never planned or scheduled ahead: on a day listed in `config.json` → `flash.days` (UK date; 12.12 to start), the scheduler runs `flash --go` at 09:05, 11:05, 13:35, 16:05, 18:35 and 20:35, and each run posts at most one, live (`flash.perDay`, 6):
- fresh prices for the products with price sets (the shop page for the "was" price, then the showcase for what buyers pay and whether it's in stock);
- only a product at least `flash.minDiscount`% off (15) - no real discount, no price post;
- the product with the fewest price posts that day, biggest discount first; at most `flash.perDay` (6) a day;
- the slides drawn with that price, and checked against the showcase again as it posts;
- after `flash.hideAfterHours` (48) the nightly run sets it to "Only me" (`hide`). If it can't, it notifies and emails which posts to switch by hand.
Urgency lines that can't go out of date only ("Order soon for Christmas"), never "almost sold out". On any other day `flash` does nothing. `hide --test "<caption>"` opens a post's Privacy menu and closes it again, changing nothing.

**Keep the account safe:** don't say it's sold out, a pricing mistake or ending when it isn't (TikTok Shop gives violation points for misleading content, and the ASA can act). Our own reaction photos are safer than celebrity stills. Brand product photos are fine for affiliates; other creators' photos aren't. Use a dedicated shop account so the volume doesn't touch the main UGC account. This peaks Black Friday → Christmas.
