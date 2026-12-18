"use client";

import Link from "next/link";
import { useState, useRef, useEffect, Fragment } from "react";

const NAV = [
  { href: "#brands", label: "Brands" },
  { href: "#work", label: "Work" },
  { href: "#niches", label: "Niches" },
  { href: "#process", label: "Process" },
  { href: "#duo", label: "Duo" },
  { href: "#contact", label: "Contact" },
];

const STATS = [
  { prefix: "£", target: 150, suffix: "k+", label: "Generated · one brand, 9 months" },
  { prefix: "", target: 50, suffix: "+", label: "Brands worked with worldwide" },
  { prefix: "", target: 5, suffix: "+", label: "Years in marketing + content" },
  { prefix: "", target: 48, suffix: "h", label: "Concept turnaround" },
];

/* `whiteAsset` marks logo files that are white/knocked-out versions - they get
   rendered black on the white brand tiles until a full-colour file replaces them. */
const FEATURED_BRANDS: { name: string; logo: string; whiteAsset?: boolean }[] = [
  { name: "Puma", logo: "/logos/puma.png", whiteAsset: true },
  { name: "Shark", logo: "/logos/shark.png" },
  { name: "National Express", logo: "/logos/national-express.svg" },
  { name: "Manchester City", logo: "/logos/mancity.webp" },
  { name: "Coors", logo: "/logos/coors.webp" },
  { name: "Sure", logo: "/logos/sure.jpg" },
  { name: "Cazoo", logo: "/logos/cazoo.svg" },
  { name: "TOM", logo: "/logos/tom.svg" },
  { name: "Aptamil", logo: "/logos/aptamil.svg" },
  { name: "Mazuma", logo: "/logos/mazuma.jpg" },
  { name: "MyProtein", logo: "/logos/myprotein.png", whiteAsset: true },
  { name: "Huel", logo: "/logos/huel.png" },
  { name: "Fussy", logo: "/logos/fussy.png" },
  { name: "HelpBnk", logo: "/logos/helpbnk.webp" },
  { name: "Neutonic", logo: "/logos/neutonic.png", whiteAsset: true },
  { name: "Canva", logo: "/logos/canva.webp" },
  { name: "P&O Ferries", logo: "/logos/po-ferries.jpg" },
  { name: "Cuvva", logo: "/logos/cuvva.svg" },
  { name: "B&M", logo: "/logos/bm-color.png" },
  { name: "Chilly's", logo: "/logos/chillys-color.png" },
  { name: "Grenade", logo: "/logos/grenade.png" },
  { name: "Avios", logo: "/logos/avios.png" },
  { name: "Harry's", logo: "/logos/harrys-color.svg" },
  { name: "Tide", logo: "/logos/tide.jpg" },
  { name: "Anker", logo: "/logos/anker.png", whiteAsset: true },
  { name: "Whatnot", logo: "/logos/whatnot-color.png" },
  { name: "Tembo", logo: "/logos/tembo-color.png" },
  { name: "Zable", logo: "/logos/zable-color.png" },
  { name: "Parcel2Go", logo: "/logos/parcel2go.png" },
  { name: "OneFamily", logo: "/logos/onefamily.png" },
  { name: "Grape Tree", logo: "/logos/grapetree.webp" },
  { name: "STILL G.I.N.", logo: "/logos/still-gin.webp" },
  { name: "Loop", logo: "/logos/loop.webp" },
  { name: "Strike", logo: "/logos/strike.webp" },
  { name: "CarLoans365", logo: "/logos/carloans365.webp" },
  { name: "JustFloow", logo: "/logos/justfloow-color.webp" },
  { name: "Spoon Cereals", logo: "/logos/spoon-color.png" },
  { name: "Applied Nutrition", logo: "/logos/applied-nutrition.png", whiteAsset: true },
  { name: "Warrior Supplements", logo: "/logos/warrior.png", whiteAsset: true },
  { name: "Wellgard", logo: "/logos/wellgard.png", whiteAsset: true },
  { name: "Card Factory", logo: "/logos/cardfactory.png" },
  { name: "The Scent Reserve", logo: "/logos/scent-reserve.png" },
  { name: "Our Story Magic", logo: "/logos/our-story-magic.png" },
  { name: "Logitech", logo: "/logos/logitech.svg" },
  { name: "Freebuff", logo: "/logos/freebuff.svg" },
];

const SERVICES = [
  {
    n: "01",
    title: "Concept + script",
    body: "I write the hook, the body and the CTA. Performance-tested structure, not vibes.",
    points: ["Hook development", "Audience research", "Conversion structure"],
  },
  {
    n: "02",
    title: "Filming",
    body: "Mobile-first, lit and framed for paid social. Multi-hook variations on request.",
    points: ["Talk-to-camera", "Product demos", "Problem-solution"],
  },
  {
    n: "03",
    title: "Editing",
    body: "Cuts, captions, B-roll, sound design. Delivered ready to push as an ad.",
    points: ["Retention pacing", "Burned-in captions", "Sound design"],
  },
  {
    n: "04",
    title: "Multi-platform",
    body: "TikTok, Reels, Meta + YouTube Shorts. Aspect ratios sorted on delivery.",
    points: ["Ad variations", "Aspect ratios", "Hook iterations"],
  },
];

const NICHES = [
  { name: "Supplements & health", note: "Protein, longevity, sleep, gut" },
  { name: "Fitness & wellness", note: "Apps, equipment, recovery" },
  { name: "Productivity & SaaS", note: "Where my marketing brain is a moat" },
  { name: "Personal finance", note: "Investing apps, money tools, banking" },
  { name: "Home & lifestyle", note: "Home goods, family setup, everyday gear" },
  { name: "Family & parenting", note: "Couple, family and his-and-hers - solo or with my wife" },
];

const REASONS = [
  {
    title: "Marketing-trained.",
    body: "5+ years in performance marketing, currently leading creative on a 7-figure UK supplement brand. I think in CTRs, hooks and three-second openers - and the numbers back it up.",
  },
  {
    title: "Your demographic, not a stand-in.",
    body: "If your customer is a working male in his late 20s or 30s - fitness, supplements, tech, finance, SaaS, dad-and-business brands - I'm already there.",
  },
  {
    title: "Husband-wife duo available.",
    body: "Need couple POV, family demos or his-and-hers content? My wife creates too. Book us together and skip the casting call.",
  },
  {
    title: "UK-based, fast turnarounds.",
    body: "48-hour concept turnaround, 3-5 days to delivered cuts. I run a business - I treat your deadlines like one.",
  },
];

