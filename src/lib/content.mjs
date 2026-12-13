import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import yaml from 'js-yaml'
import { ioStandards, organize } from './io.mjs'

const current = existsSync('content/manifest.json')
const folder = process.env.IO_DELIVERY_DIR ?? (current ? 'content' : 'fixtures/caroni')
function read(name, fallback) {
  const path = join(folder, name + '.json')
  if (!existsSync(path)) return fallback
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
}
export const manifest = read('manifest', {})
export const siteCleared = manifest.siteCleared === true
const readEditorial = (name, fallback) => siteCleared ? fallback : read(name, fallback)
export const usingSample = manifest.site?.key === 'io-sample'
export const publishId = manifest.publishId ?? manifest.id ?? (usingSample ? 'Sample delivery' : 'Local delivery')
export const photos = new Map(readEditorial('photos', []).map(p => [p.id, p]))
export const collections = readEditorial('series', [])
const featureRecords = readEditorial('features', [])
const facets = readEditorial('facets', { nodes: [], trees: [] })
const token = value => encodeURIComponent(value)
export const collectionHref = c => '/collections/' + token(c.slug || c.id) + '/'
export const storyHref = (c, s) => {
  const parts = Array.isArray(s.path) ? [...s.path] : []
  if (parts[0] === c.slug || parts[0] === c.id) parts.shift()
  return collectionHref(c) + (parts.length ? parts : [s.slug || s.id]).map(token).join('/') + '/'
}
export const photoHref = id => '/photo/' + token(id) + '/'
export const featureHref = f => '/features/' + token(f.slug) + '/'
export const albumHref = a => '/albums/' + token(a.id) + '/'
export const titleOf = r => r?.headline || r?.title || r?.name || r?.label || 'Untitled'
export const coverOf = r => photos.get(r?.cover || r?.members?.[0])
export const storyCopy = s => s?.writeup || s?.summary || ''
export const collectionCopy = c => c?.narrative || c?.summary || ''
export const stories = collections.flatMap(c => (c.parts ?? []).filter(s => s.published !== false).map(s => ({ c, s, href: storyHref(c,s) })))
export const albums = facets.nodes.map(n => {
  const descendants = new Set(facets.nodes.filter(child => child.id === n.id || child.path?.includes(n.id)).map(child => child.id))
  const members = [...photos.values()].filter(p => p.facets?.[n.tree]?.some(id => descendants.has(id))).map(p => p.id)
  return { ...n, members, cover: photos.has(n.cover) ? n.cover : members[0] }
}).filter(n => n.members.length || n.stories?.length || n.storyCount)

export const features = featureRecords.filter(f => /^[a-z0-9-]+$/.test(f.slug)).flatMap(f => {
  const roots = process.env.IO_DELIVERY_DIR ? [join(folder, 'features')] : [join(folder, 'features'), 'features']
  const path = roots.map(root => join(root, f.slug, 'index.md')).find(existsSync)
  if (!path) return []
  const text = readFileSync(path, 'utf8')
  const packet = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)/)
  const meta = packet ? yaml.load(packet[1], { schema: yaml.JSON_SCHEMA }) : {}
  if (meta?.status && meta.status !== 'published') return []
  return [{ ...f, ...meta, slug: f.slug, cover: meta?.cover || f.cover || f.key?.[0] || f.photos?.[0], body: packet?.[2] ?? text }]
})

function owner(ref) {
  if (!ref) return
  if (ref.kind === 'site') return { href: '/' }
  const c = collections.find(c => c.id === ref.collectionId)
  if (!c) return
  if (ref.kind === 'collection') return { href: collectionHref(c), members: c.members, writeup: collectionCopy(c), record: c }
  if (ref.kind !== 'story') return
  const story = stories.find(({ c, s }) => c.id === ref.collectionId && s.id === ref.storyId)
  if (story) return { href: story.href, members: story.s.members, writeup: storyCopy(story.s), record: story.s }
}

export function imageSrc(p, preferred = 1200) {
  if (!p) return ''
  const spec = manifest.images ?? {}
  const sizes = spec.sizes?.filter(n => Number.isInteger(n) && n > 0) ?? []
  const size = sizes.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0]
  if (!size) return ''
  const photoId = token(p.id)
  if (spec.store !== 'r2') return (usingSample ? '/sample-images/' : '/images/') + size + '/' + photoId + '.jpg'
  const hash = String(p.imageHash ?? '').replace(/^sha256:/, '').slice(0, 8)
  if (!/^https:\/\//.test(spec.base ?? '') || !/^[a-f0-9]{8}$/i.test(hash)) return ''
  return spec.base.replace(/\/$/, '') + '/' + size + '/' + photoId + '-' + hash + '.jpg'
}

export const position = p => {
  const { lat, lon } = p?.position ?? {}
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180 ? [lat, lon] : null
}
const raw = siteCleared ? undefined : manifest.imageObjects
export const ioVersion = raw?.standard
const { plans, notes, atlas, bars, mapGroups } = organize(ioStandards.includes(ioVersion) && Array.isArray(raw.objects) ? raw.objects : [], { owner, photos, position })
export const diagnostics = notes
export const mapGroupFor = id => mapGroups.get(id)
export const storyBarFor = id => bars.get(id)
export const atlasStories = stories.flatMap(({ s, href }) => {
  const entry = atlas.get(href)
  return entry ? [{ story: s, href, ...entry }] : []
})
export const planFor = path => plans.get(path) ?? { lead: [], body: new Map(), end: [] }

const esc = s => s.replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c])
export function inline(text = '') {
  return esc(text).replace(/\[([^\]]+)\]\(((?:https:\/\/|\/(?!\/))[^\s)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>')
}

export function captionFor(p, item, context) {
  const copy = context?.texts?.[p?.id]
  return {
    alt: item?.alt || copy?.alt || p?.alt || '',
    caption: item?.caption || copy?.caption || p?.caption || '',
    title: item?.title || copy?.title || p?.title || '',
  }
}
