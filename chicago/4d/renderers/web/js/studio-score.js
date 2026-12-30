// SPDX-License-Identifier: GPL-3.0-or-later
// The same scene selector and crossfader run in the editor and the walk.
// Published data only selects IDs at a fixed media origin, never executable content.
const site = 'https://custom.polecat.live/fm1/'
const endpoint =
  'https://firestore.googleapis.com/v1/projects/favorable-beach-192305/databases/fm1-studio/documents/soundtracks/chicago'
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, Number(v) || 0))
const hosts = ['chicago.polecat.live', 'dev.chicago.polecat.live']
export async function publishedScore() {
  const res = await fetch(endpoint, {
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(7500),
  })
  if (res.status === 404) return null
  if (!res.ok) throw Error('Unable to check Chicago 4D.')
  const plan = JSON.parse((await res.json()).fields.body.stringValue)
  if (plan?.v !== 1 || !plan.maps) throw Error('Unsupported score version.')
  return plan
}
function district(s) {
  if (s.room) return 'inside'
  if (s.roam?.kind === 'fire' || s.roam?.kind === 'ruins') return s.roam.kind
  if (s.rain > 0.12) return 'rain'
  if ((s.water === 'lake' || s.water === 'river') && s.distance < 38) return s.water
  if (s.crowd >= 6) return 'crowd'
  if (s.night) return 'night'
  return s.moving ? 'walk' : 'idle'
}
export function selectScene(plan, s) {
  const map = plan?.maps?.[s.year]
  if (!map?.zones) return null
  const place = district(s)
  const trip = s.jaunt?.id ? s.jaunt : s.trek
  const path = trip && (map.routes[trip.id] || map.routes[trip.version_of])
  const stop = trip?.stop ?? trip?.goal?.id ?? trip?.goal
  let cue = map.zones[place] || map.zones.walk
  let point = place
  if (path) {
    const index =
      trip.phase === 'opening'
        ? 'opening'
        : ['closing', 'outcome', 'complete', 'done'].includes(trip.phase)
          ? 'closing'
          : path.stops[stop]
            ? stop
            : !s.jaunt
              ? Object.keys(path.stops)[trip.index]
              : null
    point = trip.id + '/' + (index || 'bed')
    cue =
      (index === 'opening' || index === 'closing' ? path[index] : path.stops[index]) || path.bed || cue
  }
  const fx = new Map()
  for (const [id, level, loop] of [
    ...(map.layers || []),
    ...(map.fx?.[place] || []),
    ...(path?.fx?.[point.split('/')[1]] || []),
  ]) {
    if (level > 0) fx.set(id, { id, level: clamp(level), loop: !!loop })
  }
  return {
    cue,
    point,
    place,
    fx: [...fx.values()].slice(0, 8),
    gain: clamp(map.gain),
    rate: clamp(map.rate, 0.8, 1.2),
  }
}
async function decode(ctx, url, signal) {
  const res = await fetch(url, { signal, credentials: 'omit' })
  if (!res.ok) throw Error('Audio unavailable')
  return ctx.decodeAudioData(await res.arrayBuffer())
}
// Personal scores contain only note events and mix settings. Render once from
// the same dry USB samples, without sending a personal library to a walk.
async function renderSong(song, base, signal) {
  if (!(song.duration > 0 && song.duration <= 180) || song.events.length > 6500)
    throw Error('Outside render budget')
  const ctx = new OfflineAudioContext(2, Math.ceil(24000 * song.duration), 24000)
  const out = ctx.createDynamicsCompressor()
  out.threshold.value = -14
  out.ratio.value = 5
  out.connect(ctx.destination)
  const samples = new Map(),
    channels = new Map()
  for (const [i, [, pan]] of song.parts.entries()) {
    const channel = ctx.createStereoPanner()
    channel.pan.value = clamp(pan / 100, -1, 1)
    channel.connect(out)
    channels.set(i, channel)
  }
  const list = song.events.map(([at, off, pitch, lane, velocity]) => {
    const i = song.parts[lane][0]
    if (!Number.isInteger(i) || i < 0 || i > 9) throw Error('Unknown sample')
    const root = (i === 1 ? [36, 48] : i === 9 ? [57, 69, 81] : [48, 60, 72]).reduce((a, b) =>
      Math.abs(a - pitch) < Math.abs(b - pitch) ? a : b,
    )
    const key = i + '-' + root
    if (!samples.has(key)) samples.set(key, decode(ctx, base + 'samples/' + key + '.mp3', signal))
    return { key, i, root, at: at / 1000, off: off / 1000, pitch, lane, velocity }
  })
  await Promise.all(samples.values())
  for (const n of list) {
    const a = ctx.createBufferSource(),
      g = ctx.createGain()
    a.buffer = await samples.get(n.key)
    a.playbackRate.value = 2 ** ((n.pitch - n.root) / 12)
    if (![4, 5, 6].includes(n.i)) {
      a.loop = true
      a.loopStart = 1
      a.loopEnd = Math.min(a.buffer.duration - 0.12, 3.75)
    }
    a.connect(g).connect(channels.get(n.lane))
    g.gain.setValueAtTime(0, n.at)
    g.gain.linearRampToValueAtTime(n.velocity * 0.0058, n.at + 0.008)
    g.gain.setTargetAtTime(0, n.off, 0.042)
    a.start(n.at)
    a.stop(n.off + 0.22)
  }
  const result = await ctx.startRendering()
  for (let c = 0; c < 2; c++) {
    const x = result.getChannelData(c)
    for (let k = 0; k < 960; k++) x[x.length - 1 - k] *= k / 960
  }
  return result
}
export function createStudioScore({
  ctx,
  music,
  ambience,
  preview,
  base = site,
  read = publishedScore,
}) {
  const allowed =
    preview ||
    (hosts.includes(globalThis.location?.hostname) && globalThis.location.pathname.startsWith('/4d/'))
  let plan = preview,
    nextRead = 0,
    reading = false,
    disposed = false,
    scene,
    candidate,
    firstSeen = 0,
    lastSwitch = 0
  const voices = new Map(),
    releasing = new Set(),
    failures = new Map()
  function ramp(v, to, seconds) {
    const p = v.g.gain,
      t = ctx.currentTime
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t)
    else {
      const level = p.value
      p.cancelScheduledValues(t)
      p.setValueAtTime(level, t)
    }
    p.linearRampToValueAtTime(to, t + seconds)
  }
  function release(v, seconds) {
    if (!v) return
    v.abort?.abort()
    clearTimeout(v.timeout)
    if (!v.a) return
    releasing.add(v)
    if (seconds) ramp(v, 0, seconds)
    v.a.stop(ctx.currentTime + seconds + 0.02)
    if (!seconds) {
      v.g.disconnect()
      releasing.delete(v)
    }
  }
  function drop(slot, t) {
    const v = voices.get(slot)
    voices.delete(slot)
    release(v, t)
    if (v?.prior) release(v.prior, t)
  }
  function play(slot, id, level, loop, rate = 1) {
    const isMusic = slot === 'score'
    const signature = plan.revision + ':' + id
    const old = voices.get(slot)
    if (old?.signature === signature) {
      if (old.a && old.level !== level) ramp(old, level, 0.38)
      old.level = level
      return
    }
    if (!/^[\w-]{1,100}$/.test(id) || failures.get(signature) > ctx.currentTime) return
    const v = { id, signature, level, abort: new AbortController() }
    if (old?.prior) {
      v.prior = old.prior
      release(old, 0)
    } else if (old?.a) v.prior = old
    else release(old, 0)
    voices.set(slot, v)
    v.timeout = setTimeout(() => v.abort.abort(), 15000)
    const signal = v.abort.signal
    const song = isMusic && plan.songs?.[id]
    const request = song
      ? renderSong(song, base, signal)
      : decode(ctx, base + 'chicago/' + (isMusic ? 'music/' : 'fx/') + id + '.mp3', signal)
    request
      .then((buffer) => {
        if (disposed || voices.get(slot) !== v || signal.aborted) throw Error('Cancelled')
        const a = ctx.createBufferSource(),
          g = ctx.createGain()
        a.buffer = buffer
        a.loop = loop
        a.playbackRate.value = rate
        a.connect(g).connect(isMusic ? music : ambience)
        g.gain.value = 0
        a.onended = () => {
          a.disconnect()
          g.disconnect()
          releasing.delete(v)
          v.a = null
        }
        a.start()
        v.a = a
        v.g = g
        const fade = isMusic ? 3 : loop ? 1.65 : 0.08
        ramp(v, v.level, fade)
        release(v.prior, fade)
        v.prior = null
      })
      .catch(() => {
        if (voices.get(slot) !== v) return
        failures.set(signature, ctx.currentTime + 45)
        drop(slot, 1.5)
      })
      .finally(() => clearTimeout(v.timeout))
  }
  function reset() {
    for (const key of voices.keys()) drop(key, disposed ? 0 : 0.35)
    candidate = scene = null
    lastSwitch = -Infinity
  }
  return {
    get state() {
      return {
        revision: plan?.revision,
        point: scene?.point,
        place: scene?.place,
        playing: [...voices.values()].flatMap((v) => (v.a ? [v.id] : v.prior?.a ? [v.prior.id] : [])),
      }
    },
    sync(s) {
      if (!allowed || disposed) return false
      if (!s.active) {
        if (voices.size) reset()
        return false
      }
      const t = ctx.currentTime
      // Only an audible, active walk checks for updates. A missing or withdrawn
      // publication delegates straight back to the native mixer.
      if (!preview && !reading && t >= nextRead) {
        reading = true
        nextRead = t + 120
        read()
          .then((value) => {
            if (!disposed) plan = value
          })
          .catch(() => {})
          .finally(() => {
            reading = false
          })
      }
      let next
      try {
        next = selectScene(plan, s)
      } catch {
        next = null
      }
      if (!next) {
        if (voices.size) reset()
        return false
      }
      const key = [s.year, plan.revision, next.point, next.place].join(':')
      if (candidate !== key) {
        firstSeen = t
        candidate = key
      }
      // Avoid musical chatter on brief stops or along a district boundary.
      if (
        !scene ||
        (scene.key !== key &&
          (preview ||
            (s.jaunt?.id || s.trek?.id
              ? t - firstSeen >= 0.35
              : t - firstSeen >= 2.5 && t - lastSwitch >= 7)))
      ) {
        scene = { ...next, key }
        lastSwitch = t
      }
      const wants = new Set()
      if (s.musicOn && scene.cue && scene.gain > 0) {
        wants.add('score')
        play('score', scene.cue, scene.gain, true, scene.rate)
      }
      if (s.fxOn)
        for (const { id, level, loop } of scene.fx) {
          const channel = 'fx/' + id + (loop ? '' : '/' + scene.point)
          wants.add(channel)
          play(channel, id, level * (s.duck ?? 1) * 0.55, loop)
        }
      for (const key of voices.keys()) if (!wants.has(key)) drop(key, key === 'score' ? 0.4 : 1.7)
      const v = voices.get('score')
      return !!(v?.a || v?.prior?.a || (s.musicOn && scene.gain === 0))
    },
    reset,
    dispose() {
      disposed = true
      reset()
      for (const v of releasing) release(v, 0)
      releasing.clear()
    },
  }
}