type WorkItem = {
  category: string;
  title: string;
  videoSrc: string;
  stat?: string;
};

const WORK: WorkItem[] = [
  { category: "Cazoo", title: "Rules of quiet luxury: dad edition - hero ad", videoSrc: "/work/cazoo-quiet-luxury.mp4" },
  { category: "TOM", title: "Life insurance isn't for old people - paid social", videoSrc: "/work/tom-life-insurance.mp4" },
  { category: "Fussy", title: "I got my wife deodorant for Christmas - paid social", videoSrc: "/work/fussy-wife-present.mp4" },
  { category: "Mazuma", title: "Trading in old tech for Christmas - paid social", videoSrc: "/work/mazuma-santa-note.mp4" },
  { category: "Tembo", title: "Two first-time buyers - with vs without Tembo", videoSrc: "/work/tembo-first-time-buyers.mp4" },
  { category: "Aptamil", title: "A dad's top 3 newborn recommendations", videoSrc: "/work/aptamil-dads.mp4" },
  { category: "SunBooster", title: "The desk upgrade I'd defend in a meeting", videoSrc: "/work/sunbooster.mp4" },
  {
    category: "HelpBnk",
    title: "World's biggest business competition - part one",
    videoSrc: "/work/helpbnk-competition.mp4",
  },
  {
    category: "HelpBnk",
    title: "World's biggest business competition - part two",
    videoSrc: "/work/helpbnk-competition-2.mp4",
  },
  { category: "Shark", title: "CryoGlow Clinic - at-home skincare", videoSrc: "/work/shark-cryoglow.mp4" },
  { category: "The Scent Reserve", title: "Best fragrances on a budget", videoSrc: "/work/scent-reserve-1.mp4" },
  { category: "Cuvva", title: "Car insurance for a family of 5 - paid social", videoSrc: "/work/cuvva-7-seater.mp4" },
  { category: "Our Story Magic", title: "Christmas gift app - paid social", videoSrc: "/work/our-story-magic.mp4" },
  { category: "The Scent Reserve", title: "Tuscan Leather dupe - fragrance review", videoSrc: "/work/scent-reserve-2.mp4" },
  { category: "Sure", title: "Man City - Manchester derby concept", videoSrc: "/work/sure-derby.mp4" },
  { category: "Grenade", title: "Oreo protein powder launch", videoSrc: "/work/grenade-oreo.mp4" },
  { category: "Strike", title: "Electrolytes - paid social", videoSrc: "/work/strike-electrolytes.mp4" },
  { category: "Fussy", title: "Natural deodorant - new campaign", videoSrc: "/work/fussy-2.mp4" },
  { category: "STILL G.I.N.", title: "Cocktail giveaway ad - paid social", videoSrc: "/work/still-gin-giveaway.mp4" },
  { category: "Canva", title: "Six-second CV template - screen demo", videoSrc: "/work/canva-cv-template.mp4" },
  { category: "Avios", title: "Flight rewards explainer", videoSrc: "/work/avios-flights.mp4" },
  { category: "Canva", title: "Removing people from holiday photos - app demo", videoSrc: "/work/canva-photo-app.mp4" },
  { category: "Loop", title: "Bike mount - product demo", videoSrc: "/work/loop-bike-mount.mp4" },
  { category: "Grape Tree", title: "4pm snack swap - lifestyle", videoSrc: "/work/grapetree-snack-swap.mp4" },
  { category: "Coors", title: "Summer heat check - social", videoSrc: "/work/coors-heat-check.mp4" },
  { category: "Coors", title: "Cold-activated can demo", videoSrc: "/work/coors-cold-can.mp4" },
  { category: "Fussy", title: "Airport travel testimonial ad", videoSrc: "/work/fussy-airport.mp4" },
  { category: "Parcel2Go", title: "Parcel delivery app - paid social", videoSrc: "/work/parcel2go.mp4" },
  { category: "Avios", title: "Loyalty rewards - paid social", videoSrc: "/work/avios.mp4" },
  { category: "Zable", title: "Car finance - paid social", videoSrc: "/work/zable.mp4" },
  { category: "Spoon Cereals x Manilife", title: "Cereal collab - lifestyle", videoSrc: "/work/spoon-manilife.mp4" },
  { category: "Whatnot", title: "Live selling platform - paid social", videoSrc: "/work/whatnot.mp4" },
  { category: "B&M", title: "90s/00s birthday buffet - lifestyle", videoSrc: "/work/bm2.mp4" },
  { category: "Fussy", title: "Natural deodorant - paid social", videoSrc: "/work/fussy.mp4" },
  { category: "Harry's", title: "Men's grooming - paid social", videoSrc: "/work/harrys.mp4" },
  { category: "OneFamily", title: "Savings & investments - paid social", videoSrc: "/work/onefamily.mp4" },
  { category: "CarLoans365", title: "Car finance - paid social", videoSrc: "/work/carloans365.mp4" },
  { category: "Inckd", title: "Tattoo booking app - paid social", videoSrc: "/work/inckd.mp4" },
  {
    category: "JustFloow",
    title: "Organic Facebook reel - top performer",
    videoSrc: "/work/fb-reel.mp4",
    stat: "2M+ organic views · £55k+ generated",
  },
  {
    category: "JustFloow",
    title: "Supplement reel - Facebook",
    videoSrc: "/work/justfloow.mp4",
    stat: "1M+ organic views · £40k+ generated",
  },
  { category: "Puma", title: "Sportswear showcase", videoSrc: "/work/puma.mp4", stat: "High GMV TikTok Shop" },
  { category: "Neutonic", title: "Nootropic drink - long-term partner", videoSrc: "/work/neutonic.mp4", stat: "Paid UGC partnership" },
  { category: "Tech", title: "4-in-1 charging cable", videoSrc: "/work/cable.mp4", stat: "Top-selling UGC piece" },
  { category: "Hitch", title: "Bottle + coffee mug - street interview", videoSrc: "/work/hitch.mp4", stat: "Street interview UGC style" },
  { category: "B&M", title: "90s/00s birthday buffet - lifestyle", videoSrc: "/work/bm.mp4" },
];

