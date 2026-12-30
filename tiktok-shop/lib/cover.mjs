/* The sums behind `cover` (keeping every day at perDay posts): which posts belong to which day, what's missing, and
   when the missing ones go. No browser and no files here, so it can be tested: node --test tiktok-shop/lib */

const norm = (t) => String(t ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/** The UK date ("2026-12-21") and time ("17:30") of a moment. */
export function ukParts(ms) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(ms))
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export const nextDay = (day, n = 1) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** How many posts each UK day has, live and scheduled. */
export function perDayCounts(posts) {
  const out = {};
  for (const p of posts) out[ukParts(p.at).day] = (out[ukParts(p.at).day] ?? 0) + 1;
  return out;
}

/** Times for `need` more posts on a day, spread between `from` and `to` in 5-minute steps, at least `gap` minutes apart
    and never on a time already `taken`. Fewer than `need` come back when there isn't the room. */
export function slots({ need, from, to, taken = [], gap = 10 }) {
  const start = Math.ceil(mins(from) / 5) * 5;
  const end = Math.floor(mins(to) / 5) * 5;
  if (need <= 0 || start > end) return [];
  const used = new Set(taken.map((t) => Math.round(mins(t) / 5) * 5));
  const n = Math.min(need, Math.floor((end - start) / gap) + 1);
  const step = n > 1 ? (end - start) / (n - 1) : 0;
  const out = [];
  for (let i = 0; i < n; i++) {
    const want = Math.round((start + step * i) / 5) * 5;
    // The free 5-minute step nearest the one we want.
    for (let d = 0; d <= end - start; d += 5) {
      const free = [want + d, want - d].find((m) => m >= start && m <= end && !used.has(m));
      if (free === undefined) continue;
      used.add(free);
      out.push(free);
      break;
    }
  }
  return out.sort((a, b) => a - b).map(clock);
}

const SEASONAL = /christmas|xmas|santa|stocking|advent|\bfestive\b|🎄|🎅/i;
/** A set that only makes sense before Christmas. */
export const isSeasonal = (set) => SEASONAL.test(JSON.stringify(set));
const afterChristmas = (day) => day.slice(5) > "12-25" || day.slice(5) < "10-15";

/** Whether a set is out of its dates on `date` (UK YYYY-MM-DD): before its "from", after its "until", or a countdown
    line that has run out. */
export const expired = (set, date) => {
  if (set.until && date > set.until) return true;
  if (set.from && date < set.from) return true;
  const text = JSON.stringify(set);
  if (text.includes("{daysToXmas}") && date.slice(5) > "12-24") return true;
  for (const [, d] of text.matchAll(/\{daysTo:(\d{4}-\d{2}-\d{2})\}/g)) if (date >= d) return true;
  return false;
};

/** Remakes of winners (variantOf) first, then the scene-hook sets (quiet text styles, comments, search, mood and scene
    pictures: the Dec 2026 formats), then the rest in the order they were written. */
const sceneHook = (st) => Boolean(st.style) || (st.slides ?? []).some((x) => x.style || x.comments || x.search || String(x.image ?? "").startsWith("mood") || String(x.image ?? "").startsWith("scene"));
const rank = (st) => (st.variantOf ? 0 : sceneHook(st) ? 1 : 2);

/** The next `n` unposted sets for a day, round-robin across products we can post (a product's `weight` = sets per round),
    products with remakes first. Sets out
    of their dates are left out; from Boxing Day, sets that mention Christmas go last: only if there's nothing else.
    `skip` holds set ids not to use. */
export function pickSets(products, n, day, skip = new Set()) {
  const rounds = (want) => {
    const queues = products
      .filter((p) => p.status !== "dropped" && p.inShowcase !== false)
      .map((p) => ({ p, sets: (p.sets ?? []).filter((s) => !s.posted && s.lane !== "flash" && !skip.has(s.id) && !expired(s, day) && want(s)).sort((a, b) => rank(a) - rank(b)) }))
      .sort((a, b) => Number(!a.sets[0]?.variantOf) - Number(!b.sets[0]?.variantOf));
    const out = [];
    // A product with `weight` (the ones that make sales) gets that many sets per round instead of one.
    while (queues.some((q) => q.sets.length))
      for (const q of queues) for (let i = 0; i < Math.max(1, Number(q.p.weight) || 1) && q.sets.length; i++) out.push({ product: q.p.id, set: q.sets.shift().id });
    return out;
  };
  const picks = afterChristmas(day) ? [...rounds((s) => !isSeasonal(s)), ...rounds(isSeasonal)] : rounds(() => true);
  return picks.slice(0, n);
}

/** Unposted sets that TikTok already has (a run that died between posting and noting it down), matched by caption.
    A caption shared with a set we know was posted says nothing, so it's left alone. */
export function alreadyOnTikTok(products, posts, captionOf) {
  const live = new Set(posts.map((p) => norm(p.caption)));
  const sets = products.flatMap((p) => p.sets ?? []);
  const known = new Set(sets.filter((s) => s.posted).map((s) => norm(captionOf(s))));
  return sets.filter((s) => !s.posted && norm(captionOf(s)) && live.has(norm(captionOf(s))) && !known.has(norm(captionOf(s))));
}
