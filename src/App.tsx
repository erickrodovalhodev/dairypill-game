import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import wordmark from './brand/dairypill-logo.png'
import { CloudsArt, IceCreamArt, RIG_MARKUP, SPLAT, SPLAT_MARKUP } from './components/art'
import chewingCowSvg from './assets/happy-chewing-cow.svg?raw'
import tabletSvg from './assets/tablet.svg?raw'
import { COPY, DESTINATION_URL, HOME_URL, RIG, SCENE, SCOOP_TOP, TABLET, TIMING } from './config'
import { isMuted, play, setMuted, unlockAudio } from './sound'

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
const SVGNS = 'http://www.w3.org/2000/svg'
/** The happy chewing cow (same drawing, jaw animated): its inner markup replaces the rig cow's once it has landed. */
const CHEWING_COW_INNER = chewingCowSvg
  .replace(/^[\s\S]*?<svg[^>]*>/, '')
  .replace(/<\/svg>\s*$/, '')
  .replace(/<title>[\s\S]*?<\/title>/, '')
const TABLET_MARKUP = tabletSvg.replace('<svg ', `<svg x="${-TABLET.size / 2}" y="${-TABLET.size / 2}" width="${TABLET.size}" height="${TABLET.size}" `)
/** Hooves sink a little into the scoop when the cow lands. */
const LAND_HOOF_Y = SCOOP_TOP + 16
const GRAVITY = 2100 // scene units / s²