const PROCESS = [
  { n: "01", title: "Brief", body: "Send me the product + a sentence on the angle. Or just the product - I'll handle the rest." },
  { n: "02", title: "Concept", body: "Within 48 hours: script, hook variations, shot list. We lock direction before I film." },
  { n: "03", title: "Film + edit", body: "3-5 days. Mobile-first, paid-ad ready, captions burned in, audio mixed." },
  { n: "04", title: "Deliver", body: "Final cuts, raw footage on request, 2 rounds of revisions included." },
];

export default function Home() {
  return (
    <>
      <AuroraGlow />

      <header className="sticky top-0 z-50 backdrop-blur-md bg-[color:var(--bg)]/75 border-b border-[color:var(--border)]">
        <div className="mx-auto max-w-[1440px] flex items-center justify-between px-6 lg:px-10 py-4">
          <Link href="/" className="font-semibold tracking-tight text-[color:var(--text)]">
            Dan Nightingale<span className="text-[color:var(--accent)]">.</span>
          </Link>
          <nav className="hidden md:flex items-center gap-6 text-sm text-[color:var(--text-muted)]">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="hover:text-[color:var(--text)] transition-colors">
                {n.label}
              </a>
            ))}
          </nav>
          <a
            href="#contact"
            className="text-sm font-medium px-4 py-2 rounded-full bg-[color:var(--accent)] text-[color:var(--bg)] hover:bg-[color:var(--accent-hover)] transition-colors"
          >
            Work with me
          </a>
        </div>
      </header>

      {/* ---------------- HERO ---------------- */}
      <section className="relative overflow-hidden">
        <div className="relative mx-auto max-w-[1440px] px-6 lg:px-10 pt-5 sm:pt-16 lg:pt-24 pb-10">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[color:var(--text-muted)] mb-4 sm:mb-8">
            <span className="size-1.5 rounded-full bg-[color:var(--accent)] animate-pulse" />
            Available for new briefs
          </div>

          <div className="grid lg:grid-cols-[1fr_0.9fr] gap-5 sm:gap-10 lg:gap-16 items-center lg:min-h-[560px]">
            <div className="flex flex-col justify-center order-2 lg:order-1">
              <h1 className="font-display text-[2.75rem] sm:text-6xl lg:text-7xl xl:text-[5.5rem]">
                <KineticText text="Dan Nightingale" className="block" />
                <span className="block">
                  <KineticText text="UGC " delay={220} />
                  <KineticText text="creator" delay={220} className="text-[color:var(--accent)]" />
                </span>
              </h1>
              <Reveal delay={160}>
                <p className="mt-5 sm:mt-8 text-lg sm:text-xl font-medium leading-snug text-[color:var(--text)] max-w-xl">
                  Marketing-trained UGC for fitness, family and lifestyle brands - written, filmed and
                  edited to <span className="font-display text-[color:var(--accent)]">convert</span>, not
                  just look good.
                </p>
              </Reveal>
              <Reveal delay={240}>
                <div className="mt-6 sm:mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <HeroLink href="https://www.tiktok.com/@dannightingxle.ugc" label="TikTok" handle="@dannightingxle.ugc" />
                  <HeroLink href="https://www.instagram.com/dannightingxle.ugc" label="Instagram" handle="@dannightingxle.ugc" />
                  <HeroLink href="mailto:hello@dannightingxle.com?subject=UGC brief" label="Email" handle="hello@dannightingxle.com" />
                </div>
              </Reveal>
            </div>
            <Reveal delay={180} className="order-1 lg:order-2 w-full lg:h-full">
              <div className="relative h-full rounded-2xl overflow-hidden border border-[color:var(--border)] bg-[color:var(--bg-card)] aspect-[4/3] sm:aspect-[16/10] lg:aspect-auto lg:min-h-[560px] shadow-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/dan-family.jpg"
                  alt="Dan Nightingale"
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{ objectPosition: "center 70%" }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-4 left-4 inline-flex items-center gap-2 text-[11px] uppercase tracking-wider text-white/90 bg-black/45 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                  <span className="size-1.5 rounded-full bg-[color:var(--accent)]" /> Dan Nightingale
                </div>
              </div>
            </Reveal>
          </div>
        </div>

      </section>

      {/* ---------------- (01) BRANDS ---------------- */}
      <section id="brands" className="section-glow relative scroll-mt-20 bg-white">
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-24">
          <Reveal>
            <div className="flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-neutral-500">
              <span className="font-mono text-[color:var(--accent)]">(01)</span>
              <span className="h-px w-8 bg-neutral-300" />
              <span>Brands</span>
            </div>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="font-display mt-5 text-4xl sm:text-5xl lg:text-6xl text-neutral-950 max-w-3xl">
              Brands I&apos;ve <em className="text-[color:var(--accent)]">worked</em> with.
            </h2>
          </Reveal>
          {/* Mobile: 3-row horizontal swipe carousel. sm+: compact grid that fits one screen. */}
          <Reveal delay={140}>
            <div className="mt-8 sm:mt-10 -mx-6 px-6 sm:mx-0 sm:px-0">
              <div className="grid grid-flow-col grid-rows-3 auto-cols-[minmax(136px,40vw)] gap-2.5 overflow-x-auto snap-x pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid-flow-row sm:grid-rows-none sm:auto-cols-auto sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 sm:gap-3 sm:overflow-visible sm:pb-0">
                {FEATURED_BRANDS.map((b) => (
                  <LogoTile key={b.name} name={b.name} logo={b.logo} whiteAsset={b.whiteAsset} />
                ))}
              </div>
              <div className="mt-2 text-[11px] uppercase tracking-wider text-neutral-400 sm:hidden">
                Swipe for more →
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------------- (02) COMMITMENT + STATS ---------------- */}
      <section className="relative mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-28 lg:py-32">
        <Reveal>
          <SectionLabel n="(02)">My commitment</SectionLabel>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="font-display mt-5 text-4xl sm:text-6xl lg:text-7xl max-w-4xl">
            UGC that&apos;s <em className="text-[color:var(--accent)]">built to convert</em>, driven by a real
            marketing brain.
          </h2>
        </Reveal>
        <div className="mt-16 grid grid-cols-2 lg:grid-cols-4 gap-px bg-[color:var(--border)] rounded-2xl overflow-hidden border border-[color:var(--border)]">
          {STATS.map((s, i) => (
            <Reveal key={s.label} delay={i * 90} className="bg-[color:var(--bg-elevated)] p-6 lg:p-8">
              <div className="font-display text-5xl sm:text-6xl lg:text-7xl text-[color:var(--text)]">
                <CountUp prefix={s.prefix} target={s.target} suffix={s.suffix} />
              </div>
              <div className="mt-3 text-xs uppercase tracking-wider text-[color:var(--text-dim)] leading-relaxed">
                {s.label}
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------------- (03) WORK ---------------- */}
      <section id="work" className="light section-glow relative bg-[color:var(--bg-elevated)]">
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-28 lg:py-32">
          <div className="flex items-end justify-between flex-wrap gap-4 mb-14">
            <div>
              <Reveal>
                <SectionLabel n="(03)">Portfolio</SectionLabel>
              </Reveal>
              <Reveal delay={80}>
                <h2 className="font-display mt-5 text-4xl sm:text-6xl lg:text-7xl">
                  Latest <em className="text-[color:var(--accent)]">works</em>.
                </h2>
              </Reveal>
            </div>
            <Reveal delay={160}>
              <p className="text-sm text-[color:var(--text-dim)] max-w-md">
                Hand-picked highlights. Brand-specific case studies and full client deliverables available on request.
              </p>
            </Reveal>
          </div>
          {/* Not wrapped in <Reveal>: fading in the whole carousel as one
              animated layer was part of what crashed phones on reaching it. */}
          <WorkCarousel items={WORK} />
        </div>
      </section>

      {/* ---------------- (04) WHY ME ---------------- */}
      <section className="relative mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-28 lg:py-32">
        <Reveal>
          <SectionLabel n="(04)">Why me</SectionLabel>
        </Reveal>
        <div className="mt-5 grid lg:grid-cols-2 gap-12 lg:gap-20 items-start">
          <Reveal delay={80}>
            <h2 className="font-display text-4xl sm:text-6xl lg:text-7xl">
              Most creators are great on camera. Few know how an ad actually <em className="text-[color:var(--accent)]">works</em>.
            </h2>
          </Reveal>
          <div className="space-y-8 lg:pt-4">
            {REASONS.map((r, i) => (
              <Reveal key={r.title} delay={i * 100}>
                <div className="border-l-2 border-[color:var(--accent)] pl-5">
                  <div className="text-lg font-medium text-[color:var(--text)]">{r.title}</div>
                  <p className="mt-2 text-[color:var(--text-muted)] leading-relaxed">{r.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- (05) SERVICES ---------------- */}
      <section className="light section-glow relative bg-[color:var(--bg-elevated)]">
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-28 lg:py-32">
          <Reveal>
            <SectionLabel n="(05)">Services</SectionLabel>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="font-display mt-5 text-4xl sm:text-6xl lg:text-7xl max-w-3xl">
              Full-service UGC - brief in, <em className="text-[color:var(--accent)]">ad-ready</em> file out.
            </h2>
          </Reveal>
          <div className="mt-16 border-t border-[color:var(--border)]">
            {SERVICES.map((s, i) => (
              <Reveal key={s.title} delay={i * 70}>
                <div className="group grid md:grid-cols-[auto_1fr_1.2fr] gap-4 md:gap-10 items-baseline py-8 border-b border-[color:var(--border)] hover:bg-[color:var(--bg-card)]/40 transition-colors px-2 -mx-2 rounded-lg">
                  <div className="font-mono text-sm text-[color:var(--accent)]">{s.n}</div>
                  <h3 className="font-display text-3xl sm:text-4xl text-[color:var(--text)]">{s.title}</h3>
                  <div>
                    <p className="text-[color:var(--text-muted)] leading-relaxed max-w-md">{s.body}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {s.points.map((p) => (
                        <span
                          key={p}
                          className="text-xs uppercase tracking-wider px-3 py-1.5 rounded-full border border-[color:var(--border-strong)] text-[color:var(--text-dim)]"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- NICHES ---------------- */}
      <section id="niches" className="relative mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-28 lg:py-32">
        <Reveal>
          <SectionLabel n="(06)">Niches</SectionLabel>
        </Reveal>
        <Reveal delay={80}>
          <h2 className="font-display mt-5 text-4xl sm:text-6xl lg:text-7xl max-w-3xl">
            Where I&apos;m <em className="text-[color:var(--accent)]">strongest</em>.
          </h2>
        </Reveal>
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {NICHES.map((n, i) => (
            <Reveal key={n.name} delay={i * 70}>
              <div className="hover-lift h-full p-6 rounded-2xl border border-[color:var(--border)] bg-[color:var(--bg-card)]">
                <div className="text-base font-medium text-[color:var(--text)]">{n.name}</div>
                <div className="mt-2 text-sm text-[color:var(--text-dim)]">{n.note}</div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------------- PROCESS ---------------- */}
      <section id="process" className="light section-glow relative bg-[color:var(--bg-elevated)]">
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-28 lg:py-32">
          <Reveal>
            <SectionLabel n="(07)">Process</SectionLabel>
          </Reveal>
          <Reveal delay={80}>
            <h2 className="font-display mt-5 text-4xl sm:text-6xl lg:text-7xl max-w-3xl">
              From brief to ad-ready file in under a <em className="text-[color:var(--accent)]">week</em>.
            </h2>
          </Reveal>
          <div className="mt-16 grid md:grid-cols-2 lg:grid-cols-4 gap-px bg-[color:var(--border)] rounded-2xl overflow-hidden border border-[color:var(--border)]">
            {PROCESS.map((p, i) => (
              <Reveal key={p.n} delay={i * 90} className="bg-[color:var(--bg-card)] p-6 lg:p-8">
                <div className="text-xs font-mono text-[color:var(--accent)] tracking-wider mb-4">{p.n}</div>
                <div className="font-display text-2xl text-[color:var(--text)] mb-2">{p.title}</div>
                <p className="text-sm text-[color:var(--text-muted)] leading-relaxed">{p.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- DUO ---------------- */}
      <section id="duo" className="relative mx-auto max-w-[1440px] px-6 lg:px-10 py-20 sm:py-28 lg:py-32">
        <Reveal>
          <SectionLabel n="(08)">The duo</SectionLabel>
        </Reveal>
        <div className="mt-5 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <Reveal delay={80}>
              <h2 className="font-display text-4xl sm:text-6xl lg:text-7xl">
                Two creators, one brief, <em className="text-[color:var(--accent)]">half</em> the headache.
              </h2>
            </Reveal>
            <Reveal delay={160}>
              <p className="mt-6 text-lg text-[color:var(--text-muted)] leading-relaxed">
                My wife is a UGC creator too. If your product needs a couple POV, a family demo, his-and-hers, or paired content across two demographics - book us as a duo.
              </p>
            </Reveal>
            <Reveal delay={220}>
              <p className="mt-4 text-[color:var(--text-muted)] leading-relaxed">
                One brief. One invoice. Two creators who actually know each other (and your product by the end of it). Perfect for parenting brands, home goods, fitness, travel, wellness.
              </p>
            </Reveal>
            <Reveal delay={280}>
              <a
                href="#contact"
                className="mt-8 inline-flex items-center gap-2 text-base font-medium px-6 py-3 rounded-full bg-[color:var(--accent)] text-[color:var(--bg)] hover:bg-[color:var(--accent-hover)] transition-colors"
              >
                Brief the duo
              </a>
            </Reveal>
          </div>
          <Reveal delay={140}>
            <div className="relative">
              <div className="grid grid-cols-2 gap-4">
                <DuoCard label="Dan" tag="Marketing-trained" tagline="Dad / business / fitness / SaaS" photo="/duo/dan.jpg" />
                <DuoCard label="Lydia" tag="Mum creator" tagline="Mum / beauty / wellness / home" photo="/duo/wife.jpg" />
              </div>
              <div className="absolute -inset-px rounded-2xl border border-[color:var(--accent)] opacity-20 pointer-events-none" />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------------- CONTACT ---------------- */}
      <section id="contact" className="light section-glow relative bg-[color:var(--bg-elevated)] overflow-hidden">
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 pt-20 sm:pt-28 lg:pt-36 pb-12 sm:pb-20 lg:pb-24">
          <Reveal>
            <SectionLabel n="(09)">Contact</SectionLabel>
          </Reveal>
          <h2 className="font-display mt-6 text-[13vw] lg:text-[10vw] leading-[0.9] tracking-[-0.02em]">
            <KineticText text="Get in touch" />
          </h2>
          <div className="mt-12 grid lg:grid-cols-2 gap-12 items-start">
            <Reveal delay={100}>
              <p className="text-lg text-[color:var(--text-muted)] leading-relaxed max-w-lg">
                Tell me what you&apos;re selling, who it&apos;s for, and any creative direction you&apos;ve already got. I&apos;ll come back within 24 hours with concepts or an honest &ldquo;this isn&apos;t a fit.&rdquo;
              </p>
            </Reveal>
            <div className="space-y-4">
              <Reveal delay={140}>
                <a
                  href="mailto:hello@dannightingxle.com?subject=UGC brief"
                  className="hover-lift block p-6 rounded-2xl bg-white text-[color:var(--bg)] shadow-lg"
                >
                  <div className="text-xs uppercase tracking-wider text-black/50 mb-2">Email</div>
                  <div className="text-lg font-semibold text-black">hello@dannightingxle.com</div>
                  <div className="mt-1 text-sm text-black/60">Best for briefs, quotes and pitches.</div>
                </a>
              </Reveal>
              <Reveal delay={200}>
                <div className="grid sm:grid-cols-2 gap-4">
                  <SocialCard label="TikTok" handle="@dannightingxle.ugc" href="https://www.tiktok.com/@dannightingxle.ugc" />
                  <SocialCard label="Instagram" handle="@dannightingxle.ugc" href="https://www.instagram.com/dannightingxle.ugc" />
                </div>
              </Reveal>
              <Reveal delay={240}>
                <SocialCard
                  label="Also on TikTok"
                  handle="@dansdailydeals"
                  href="https://www.tiktok.com/@dansdailydeals"
                />
              </Reveal>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- FOOTER MARQUEE ---------------- */}
      <div className="border-t border-[color:var(--border)] bg-[color:var(--bg-elevated)]/70 py-8 sm:py-12 overflow-hidden">
        <Marquee duration={40} gap="3rem">
          {["Dan Nightingale", "UGC Creator", "Fitness", "Family", "Lifestyle", "Paid social", "Organic"].map(
            (t, i) => (
              <span
                key={i}
                className="font-display text-4xl sm:text-7xl text-[color:var(--text)] flex items-center gap-6 sm:gap-12 whitespace-nowrap"
              >
                <span className="marquee-word">{t}</span>
                <span className="text-[color:var(--accent)] text-xl sm:text-4xl">✦</span>
              </span>
            )
          )}
        </Marquee>
      </div>

      <footer className="relative border-t border-[color:var(--border)] bg-[color:var(--bg-elevated)]/70">
        <div className="mx-auto max-w-[1440px] px-6 lg:px-10 py-10 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-[color:var(--text-dim)]">
            © {new Date().getFullYear()} Dan Nightingale. UK-based UGC creator.
          </div>
          <a
            href="mailto:hello@dannightingxle.com?subject=Custom%20web%20or%20app%20design%20enquiry&body=Hi%20Dan%2C%20I%20saw%20your%20portfolio%20and%20I'm%20looking%20for%20help%20with%20a%20custom%20web%20or%20app%20build.%20Here%20are%20the%20details%3A%0A%0A-%20What%20I%20need%3A%0A-%20Timeline%3A%0A-%20Budget%3A%0A%0AThanks%2C"
            className="text-sm text-[color:var(--text-muted)] hover:text-[color:var(--text)] transition-colors"
          >
            Site built by... me! Need a custom web or app build?{" "}
            <span className="text-[color:var(--accent)]">Get in touch →</span>
          </a>
        </div>
      </footer>
    </>
  );
}

/* ================= Motion primitives ================= */

/* Orange + purple glow that trails the cursor across the whole page.
   This layer sits behind everything, so it shows through the transparent dark
   sections; the light sections paint their own copy via `.section-glow`, which
   reads the same variables. Falls back to the original static corner glows on
   touch / reduced motion. */
function AuroraGlow() {
  useEffect(() => {
    // Both layers read the same variables, so set them once on <html>.
    const el = document.documentElement;

    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduceMotion) return;

    // normalised 0..1 positions within the viewport
    let targetX = 0.88;
    let targetY = 0.04;
    let x = targetX;
    let y = targetY;
    let trailX = 0.12;
    let trailY = 0.96;
    let raf = 0;

    const onMove = (e: MouseEvent) => {
      targetX = e.clientX / window.innerWidth;
      targetY = e.clientY / window.innerHeight;
    };

    const tick = () => {
      // orange eases toward the cursor, purple trails further behind
      x += (targetX - x) * 0.075;
      y += (targetY - y) * 0.075;
      trailX += (x - trailX) * 0.035;
      trailY += (y - trailY) * 0.035;
      el.style.setProperty("--mx", `${x * 100}%`);
      el.style.setProperty("--my", `${y * 100}%`);
      el.style.setProperty("--mx2", `${trailX * 100}%`);
      el.style.setProperty("--my2", `${trailY * 100}%`);
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return <div className="aurora" />;
}

function useInView<T extends HTMLElement>(threshold = 0.15) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -8% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return { ref, inView };
}

function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const { ref, inView } = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={`reveal ${inView ? "in" : ""} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function KineticText({
  text,
  className = "",
  delay = 0,
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  const { ref, inView } = useInView<HTMLSpanElement>(0.2);
  const words = text.split(" ");
  let idx = 0;
  return (
    <span ref={ref} className={`kin ${inView ? "in" : ""} ${className}`} aria-label={text}>
      {words.map((word, w) => (
        <Fragment key={w}>
          {/* Keep each word whole: the letters are inline-blocks, so a line
              could otherwise break between any two of them. */}
          <span className="whitespace-nowrap">
            {[...word].map((ch, c) => {
              const d = delay + idx * 34;
              idx += 1;
              return (
                <span key={c} className="kin-letter" aria-hidden="true" style={{ transitionDelay: `${d}ms` }}>
                  {ch}
                </span>
              );
            })}
          </span>
          {w < words.length - 1 ? " " : null}
        </Fragment>
      ))}
    </span>
  );
}

function CountUp({
  target,
  prefix = "",
  suffix = "",
}: {
  target: number;
  prefix?: string;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setN(target);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const dur = 1400;
        const start = performance.now();
        const tick = (t: number) => {
          const p = Math.min(1, (t - start) / dur);
          const eased = 1 - Math.pow(1 - p, 3);
          setN(Math.round(eased * target));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { threshold: 0.5 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [target]);
  return (
    <span ref={ref}>
      {prefix}
      {n}
      {suffix}
    </span>
  );
}

function Marquee({
  children,
  duration = 34,
  gap,
  reverse = false,
}: {
  children: React.ReactNode;
  duration?: number;
  gap?: string;
  reverse?: boolean;
}) {
  return (
    <div className="marquee" style={gap ? ({ "--marquee-gap": gap } as React.CSSProperties) : undefined}>
      <div
        className="marquee-track"
        style={{ animationDuration: `${duration}s`, animationDirection: reverse ? "reverse" : "normal" }}
      >
        <div className="marquee-group">{children}</div>
        <div className="marquee-group" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}

/* ================= UI components ================= */

function SectionLabel({ n, children }: { n: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-[color:var(--text-dim)]">
      <span className="font-mono text-[color:var(--accent)]">{n}</span>
      <span className="h-px w-8 bg-[color:var(--border-strong)]" />
      <span>{children}</span>
    </div>
  );
}

function DuoCard({ label, tag, tagline, photo }: { label: string; tag: string; tagline: string; photo: string }) {
  return (
    <div className="hover-lift relative aspect-[3/4] rounded-2xl border border-[color:var(--border)] bg-[color:var(--bg-card)] overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo} alt={label} className="absolute inset-0 w-full h-full object-cover object-top" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent pointer-events-none" />
      <div className="relative h-full p-4 sm:p-5 flex flex-col justify-end sm:justify-between gap-2 sm:gap-0">
        <span className="self-start inline-flex items-center px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-full bg-black/55 backdrop-blur-md border border-white/10 text-[10px] sm:text-xs uppercase tracking-wider text-[color:var(--accent)] font-semibold whitespace-nowrap">
          {tag}
        </span>
        <div>
          <div className="font-display text-2xl sm:text-3xl text-white leading-tight">{label}</div>
          <div className="mt-1 sm:mt-2 text-xs sm:text-sm text-white/85 leading-snug">{tagline}</div>
        </div>
      </div>
    </div>
  );
}

function HeroLink({ href, label, handle }: { href: string; label: string; handle: string }) {
  const external = href.startsWith("http");
  return (
    <a
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      className="group inline-flex items-baseline gap-2 text-sm text-[color:var(--text-muted)] hover:text-[color:var(--text)] transition-colors"
    >
      <span className="text-xs uppercase tracking-wider text-[color:var(--text-dim)]">{label}</span>
      <span className="font-medium text-[color:var(--text)] border-b border-transparent group-hover:border-[color:var(--accent)] transition-colors">
        {handle}
      </span>
    </a>
  );
}

function SocialCard({ label, handle, href }: { label: string; handle: string; href: string }) {
  return (
    <a
      href={href}
      target={href.startsWith("http") ? "_blank" : undefined}
      rel={href.startsWith("http") ? "noreferrer" : undefined}
      className="hover-lift block p-4 rounded-2xl bg-white text-[color:var(--bg)] shadow-lg"
    >
      <div className="text-xs uppercase tracking-wider text-black/50 mb-1">{label}</div>
      <div className="text-sm font-semibold text-black">{handle}</div>
    </a>
  );
}

function LogoTile({ name, logo, whiteAsset }: { name: string; logo: string; whiteAsset?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      title={name}
      className="flex h-full min-h-[64px] sm:min-h-[76px] snap-start items-center justify-center rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-sm transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-md"
    >
      {failed ? (
        <div className="text-center text-sm font-bold uppercase tracking-wider text-neutral-800">{name}</div>
      ) : (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={logo}
          alt={name}
          onError={() => setFailed(true)}
          className="max-h-8 sm:max-h-9 w-auto max-w-full object-contain"
          style={whiteAsset ? { filter: "brightness(0)" } : undefined}
        />
      )}
    </div>
  );
}

function WorkCarousel({ items }: { items: WorkItem[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollBy = (dir: 1 | -1) => {
    const el = scrollRef.current;
    if (!el) return;
    const firstCard = el.querySelector("[data-card]") as HTMLElement | null;
    const step = firstCard ? firstCard.offsetWidth + 16 : 320;
    el.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  return (
    <div className="relative -mx-6 lg:mx-0">
      <div
        ref={scrollRef}
        style={{ scrollPaddingLeft: 64, scrollPaddingRight: 64 }}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory px-6 lg:px-16 pb-3 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((w) => (
          <div
            key={w.videoSrc}
            data-card
            className="snap-start shrink-0 w-[78vw] max-w-[320px] sm:w-[46%] sm:max-w-[360px] lg:w-[31%] lg:max-w-none"
          >
            <WorkCard item={w} />
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute left-0 top-0 bottom-3 w-24 bg-gradient-to-r from-[color:var(--bg-elevated)] via-[color:var(--bg-elevated)]/60 to-transparent hidden lg:block" />
      <div className="pointer-events-none absolute right-0 top-0 bottom-3 w-24 bg-gradient-to-l from-[color:var(--bg-elevated)] via-[color:var(--bg-elevated)]/60 to-transparent hidden lg:block" />
      <button
        type="button"
        onClick={() => scrollBy(-1)}
        aria-label="Previous"
        className="hidden lg:flex absolute -left-4 top-1/2 -translate-y-1/2 z-10 size-11 items-center justify-center rounded-full bg-[color:var(--bg-card)] border border-[color:var(--border-strong)] text-[color:var(--text)] hover:bg-[color:var(--accent)] hover:text-[color:var(--bg)] hover:border-[color:var(--accent)] transition-colors shadow-lg"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => scrollBy(1)}
        aria-label="Next"
        className="hidden lg:flex absolute -right-4 top-1/2 -translate-y-1/2 z-10 size-11 items-center justify-center rounded-full bg-[color:var(--bg-card)] border border-[color:var(--border-strong)] text-[color:var(--text)] hover:bg-[color:var(--accent)] hover:text-[color:var(--bg)] hover:border-[color:var(--accent)] transition-colors shadow-lg"
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
          <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

/* Only one clip is allowed sound at a time. */
const AUDIO_EVENT = "ugc:audio";
/* In in-app browsers only one clip has a player at all. */
const PLAY_EVENT = "ugc:play";

/* Instagram, Facebook, TikTok and other apps open links in their own
   cut-down browser; Instagram's crashed on reaching the portfolio every time
   clips autoplayed there. In those, clips wait for a tap. (Barcelona is
   Threads.) */
const IN_APP_BROWSER =
  /Instagram|FBAN|FBAV|FB_IAB|musical_ly|BytedanceWebview|TikTok|Snapchat|LinkedInApp|Pinterest|Barcelona|\bLine\//i;

function isInAppBrowser() {
  return typeof navigator !== "undefined" && IN_APP_BROWSER.test(navigator.userAgent);
}

function SkipIcon({ back = false }: { back?: boolean }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      style={back ? { transform: "scaleX(-1)" } : undefined}
    >
      <path d="M3 5.2l6 4.8-6 4.8zM10.5 5.2l6 4.8-6 4.8z" />
    </svg>
  );
}

const SKIP_SECONDS = 5;

function formatTime(s: number) {
  if (!Number.isFinite(s) || s < 0) s = 0;
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

function WorkCard({ item }: { item: WorkItem }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const poster = item.videoSrc.replace(/\/([^/]+)\.mp4$/, "/posters/$1.jpg");

  /* A card only gets a <video> element while it's on screen (and, in in-app
     browsers, only once tapped); the rest show a lazy-loaded poster image.
     On iPhones, above all inside Instagram's browser, video elements across
     the carousel used enough memory to crash the tab. Scrolling a card away
     removes its video, which frees it and puts the card back to its poster. */
  const showVideo = onScreen && (tapped || !isInAppBrowser());

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        setOnScreen(entry.isIntersecting);
        if (!entry.isIntersecting) {
          // scrolling a clip away drops its sound, so the next one starts quiet
          setTapped(false);
          setPlaying(false);
          setBuffering(false);
          setMuted(true);
          setTime(0);
        }
      },
      { threshold: 0.25, rootMargin: "200px 0px" }
    );
    io.observe(el);

    const onOtherAudio = (e: Event) => {
      const video = videoRef.current;
      if (!video || (e as CustomEvent<HTMLVideoElement>).detail === video) return;
      video.muted = true;
      setMuted(true);
    };
    window.addEventListener(AUDIO_EVENT, onOtherAudio);

    const onOtherPlay = (e: Event) => {
      if ((e as CustomEvent<HTMLDivElement>).detail === el) return;
      setTapped(false);
      setPlaying(false);
      setBuffering(false);
      setMuted(true);
      setTime(0);
    };
    window.addEventListener(PLAY_EVENT, onOtherPlay);

    return () => {
      io.disconnect();
      window.removeEventListener(AUDIO_EVENT, onOtherAudio);
      window.removeEventListener(PLAY_EVENT, onOtherPlay);
    };
  }, []);

  // A clip plays (muted) as soon as its player exists.
  useEffect(() => {
    if (showVideo) videoRef.current?.play().catch(() => {});
  }, [showVideo]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) {
      if (isInAppBrowser()) window.dispatchEvent(new CustomEvent(PLAY_EVENT, { detail: cardRef.current }));
      setTapped(true);
      setOnScreen(true);
      return;
    }
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  };

  const seekTo = (seconds: number) => {
    const el = videoRef.current;
    if (!el || !el.duration) return;
    const t = Math.min(el.duration, Math.max(0, seconds));
    el.currentTime = t;
    setTime(t);
  };

  const seekFromPointer = (clientX: number) => {
    const el = videoRef.current;
    const bar = barRef.current;
    if (!el || !bar || !el.duration) return;
    const r = bar.getBoundingClientRect();
    seekTo(((clientX - r.left) / r.width) * el.duration);
  };

  const skip = (delta: number) => (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    seekTo(el.currentTime + delta);
  };

  const onScrubStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setScrubbing(true);
    seekFromPointer(e.clientX);
  };

  const onScrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    e.stopPropagation();
    seekFromPointer(e.clientX);
  };

  const onScrubEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setScrubbing(false);
  };

  const onScrubKey = (e: React.KeyboardEvent) => {
    const el = videoRef.current;
    if (!el) return;
    if (e.key === "ArrowLeft") seekTo(el.currentTime - SKIP_SECONDS);
    else if (e.key === "ArrowRight") seekTo(el.currentTime + SKIP_SECONDS);
    else return;
    e.preventDefault();
  };

  const progress = duration > 0 ? Math.min(100, (time / duration) * 100) : 0;

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
    if (!el.muted) {
      window.dispatchEvent(new CustomEvent(AUDIO_EVENT, { detail: el }));
      el.play().catch(() => {});
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={cardRef}
        className="hover-lift group relative aspect-[9/16] rounded-2xl border border-[color:var(--border)] bg-[color:var(--bg-card)] overflow-hidden"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={poster}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover"
        />
        {showVideo && (
          <video
            ref={videoRef}
            src={item.videoSrc}
            poster={poster}
            muted
            loop
            playsInline
            /* iOS in-app browsers (TikTok, Instagram) only honour the legacy
               attributes - without them a tap kicks the clip into fullscreen. */
            webkit-playsinline="true"
            x5-playsinline="true"
            disablePictureInPicture
            preload="metadata"
            /* A first play starts with little or no data - surface that as a
               buffering state so the card reads "loading", not broken. */
            onPlay={(e) => {
              setPlaying(true);
              if (e.currentTarget.readyState < 3) setBuffering(true);
            }}
            onPause={() => setPlaying(false)}
            onWaiting={() => setBuffering(true)}
            onStalled={() => setBuffering(true)}
            onPlaying={() => setBuffering(false)}
            onCanPlay={() => setBuffering(false)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
            onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
            onTimeUpdate={(e) => {
              if (!scrubbing) setTime(e.currentTarget.currentTime);
            }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <button
          type="button"
          onClick={togglePlay}
          aria-label={`${playing ? "Pause" : "Play"} ${item.category} clip`}
          className="absolute inset-0 flex items-center justify-center focus:outline-none"
        >
          <span
            className={`flex flex-col items-center gap-2 transition-opacity duration-200 ${
              playing && !buffering ? "opacity-0 group-hover:opacity-70" : "opacity-100"
            }`}
          >
            <span className="grid place-items-center size-14 rounded-full bg-black/55 border border-white/20 text-white">
              {playing && buffering ? (
                <span
                  className="size-5 rounded-full border-2 border-white/30 border-t-white animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
                  {playing ? (
                    <path d="M4.5 2.5h3.5v13H4.5zM10 2.5h3.5v13H10z" />
                  ) : (
                    <path d="M5 2.8l10 6.2-10 6.2z" />
                  )}
                </svg>
              )}
            </span>
            {playing && buffering && (
              <span className="text-[10px] uppercase tracking-[0.2em] text-white/90 bg-black/55 px-2.5 py-1 rounded-full border border-white/10">
                Loading
              </span>
            )}
          </span>
        </button>
        {/* Control strip. Sits above the full-card play/pause button and stops
            its own events, so a scrub drag never reads as a tap-to-pause. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 px-3 pb-2.5 pt-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
          <div
            ref={barRef}
            role="slider"
            tabIndex={0}
            aria-label={`Seek ${item.category} clip`}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(time)}
            aria-valuetext={`${formatTime(time)} of ${formatTime(duration)}`}
            onPointerDown={onScrubStart}
            onPointerMove={onScrubMove}
            onPointerUp={onScrubEnd}
            onPointerCancel={onScrubEnd}
            onKeyDown={onScrubKey}
            className="group/bar pointer-events-auto relative flex h-5 cursor-pointer touch-none items-center focus:outline-none"
          >
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-[color:var(--accent)]" style={{ width: `${progress}%` }} />
            </div>
            <span
              className={`pointer-events-none absolute size-3 -translate-x-1/2 rounded-full bg-white shadow-md transition-opacity ${
                scrubbing ? "opacity-100" : "opacity-0 group-hover/bar:opacity-100 group-focus/bar:opacity-100"
              }`}
              style={{ left: `${progress}%` }}
            />
          </div>

          <div className="pointer-events-auto mt-1 flex items-center gap-1.5 text-white">
            <button
              type="button"
              onClick={skip(-SKIP_SECONDS)}
              aria-label={`Rewind ${SKIP_SECONDS} seconds`}
              className="grid size-7 place-items-center rounded-full hover:bg-white/15 transition-colors"
            >
              <SkipIcon back />
            </button>
            <button
              type="button"
              onClick={skip(SKIP_SECONDS)}
              aria-label={`Forward ${SKIP_SECONDS} seconds`}
              className="grid size-7 place-items-center rounded-full hover:bg-white/15 transition-colors"
            >
              <SkipIcon />
            </button>
            <span className="ml-auto text-[11px] tabular-nums text-white/70">
              {formatTime(time)} / {formatTime(duration)}
            </span>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? `Unmute ${item.category} clip` : `Mute ${item.category} clip`}
              className="grid size-7 place-items-center rounded-full hover:bg-white/15 transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path
                  d="M4 7.5h2.5L10 4.5v11L6.5 12.5H4z"
                  fill="currentColor"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                {muted ? (
                  <path d="M13 7.5l4 5M17 7.5l-4 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                ) : (
                  <>
                    <path d="M12.8 7.4a3.4 3.4 0 010 5.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    <path d="M15.1 5.5a6.3 6.3 0 010 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>
      <div className="px-1">
        <div className="text-xs uppercase tracking-wider text-[color:var(--accent)] font-medium">{item.category}</div>
        <div className="mt-1 text-sm font-medium text-[color:var(--text)] leading-snug">{item.title}</div>
        {item.stat && <div className="mt-1 text-xs text-[color:var(--text-muted)]">{item.stat}</div>}
      </div>
    </div>
  );
}
