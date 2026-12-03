/**
 * Scene art. The cow-and-balloon rig is dairypill-single-balloon.svg (inline, ids intact).
 * The ice cream is dairypill-cone.svg; the victory splash is dairypill-screen-splat.svg.
 */
import splatRaw from '../assets/screen-splat.svg?raw'
import rigRaw from '../assets/single-balloon.svg?raw'
import { IC_CONE, IC_DEFS, IC_SCOOP } from '../assets/iceCream'
import { CONE, RIG, SCOOP_ORIGIN_Y } from '../config'

/** Place a standalone SVG asset inside the scene at (x, y) with a given size. */
export const nest = (raw: string, x: number, y: number, w: number, h: number) =>
  raw.replace('<svg ', `<svg x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" `)

/**
 * The floating rig (dairypill-single-balloon.svg), inlined so #floating-rig, #balloon, #string
 * and #cow stay addressable. Scaled by the game at runtime; overflow is visible so the cow can fall
 * out of the rig's own box, and the cow is wrapped once so it can squash from its hooves.
 */
export const RIG_MARKUP = nest(rigRaw, 0, 0, RIG.w, RIG.h)
  .replace('<svg ', '<svg overflow="visible" ')
  .replace('<g id="cow" pointer-events="none">', '<g id="cow" pointer-events="none"><g class="cow-body">')
  .replace('</svg></g>\n<g id="balloon"', '</svg></g></g>\n<g id="balloon"')

/**
 * Victory splash (dairypill-screen-splat.svg). Ids are namespaced and its built-in text
 * (set in Georgia/Arial) is left out: the same copy is rendered once as HTML in the
 * Notion typography. Its SMIL animation moves the cream from (200, 315) to (200, 155)
 * in 0.48 s while it grows into the stain (≈ x −184…183, y −134…125 around that centre).
 */
export const SPLAT = { w: 400, h: 320, originX: 200, originY: 315, endY: 155, top: 134, bottom: 125, ms: 480 }
export const SPLAT_MARKUP = ['cream', 'stain', 'still', 'animated', 'title']
  .reduce((svg, id) => svg.replaceAll(`"${id}"`, `"sp-${id}"`).replaceAll(`#${id}`, `#sp-${id}`), splatRaw)
  .replace(/<g id="offer-copy"[\s\S]*?<\/g>/, '')

/** Vanilla scoop on a waffle cone (dairypill-cone.svg), scaled around the cone tip. */
export function IceCreamArt() {
  const t = `translate(${CONE.tipX} ${CONE.tipY}) scale(${CONE.scale}) translate(0 -150)`
  return (
    <g class="ice-cream">
      <defs dangerouslySetInnerHTML={{ __html: IC_DEFS }} />
      {/* Contact shadow: a soft oval just below the cone tip (≈55 × 6 px at 390 px, ~10% black) */}
      <defs>
        <radialGradient id="cone-shadow">
          <stop offset="0" stop-color="#000" stop-opacity="0.12" />
          <stop offset="0.55" stop-color="#000" stop-opacity="0.09" />
          <stop offset="1" stop-color="#000" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse class="cone-shadow" cx={CONE.tipX} cy={CONE.tipY + 6} rx="28" ry="3" fill="url(#cone-shadow)" />
      <g transform={t} dangerouslySetInnerHTML={{ __html: IC_CONE }} />
      <g class="scoop" style={{ transformOrigin: `${CONE.tipX}px ${SCOOP_ORIGIN_Y}px` }}>
        <g transform={t} dangerouslySetInnerHTML={{ __html: IC_SCOOP }} />
      </g>
    </g>
  )
}

/** Soft clouds across the whole page. */
export function CloudsArt() {
  const puff = (x: number, y: number, s: number, o = 0.9) => (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={o}>
      <ellipse cx="0" cy="0" rx="60" ry="26" />
      <ellipse cx="-30" cy="-12" rx="30" ry="24" />
      <ellipse cx="18" cy="-22" rx="36" ry="30" />
      <ellipse cx="50" cy="-6" rx="26" ry="20" />
    </g>
  )
  return (
    <svg class="clouds" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <filter id="soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <g fill="#fff" filter="url(#soft)">
        {puff(110, 230, 1.4, 0.7)}
        {puff(1080, 170, 1.6, 0.75)}
        {puff(280, 700, 2.2, 0.85)}
        {puff(950, 650, 2, 0.8)}
        {puff(640, 380, 0.9, 0.4)}
        {puff(60, 520, 1.2, 0.55)}
        {puff(1160, 450, 1.1, 0.5)}
      </g>
    </svg>
  )
}
