/**
 * Sound, synthesised with Web Audio (no audio files to download):
 *  - a very soft music-box loop in the background
 *  - the balloon pop
 *  - the fall (a falling whistle, then a soft thud as the cow lands)
 * The AudioContext can only start inside a user gesture, so unlockAudio() is called
 * from the first tap / key press. A mute toggle is persisted per visitor.
 */
type Sfx = 'pop' | 'fall' | 'land'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let musicBus: GainNode | null = null
let musicTimer: number | undefined
let nextNoteAt = 0
let step = 0

let muted = (() => {
  try {
    // Sound is OFF by default; it only plays after the visitor turns it on.
    return localStorage.getItem('lb-muted') !== '0'
  } catch {
    return true
  }
})()

export const isMuted = () => muted
export function setMuted(m: boolean) {
  muted = m
  try {
    localStorage.setItem('lb-muted', m ? '1' : '0')
  } catch {
    /* storage unavailable: keep it for this visit only */
  }
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05)
}

/** Call from inside a user gesture (tap / key) so audio is allowed to start. */
export function unlockAudio() {
  // iOS: play through the silent switch, like a video would (Safari 16.4+).
  try {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
    if (session) {
      if (session.type !== 'playback') session.type = 'playback'
    } else {
      playSilentMediaLoop() // older iOS: a playing <audio> element moves the page to the media channel
    }
  } catch {
    /* not supported: fine */
  }
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 0.9
    master.connect(ctx.destination)
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return
      if (document.hidden) void ctx.suspend()
      else void ctx.resume()
    })
    startMusic()
  }
  if (ctx.state === 'suspended' && !document.hidden) void ctx.resume()
}

/**
 * Older iOS mutes Web Audio when the ringer switch is on silent, but not <audio>/<video>.
 * Playing a looping, silent <audio> element (started inside the gesture) switches the page
 * to the media channel, and Web Audio then plays through like a video would.
 */
let silentEl: HTMLAudioElement | null = null
function playSilentMediaLoop() {
  if (silentEl) return
  const rate = 8000
  const samples = rate / 2 // 0.5 s of silence, 8-bit mono WAV
  const buf = new ArrayBuffer(44 + samples)
  const v = new DataView(buf)
  const str = (o: number, t: string) => [...t].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF'); v.setUint32(4, 36 + samples, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true)
  str(36, 'data'); v.setUint32(40, samples, true)
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128)
  silentEl = document.createElement('audio')
  silentEl.setAttribute('playsinline', '')
  silentEl.setAttribute('x-webkit-airplay', 'deny')
  silentEl.loop = true
  silentEl.preload = 'auto'
  silentEl.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))
  void silentEl.play().catch(() => {
    silentEl = null // not allowed from this gesture; retried on the next one
  })
}

/* ─── Background music: a gentle music-box loop (C major, I–vi–IV–V, 84 bpm) ─── */
const BEAT = 60 / 84 / 2 // eighth notes
const CHORDS = [
  [60, 64, 67, 72], // C
  [57, 60, 64, 69], // Am
  [53, 57, 60, 65], // F
  [55, 59, 62, 67], // G
]
// arpeggio pattern over 8 eighths: indexes into the chord (−1 = rest)
const PATTERN = [0, 2, 1, 3, 2, 1, -1, 2]
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

function startMusic() {
  if (!ctx || !master) return
  musicBus = ctx.createGain()
  musicBus.gain.value = 0
  musicBus.gain.setTargetAtTime(1, ctx.currentTime, 1.2) // slow fade-in
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 2600
  musicBus.connect(lp).connect(master)
  nextNoteAt = ctx.currentTime + 0.15
  step = 0
  const schedule = () => {
    if (!ctx || !musicBus) return
    while (nextNoteAt < ctx.currentTime + 0.3) {
      const bar = Math.floor(step / 8) % CHORDS.length
      const pos = step % 8
      const chord = CHORDS[bar]
      if (pos === 0) pad(chord[0] - 12, nextNoteAt, BEAT * 8)
      const idx = PATTERN[pos]
      if (idx >= 0) bell(chord[idx] + 12, nextNoteAt)
      nextNoteAt += BEAT
      step++
    }
  }
  schedule()
  musicTimer = window.setInterval(schedule, 100)
}

function bell(midi: number, t: number) {
  if (!ctx || !musicBus) return
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.035, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9)
  g.connect(musicBus)
  for (const [mult, lvl] of [
    [1, 1],
    [2, 0.18],
  ]) {
    const o = ctx.createOscillator()
    const og = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = hz(midi) * mult
    og.gain.value = lvl
    o.connect(og).connect(g)
    o.start(t)
    o.stop(t + 1)
  }
}

function pad(midi: number, t: number, dur: number) {
  if (!ctx || !musicBus) return
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.03, t + 0.6)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  g.connect(musicBus)
  const o = ctx.createOscillator()
  o.type = 'triangle'
  o.frequency.value = hz(midi)
  o.connect(g)
  o.start(t)
  o.stop(t + dur + 0.05)
}

export const isMusicPlaying = () => musicTimer !== undefined && !!ctx && ctx.state === 'running'

/* ─── Effects ─── */
const noise = (c: AudioContext, seconds: number) => {
  const buf = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * seconds)), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  return src
}

const env = (c: AudioContext, t: number, peak: number, attack: number, decay: number) => {
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(peak, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  return g
}

const tone = (c: AudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, peak: number) => {
  const o = c.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, t)
  o.frequency.exponentialRampToValueAtTime(f1, t + dur)
  const g = env(c, t, peak, 0.005, dur)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + dur + 0.05)
}

export function play(name: Sfx, opts: { duration?: number } = {}) {
  if (!ctx || !master) return
  if (ctx.state !== 'running' && !document.hidden) void ctx.resume() // iOS can leave it suspended after the first touch
  if (!muted) performance.mark(`lb:sfx:${name}`)
  const c = ctx
  const out = master
  const t = c.currentTime + 0.005
  switch (name) {
    case 'pop': {
      // bright balloon snap + rubbery body
      const n = noise(c, 0.12)
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2400
      bp.Q.value = 0.9
      n.connect(bp).connect(env(c, t, 0.6, 0.002, 0.09)).connect(out)
      n.start(t)
      tone(c, out, 'triangle', 520, 140, t, 0.09, 0.35)
      break
    }
    case 'fall': {
      // cartoon whistle, dropping in pitch for the length of the fall
      const d = Math.max(0.2, opts.duration ?? 0.35)
      tone(c, out, 'sine', 1400, 360, t, d, 0.12)
      break
    }
    case 'land': {
      // end of the fall: a soft, wet thud into the scoop
      const n = noise(c, 0.3)
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(1400, t)
      lp.frequency.exponentialRampToValueAtTime(220, t + 0.25)
      n.connect(lp).connect(env(c, t, 0.55, 0.004, 0.24)).connect(out)
      n.start(t)
      tone(c, out, 'sine', 150, 55, t, 0.22, 0.5)
      break
    }
  }
}

/**
 * iOS Safari only lets audio start from touchend/click (not touchstart/pointerdown), so keep
 * retrying the unlock on those gestures until the context is actually running.
 */
if (typeof window !== 'undefined') {
  const retry = () => {
    if (!ctx) return // nothing created yet: the app calls unlockAudio() on the first gesture
    if (ctx.state !== 'running' && !document.hidden) void ctx.resume()
  }
  for (const ev of ['touchend', 'click', 'keydown'] as const) window.addEventListener(ev, retry, { passive: true })
}