export function App() {
  const [hitDone, setHitDone] = useState(false)
  const [muted, setMutedState] = useState(isMuted())
  const [won, setWon] = useState(false)
  const [splat, setSplat] = useState<{ x: number; cy: number; k: number; f: number; dy0: number; copyTop: number } | null>(null)
  /** Geometry captured at the moment of contact, used to lay out the splash once the copy can be measured. */
  const contact = useRef<{ lx: number; ly: number; top: number; bottom: number } | null>(null)
  const winRef = useRef<HTMLDivElement>(null)
  const coreEndRef = useRef<HTMLAnchorElement | null>(null)

  const timers = useRef<number[]>([])
  const svgRef = useRef<SVGSVGElement>(null)
  const rigRef = useRef<SVGGElement>(null)
  const shotRef = useRef<SVGGElement>(null)
  const ctaRef = useRef<HTMLAnchorElement>(null)
  const appRef = useRef<HTMLElement>(null)
  const splatRef = useRef<HTMLDivElement>(null)
  const revealed = useRef(false)
  /** The one guard against double taps: set synchronously on the first hit. */
  const hit = useRef(false)

  /** Rig size/placement in scene units, derived from the on-screen scale so the balloon is ≈ 80 px. */
  const geo = useRef({ rs: RIG.minScale, amp: 39, top: 104 })
  const layoutRig = () => {
    const k = svgRef.current?.getScreenCTM()?.a || 1 // px per scene unit
    const rs = Math.min(RIG.maxScale, Math.max(RIG.minScale, RIG.balloonPx / RIG.balloonUnits / k))
    const amp = Math.max(39, RIG.swingPx / k)
    const top = Math.max(2, SCOOP_TOP - RIG.hoofGap - RIG.hoofY * rs)
    geo.current = { rs, amp, top }
  }

  // Motion state, mutated by the frame loop (scene units).
  const sim = useRef({
    offset: 0, // rig's horizontal offset from centre
    mode: 'swing' as 'swing' | 'aim' | 'pop' | 'fall' | 'rest',
    dx: 0, // cow displacement from where it hung when the balloon popped
    dy: 0,
    vy: 0,
    targetDx: 0,
    targetDy: 0,
    bounces: 0,
    t0: 0,
  })

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms))

  /** Cow legs: dangle and stretch while falling, buckle on impact, a happy kick once settled. */
  const legsReact = (phase: 'fall' | 'impact' | 'settle') => {
    const cow = rigRef.current?.querySelector('#cow')
    if (!cow || reducedMotion()) return
    const body = cow.querySelector('.cow-body')
    const legs = cow.querySelector('path[d^="m65 66"]') // far pair of legs in cow.svg
    legs?.classList.add('cow-legs')
    const opts = (duration: number, fill: FillMode = 'none'): KeyframeAnimationOptions => ({ duration, easing: 'ease-out', fill })
    if (phase === 'fall') {
      body?.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(.96,1.06)' }], opts(260, 'forwards'))
      legs?.animate([{ transform: 'scaleY(1) rotate(0)' }, { transform: 'scaleY(1.12) rotate(-6deg)' }], opts(260, 'forwards'))
    } else if (phase === 'impact') {
      body?.animate(
        [
          { transform: 'scale(.96,1.06)' },
          { transform: 'scale(1.14,.8)', offset: 0.28 },
          { transform: 'scale(.95,1.07)', offset: 0.6 },
          { transform: 'scale(1.03,.97)', offset: 0.82 },
          { transform: 'scale(1,1)' },
        ],
        opts(560, 'forwards'),
      )
      legs?.animate(
        [
          { transform: 'scaleY(1.12) rotate(-6deg)' },
          { transform: 'scaleY(.62) rotate(10deg)', offset: 0.3 },
          { transform: 'scaleY(1.06) rotate(-4deg)', offset: 0.65 },
          { transform: 'scaleY(1) rotate(0)' },
        ],
        opts(560, 'forwards'),
      )
    } else {
      legs?.animate(
        [
          { transform: 'rotate(0)' },
          { transform: 'rotate(-12deg)', offset: 0.25 },
          { transform: 'rotate(8deg)', offset: 0.5 },
          { transform: 'rotate(-6deg)', offset: 0.75 },
          { transform: 'rotate(0)' },
        ],
        { duration: 700, easing: 'ease-in-out', delay: 250 },
      )
    }
  }

  /**
   * Victory, at the instant the cow first compresses the scoop: the splash asset is mounted in a
   * foreground overlay. It launches from the landing spot and, while its own animation grows the
   * cream into a stain, it travels up into the open sky above the cow, so the cow stays visible.
   * The copy (brand typography) and the CTA sit inside the stain.
   */
  const reveal = () => {
    if (revealed.current) return
    revealed.current = true
    performance.mark('lb:reveal')
    const svg = svgRef.current
    const app = appRef.current
    const ctm = svg?.getScreenCTM()
    if (svg && app && ctm) {
      const r = app.getBoundingClientRect()
      const toApp = (x: number, y: number) => {
        const pt = svg.createSVGPoint()
        pt.x = x
        pt.y = y
        const q = pt.matrixTransform(ctm)
        return { x: q.x - r.left, y: q.y - r.top }
      }
      const land = toApp(RIG.centerX, SCOOP_TOP) // where the hooves meet the scoop
      const cowTop = toApp(RIG.centerX, LAND_HOOF_Y - (RIG.hoofY - RIG.cowTopY) * geo.current.rs - 14) // resting cow + bounce headroom
      const mark = app.querySelector('.wordmark')!.getBoundingClientRect()
      contact.current = { lx: land.x, ly: land.y, top: mark.bottom - r.top + 10, bottom: cowTop.y - 8 }
    }
    setWon(true)
    later(() => ctaRef.current?.focus({ preventScroll: true }), SPLAT.ms + 60)
  }

  // Lay out the splash around the measured copy (runs before paint, right after contact).
  useLayoutEffect(() => {
    const c = contact.current
    const block = winRef.current
    const coreEnd = coreEndRef.current
    if (!won || splat || !c || !block || !coreEnd) return
    const coreH = coreEnd.offsetTop + coreEnd.offsetHeight
    const fullH = block.offsetHeight
    const coreW = block.offsetWidth
    // Stain units → px so the copy sits inside its calm centre (≈ ±120 × −90…+75 units).
    const k = Math.max(coreH / 165, coreW / 245, 0.9)
    // Shrink everything together if the gap between wordmark and cow is too small.
    // Both the stain (top…bottom) and the copy block must fit between wordmark and cow.
    const need = Math.max((SPLAT.top + SPLAT.bottom) * k, (SPLAT.top - 5) * k - coreH / 2 + fullH)
    const f = Math.min(1, (c.bottom - c.top) / need)
    const lo = c.top + SPLAT.top * k * f
    const hi = Math.min(c.bottom + 5 * k * f + (coreH * f) / 2 - fullH * f, c.bottom - SPLAT.bottom * k * f)
    const cy = Math.max(lo, Math.min(hi, (lo + hi) / 2))
    setSplat({
      x: c.lx,
      cy,
      k,
      f,
      dy0: c.ly - (cy + (SPLAT.originY - SPLAT.endY) * k * f),
      copyTop: cy - 5 * k * f - (coreH * f) / 2,
    })
  }, [won, splat])

  // Start the splash from zero when it mounts, carrying it up from the landing spot.
  useEffect(() => {
    const host = splatRef.current
    const el = host?.querySelector('svg')
    if (!host || !el || !splat) return
    el.setCurrentTime(0)
    el.unpauseAnimations()
    if (!reducedMotion())
      host.animate([{ transform: `translateY(${splat.dy0}px)` }, { transform: 'translateY(0)' }], {
        duration: SPLAT.ms,
        easing: 'cubic-bezier(.22,.75,.3,1)',
        fill: 'both',
      })
  }, [splat])

  const onLanded = (final: boolean) => {
    if (!revealed.current) play('land') // end of the fall: contact with the scoop
    if (!final) {
      performance.mark('lb:impact')
      legsReact('impact')
      reveal() // the splat starts at the exact moment of contact
    }
    svgRef.current?.querySelector('.scoop')?.animate(
      final
        ? [{ transform: 'scale(1,1)' }, { transform: 'scale(1.03,.95)' }, { transform: 'scale(1,1)' }]
        : [{ transform: 'scale(1,1)' }, { transform: 'scale(1.1,.82)' }, { transform: 'scale(.98,1.04)' }, { transform: 'scale(1,1)' }],
      { duration: final ? 260 : 420, easing: 'ease-out' },
    )
    if (final) {
      // Settled on the scoop: swap in the happy chewing cow (same pose and frame, so nothing jumps).
      const cowSvg = rigRef.current?.querySelector('#cow svg')
      if (cowSvg) {
        cowSvg.innerHTML = CHEWING_COW_INNER
        cowSvg.classList.add('is-chewing')
      }
      legsReact('settle')
      reveal() // reduced motion has no bounce, so the settle is the first impact
    }
  }

  /**
   * A tap on the balloon: the rig freezes where it is and a DairyPill tablet is fired from the
   * launcher at the bottom left. When it reaches the balloon, the balloon bursts (see burst()).
   */
  const popBalloon = () => {
    if (hit.current) return
    hit.current = true
    performance.mark('lb:hit')
    unlockAudio()
    setHitDone(true)
    const s = sim.current
    s.mode = 'aim' // freezes the swing: the balloon waits for the tablet exactly where it was tapped
    const balloon = rigRef.current?.querySelector<SVGGElement>('#balloon')
    balloon?.setAttribute('aria-disabled', 'true')
    balloon?.removeAttribute('tabindex')
    if (reducedMotion()) {
      shotRef.current?.querySelector('.tablet')?.remove()
      return burst()
    }
    fireTablet(burst)
  }

  /** The tablet's flight: it leaves its spot beside the cone in a short arc with a spin and lands on the balloon. */
  const fireTablet = (onArrive: () => void) => {
    const g = shotRef.current?.querySelector<SVGGElement>('.tablet')
    if (!g) return onArrive()
    const { rs, top } = geo.current
    const rigX = RIG.centerX - RIG.anchorX * rs + sim.current.offset
    const tx = rigX + RIG.anchorX * rs // balloon centre (rig units 88, 42)
    const ty = top + 42 * rs
    const x0 = TABLET.x
    const y0 = TABLET.y
    const cx = (x0 + tx) / 2 - 30 // control point: a gentle upward arc
    const cy = Math.min(y0, ty) - 30
    g.classList.remove('is-idle')
    g.classList.add('is-fired')
    performance.mark('lb:fire')
    const t0 = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / TIMING.shotMs)
      const e = 1 - (1 - p) * (1 - p) // fast off the launch spot, easing into the balloon
      const x = (1 - e) * (1 - e) * x0 + 2 * (1 - e) * e * cx + e * e * tx
      const y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * cy + e * e * ty
      g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(e * 540).toFixed(1)})`)
      if (p < 1) return void requestAnimationFrame(step)
      g.remove()
      onArrive()
    }
    requestAnimationFrame(step)
  }

  /** The tablet hits: pop, drop the string, let the cow fall from exactly where it is. */
  const burst = () => {
    performance.mark('lb:pop')
    play('pop')
    const s = sim.current
    const rig = rigRef.current
    const balloon = rig?.querySelector<SVGGElement>('#balloon')
    const reduced = reducedMotion()

    s.mode = 'pop'
    const g = geo.current
    s.targetDx = -s.offset + (RIG.anchorX - RIG.cowCenterX) * g.rs // from where it is, over the centre of the scoop…
    s.targetDy = LAND_HOOF_Y - (g.top + RIG.hoofY * g.rs) // …and down onto it

    // Pop: a quick swell-and-vanish plus a ring, then the string goes.
    if (balloon) {
      balloon.animate(
        reduced
          ? [{ opacity: 1 }, { opacity: 0 }]
          : [
              { transform: 'scale(1)', opacity: 1 },
              { transform: 'scale(1.18)', opacity: 1, offset: 0.6 },
              { transform: 'scale(1.32)', opacity: 0 },
            ],
        { duration: TIMING.popMs, easing: 'ease-out', fill: 'forwards' },
      )
      const host = rig?.querySelector('#floating-rig')
      if (host && !reduced) {
        const ring = document.createElementNS(SVGNS, 'circle')
        ring.setAttribute('cx', '88')
        ring.setAttribute('cy', '42')
        ring.setAttribute('r', '40')
        ring.setAttribute('class', 'pop-ring')
        host.appendChild(ring)
        ring.animate([{ transform: 'scale(.6)', opacity: 0.95 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 380, easing: 'ease-out', fill: 'forwards' })
      }
    }
    rig?.querySelector('#string')?.remove()
    later(() => {
      s.mode = 'fall'
      s.vy = 0
      s.t0 = performance.now()
      legsReact('fall')
      play('fall', { duration: reduced ? 0.25 : Math.sqrt((2 * s.targetDy) / GRAVITY) })
    }, reduced ? 60 : TIMING.popMs)
  }

  // Only #balloon listens: taps on the cow, the string or the sky do nothing, so the swing continues.
  useEffect(() => {
    const balloon = rigRef.current?.querySelector<SVGGElement>('#balloon')
    if (!balloon) return
    const onPointer = (e: PointerEvent) => {
      if (e.button !== 0) return
      e.preventDefault()
      popBalloon()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        popBalloon()
      }
    }
    // Misses: anything in the stage except the balloon gives a gentle tick and nothing else.
    const stage = svgRef.current?.parentElement
    // The tablet itself is a second trigger: tapping it launches it at the balloon.
    const tablet = shotRef.current?.querySelector<SVGGElement>('.tablet')
    const onTablet = (e: PointerEvent) => {
      if (e.button !== 0) return
      e.preventDefault()
      popBalloon()
    }
    tablet?.addEventListener('pointerdown', onTablet)
    const onMiss = (e: PointerEvent) => {
      if (hit.current || balloon.contains(e.target as Node) || tablet?.contains(e.target as Node)) return
      unlockAudio() // first tap anywhere starts the background music
    }
    stage?.addEventListener('pointerdown', onMiss)
    // Music starts on the very first gesture anywhere on the page (browser autoplay rules).
    const firstGesture = () => unlockAudio()
    window.addEventListener('pointerdown', firstGesture, { once: true })
    window.addEventListener('touchend', firstGesture, { once: true })
    window.addEventListener('click', firstGesture, { once: true })
    window.addEventListener('keydown', firstGesture, { once: true })
    balloon.addEventListener('pointerdown', onPointer)
    balloon.addEventListener('click', popBalloon) // assistive tech activation
    balloon.addEventListener('keydown', onKey)
    return () => {
      stage?.removeEventListener('pointerdown', onMiss)
      tablet?.removeEventListener('pointerdown', onTablet)
      window.removeEventListener('pointerdown', firstGesture)
      window.removeEventListener('touchend', firstGesture)
      window.removeEventListener('click', firstGesture)
      window.removeEventListener('keydown', firstGesture)
      balloon.removeEventListener('pointerdown', onPointer)
      balloon.removeEventListener('click', popBalloon)
      balloon.removeEventListener('keydown', onKey)
    }
  }, [])

  // ─── Frame loop ───
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const start = last
    const reduced = reducedMotion()
    layoutRig()
    const onResize = () => sim.current.mode === 'swing' && layoutRig()
    window.addEventListener('resize', onResize)

    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000)
      last = now
      const s = sim.current

      // Swing: starts at the centre, eases into each turn, one turn-to-turn traverse per second.
      if (s.mode === 'swing') {
        s.offset = reduced ? 0 : geo.current.amp * Math.sin((Math.PI * (now - start)) / 1000 / RIG.halfPeriodS)
      }
      const { rs, top } = geo.current
      const rigX = RIG.centerX - RIG.anchorX * rs + s.offset
      rigRef.current?.setAttribute('transform', `translate(${rigX.toFixed(2)} ${top.toFixed(2)}) scale(${rs.toFixed(4)})`)

      // Fall: gravity down, drifting over the scoop in step with the drop, then one soft bounce.
      if (s.mode === 'fall') {
        if (reduced) {
          const p = Math.min(1, (now - s.t0) / 280)
          const e = 1 - (1 - p) * (1 - p)
          s.dx = s.targetDx * e
          s.dy = s.targetDy * e
          if (p >= 1) {
            s.mode = 'rest'
            onLanded(true)
          }
        } else {
          s.vy += GRAVITY * dt
          s.dy += s.vy * dt
          if (s.bounces === 0) s.dx = s.targetDx * Math.min(1, Math.max(0, s.dy / s.targetDy))
          if (s.dy >= s.targetDy) {
            s.dy = s.targetDy
            s.dx = s.targetDx
            if (s.bounces === 0) {
              s.bounces = 1
              s.vy = -Math.min(s.vy * 0.3, 200)
              onLanded(false)
            } else {
              s.vy = 0
              s.mode = 'rest'
              onLanded(true)
            }
          }
        }
      }
      const cow = rigRef.current?.querySelector('#cow')
      if (cow && s.mode !== 'swing')
        cow.setAttribute('transform', `translate(${(s.dx / rs).toFixed(2)} ${(s.dy / rs).toFixed(2)})`)

      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      timers.current.forEach(clearTimeout)
    }
  }, [])

  return (
    <main ref={appRef} class={`app${won ? ' is-won' : ''}${hitDone ? ' is-hit' : ''}`}>
      <CloudsArt />
      <header class="top">
        <a class="skip" href={HOME_URL} aria-hidden={won ? 'true' : undefined} tabIndex={won ? -1 : undefined}>
          {COPY.noThanks}
        </a>
        <div class="wordmark">
          <img src={wordmark} alt="DairyPill" />
        </div>
        <button
          type="button"
          class="sound-toggle"
          aria-pressed={!muted}
          aria-label={muted ? 'Sound off' : 'Sound on'}
          onClick={() => {
            setMuted(!muted)
            setMutedState(!muted)
            unlockAudio()
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
            {muted ? (
              <path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            ) : (
              <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            )}
          </svg>
        </button>
        <h1 class="headline" aria-hidden={won}>
          {COPY.headline}
        </h1>
        <p class="tease" aria-hidden={won}>
          {COPY.teaseLead}
          <strong>{COPY.teaseHighlight}</strong>
          {COPY.teaseTail}
        </p>
        <p class="sub" aria-hidden={won}>
          DairyPill contains <strong>lactase</strong>, the enzyme that breaks down <strong>lactose</strong>.
        </p>
      </header>

      <div class="stage">
        <svg
          ref={svgRef}
          class="scene"
          viewBox={`0 0 ${SCENE.w} ${SCENE.h}`}
          preserveAspectRatio="xMidYMid meet"
          aria-label="A cow floats under a lactose balloon above a scoop of ice cream."
        >
          <IceCreamArt />
          <g ref={rigRef} class="rig" transform={`translate(${RIG.centerX - RIG.anchorX * RIG.minScale} 104) scale(${RIG.minScale})`} dangerouslySetInnerHTML={{ __html: RIG_MARKUP }} />
          <g ref={shotRef} class="shots" aria-hidden="true">
            <g class="tablet is-idle" transform={`translate(${TABLET.x} ${TABLET.y})`}>
              {/* generous, invisible tap area: tapping the tablet fires it too */}
              <circle class="tablet-hit" r={TABLET.size * 0.85} fill="transparent" />
              <g class="tablet-body" dangerouslySetInnerHTML={{ __html: TABLET_MARKUP }} />
            </g>
          </g>
        </svg>
      </div>

      {won && (
        <div class="splat-layer">
          {splat && (
            <div
              ref={splatRef}
              class="splat"
              style={{
                left: `${splat.x - SPLAT.originX * splat.k * splat.f}px`,
                top: `${splat.cy - SPLAT.endY * splat.k * splat.f}px`,
                width: `${SPLAT.w * splat.k * splat.f}px`,
                height: `${SPLAT.h * splat.k * splat.f}px`,
              }}
              dangerouslySetInnerHTML={{ __html: SPLAT_MARKUP }}
            />
          )}
          <div
            ref={winRef}
            class={`win${splat ? ' is-placed' : ''}`}
            aria-live="polite"
            style={splat ? { left: `${splat.x}px`, top: `${splat.copyTop}px`, transform: `translateX(-50%) scale(${splat.f})` } : undefined}
          >
            <h2 class="win-title">{COPY.winTitle}</h2>
            <p class="win-offer">
              {COPY.winOfferLead}
              <strong>{COPY.winOfferHighlight}</strong>
              {COPY.winOfferTail}
            </p>
            <a
              ref={(el) => {
                ctaRef.current = el
                coreEndRef.current = el
              }}
              class="cta"
              href={DESTINATION_URL}
            >
              <span>{COPY.cta}</span>
              <svg class="cta-arrow" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12h15m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </a>
            <p class="win-note">{COPY.demoNote}</p>
          </div>
        </div>
      )}
    </main>
  )
}
