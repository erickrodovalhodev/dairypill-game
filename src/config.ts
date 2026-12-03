/**
 * Everything a marketer might want to change lives here.
 *  - Headline: from the creative brief.
 *  - Victory copy: from the creative brief. The 20% offer is simulated for the take-home.
 */
export const DESTINATION_URL = 'https://dairypill.com/products/starter-kit'
/** Where "No thanks" goes: the DairyPill homepage. */
export const HOME_URL = 'https://dairypill.com/'

export const COPY = {
  headline: 'Pop the lactose balloon.',
  teaseLead: 'Win ',
  teaseHighlight: '20% off',
  teaseTail: ' your first Starter Kit.',
  // Victory state
  winTitle: 'One pill to get ice cream back on the menu.',
  winOfferLead: 'You unlocked ',
  winOfferHighlight: '20% off*',
  winOfferTail: ' your first Starter Kit.',
  cta: 'Shop the Starter Kit',
  noThanks: 'No thanks',
  demoNote: '*Demo offer only.',
}

/** Scene units (SVG viewBox 360 × 600). */
export const SCENE = { w: 360, h: 607 } // a little room under the cone tip for its contact shadow

/**
 * The floating rig (dairypill-single-balloon.svg, 160 × 245): balloon centre x 88 (≈ 76 units wide,
 * sized at runtime to ≈ 80 px on screen), string 88→137, cow drawn at y 125 (hooves ≈ y 233).
 */
export const RIG = {
  w: 160,
  h: 245,
  balloonPx: 80, // target on-screen balloon width (the balloon is 76 rig units wide)
  balloonUnits: 76,
  swingPx: 40, // each side of centre → ≈ 80 px from turn to turn
  minScale: 1.035, // never smaller than this (rig units → scene units), e.g. on desktop
  maxScale: 1.5,
  hoofGap: 100, // scene units between the hanging hooves and the top of the scoop (room for the drop)
  anchorX: 88, // balloon / string / harness centre line
  centerX: 180, // scene x where the swing is centred (= cone centre)
  halfPeriodS: 1, // one turning point to the other
  hoofY: 233, // rig y of the cow's hooves
  cowTopY: 136, // rig y of the cow's head/horns
  cowCenterX: 79, // rig x of the cow's visual centre (head to tail), used to land it centred on the scoop
}

/** Ice cream from dairypill-cone.svg, scaled around its cone tip (0, 150). */
export const CONE = { tipX: 180, tipY: 598, scale: 0.74 }
export const SCOOP_TOP = CONE.tipY + (-104 - 150) * CONE.scale // ≈ 410
export const SCOOP_ORIGIN_Y = CONE.tipY - 150 * CONE.scale // squash pivot (base of the scoop)

/** The DairyPill tablet waits beside the cone (scene units) until the balloon is tapped. */
export const TABLET = { x: 96, y: 556, size: 34 }

export const TIMING = {
  popMs: 140, // balloon burst before the cow starts to fall
  shotMs: 340, // the DairyPill tablet's flight from the launcher to the balloon
}
