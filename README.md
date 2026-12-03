# Pop & Scoop · DairyPill welcome mini-game

> 📄 **Full architecture and delivery notes (PDF):** [docs/Pop-and-Scoop-Architecture.pdf](docs/Pop-and-Scoop-Architecture.pdf)
> This README follows the same structure.

![The journey: first screen, swing, tablet launch, pop and fall, impact, payoff with the chewing cow](docs/journey.png)

A playable, mobile-first doorway into the [DairyPill Starter Kit](https://dairypill.com/products/starter-kit).
Stack: Preact + TypeScript + Vite · JS 17.0 kB gzip · 194 / 194 Playwright checks · journey ≈ 3–6 s.

## 1. Concept

A cow hangs from a single balloon marked **LACTOSE**, swinging gently above an ice cream cone, and a **DairyPill tablet** waits beside the cone.

- **First screen:** the headline says **"Pop the lactose balloon."**, a line under it promises **"Win 20% off your first Starter Kit."**, and a cream badge explains the product: "DairyPill contains **lactase**, the enzyme that breaks down **lactose**."
- **The tap:** the visitor taps the balloon, or the tablet. A tap anywhere else costs nothing and the swing continues.
- **On a hit:**
  - The rig freezes and the tablet launches from beside the cone in a spinning arc.
  - When it reaches the balloon, the balloon pops and the string disappears.
  - The cow falls from that exact spot into the centre of the scoop: the scoop squashes, the cow's legs buckle and it bounces once.
- **Payoff:** at impact, vanilla splashes onto the screen; once the cow settles it starts chewing happily. The splash shows:
  - **"One pill to get ice cream back on the menu."**
  - "You unlocked **20% off\*** your first Starter Kit."
  - The **"Shop the Starter Kit →"** button, linked to `https://dairypill.com/products/starter-kit`.
  - A fine-print **"\*Demo offer only."** under the button, because the offer is simulated.

  This final state stays until the visitor clicks.
- **No thanks** (top left) goes to the DairyPill homepage for visitors who don't want to play.
- **Sound is off by default.** The speaker button (top right) turns on a soft music-box loop, the balloon pop and the fall.

There is no start screen, timer or fail state. The cause and effect is the product story: one pill removes the lactose, and ice cream is back on the menu.

## Why it's built this way

**Practical before playful.** Fun alone isn't the goal. This sits on the way to a product page, so it has to be practical and keep people on the screen, not just be cute. The whole interaction is capped at **10 seconds**: one tap, a 0.34 s tablet flight, a fall of under a second, and the offer is on screen. A typical run takes **≈ 3–6 s**. There is no loading screen, tutorial, timer, lives or fail state, so nothing breaks the visitor's attention or sends them away. A miss costs nothing, and the next tap can be the hit.

**One pill, one tap.** The game is simple on purpose, because the product is simple: DairyPill makes life easier with **a single pill**. The mechanic mirrors that promise. There is one balloon, one tablet and one tap, and one pill takes the lactose away. If the game needed instructions, combos or several rounds, it would contradict the message. The payoff line says it directly: **"One pill to get ice cream back on the menu."**

## 2. Assets and brand sources

| Element | Source |
| --- | --- |
| Landed cow | `dairypill-happy-chewing-cow.svg` (supplied), swapped in once the cow settles: same pose, jaw animated, still under reduced motion |
| Cow + balloon rig | `dairypill-single-balloon.svg` (supplied), inlined with `#floating-rig`, `#balloon`, `#string`, `#cow` intact |
| Ice cream (cone + scoop) | `dairypill-cone.svg` (supplied), split so the scoop can squash on its own |
| DairyPill tablet | `tablet.svg` from the supplied `dairypill-illustrated-v2.zip`, unchanged |
| Victory splash | `dairypill-screen-splat.svg` (supplied); ids are namespaced, and the copy is HTML in the brand fonts |
| Colours `#e2ddce` `#e6ff87` `#000` | Notion › DairyPill Brand Guidelines › Visual Identity |
| Typography | Notion: Instrument Serif (titles), Geist Mono Light (paragraphs) and Geist Mono Semibold (highlights), all self-hosted |
| Wordmark | Official logo on dairypill.com, traced to SVG unchanged |
| Sky and clouds | Art direction from the Black Friday hero in Notion; a soft contact shadow under the cone tip |
| Sound | Synthesised with Web Audio, so no audio files |

## 3. Architecture

| File | Role |
| --- | --- |
| `src/config.ts` | URLs (Starter Kit, homepage), copy, rig sizing (80 px balloon, ±40 px swing, 1 s per traverse), cone and tablet placement, timings |
| `src/App.tsx` | One `requestAnimationFrame` loop that runs swing → freeze on tap → tablet flight → pop → gravity fall with one bounce, plus the leg reactions, splash layout and reveal |
| `src/sound.ts` | Web Audio: a music loop scheduled ahead on the audio clock, plus pop, fall and landing sounds; unlocked on the first gesture, muted by default and remembered per visitor |
| `src/components/art.tsx` | Inlines the rig, cone and splash; draws the clouds |
| `src/assets/` | The supplied SVGs; `iceCream.ts` splits the cone |
| `src/styles.css` | Brand tokens, layout, tap cue and focus styles, victory layout, reduced-motion rules |
| `qa/journey.mjs` | Playwright journey checks |

### From tap to splash

| Phase | What happens |
| --- | --- |
| Swing | `offset = A · sin(π t / 1 s)`: starts at the centre and eases into each turn, about 80 px end to end |
| Tap | `pointerdown` on `#balloon` or on the tablet; a ref guard blocks double taps and the swing freezes |
| 0–340 ms | The tablet flies from beside the cone in a quadratic arc with a 540° spin and reaches the balloon's centre |
| +140 ms | The balloon swells and vanishes with a ring (pop sound), and `#string` is removed |
| Fall | A falling whistle plays during the drop, under gravity of 2100 u/s². `dx = target · (dy / drop)`, so there is no snap |
| Impact | A soft thud, the scoop squashes and the legs buckle; the splash launches from the landing spot; one bounce, then the cow settles |

### Accessibility

- **Sound:** off by default; the toggle uses `aria-pressed` and is labelled "Sound on/off". The music pauses when the tab is hidden. On iPhone it plays even with the ringer on silent (`navigator.audioSession = playback`, or a silent `<audio>` loop on older iOS), and the audio context is resumed on `touchend`/`click`, the gestures iOS accepts.
- **Keyboard:** Tab reaches the balloon first and shows a dashed focus style. Enter or Space fires; focus then moves to the CTA.
- **Reduced motion:**
  - The balloon and the tablet stay still.
  - A hit removes the tablet and fades the balloon.
  - The cow eases onto the scoop in 0.28 s with no bounce.
  - The splash appears as a still stain.

## 4. QA

`qa/journey.mjs` runs against the production build. Requests to dairypill.com are intercepted, so the tests count navigations without leaving the page. **194 / 194 checks pass.** They cover:

- **Viewports:** 390×844, 390×664, 375×553, 320×568, 1280×800 and 1920×1080.
- **Copy and layout:** copy, typography and spacing; the 80 px balloon and the swing; no scrolling.
- **Taps:** misses do nothing; hits at either end register once, even with a double tap; the cow doesn't snap to the centre; the string is removed.
- **Tablet:** waits beside the cone, flies, bursts the balloon when it arrives, and can be tapped itself.
- **Payoff:** splash at impact, cow centred and still visible, CTA inside the stain and navigating once.
- **No thanks and sound:** "No thanks" goes to the homepage once; sound is off by default and the choice persists; "\*Demo offer only." is fine print.
- **Look:** sky gradient with clouds, cone contact shadow (≈ 57 × 6 px at 390) with no scrolling, no balloon glow, chewing cow once settled.
- **Other modes:** keyboard and reduced motion.

**Tested on a real phone:** besides the automated runs, the game is deployed on **Vercel** and was played end to end on an **iPhone** in Safari: swing, balloon and tablet taps, fall, splash, offer and CTA. That test surfaced the iOS sound issue. The fix ships in this version, so check the sound on the iPhone once more after the next deploy.

**Open items:**
- **Android:** covered by the automated mobile runs, not yet on a physical Android phone.
- **Demo offer:** the 20% is not a live discount code.

## 5. Run, deploy, edit

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server on localhost:5173 |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview`, then `npm run qa` | Serve the build on :4173 and run the checks (first time: `npx playwright install chromium`) |
| `npx vercel --prod` | Deploy to Vercel |

## 6. Submission paragraph

I built Pop & Scoop as a short, playable doorway into the Starter Kit. A cow hangs from a single balloon marked "lactose", swinging gently above an ice cream cone, and a DairyPill tablet waits beside the cone. One well-timed tap launches the tablet at the balloon. It pops, and the cow drops straight into the scoop. I chose this concept because the mechanic acts out the product's promise: one pill takes the lactose away, and what's left is dessert. The moment the cow lands, vanilla splashes onto the screen with "One pill to get ice cream back on the menu." and the offer. My design hypothesis is that one skill-light, cause-and-effect tap earns a few seconds of attention and a small win right before the product page, and that the payoff lands harder because the visitor caused it. There's no start screen and no fail state. A miss just lets you try again, and "No thanks" goes straight to the homepage. I built it with Preact, TypeScript and Vite, using the supplied SVG illustrations inline. A small requestAnimationFrame loop drives the swing, the tablet's flight, the fall and the bounce. The splash uses its own SMIL animation, and the sound is synthesised with Web Audio (off by default). I played it end to end on my iPhone from the live Vercel deployment, and Playwright tests cover six screen sizes, misses, hits at both ends of the swing, double taps, keyboard play and reduced motion. The JavaScript ships at about 17 kB gzipped.
