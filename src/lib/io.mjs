export const ioStandards = ['0.1', '0.2', '0.3', '0.4']

export const types = {
  'full-width': 'Full-width', 'gallery-poster': 'Gallery Poster', 'inset-image': 'Inset Image',
  'gallery-grid': 'Gallery Grid', 'story-card': 'Story Card', 'photo-sequence': 'Photo Sequence',
  'annotated-detail': 'Annotated Detail', 'map-inset': 'Map Inset',
  'map-group': 'Map Group', 'story-icon': 'Story Icon', 'story-bar': 'Story Bar', 'comparison-pair': 'Comparison Pair',
}

export function plainText(md) {
  return md.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '').replace(/^\s*[-*+>]\s+/gm, '')
    .replace(/[*_\x60~]/g, '').replace(/\s+/g, ' ').trim()
}

export function paragraphs(md = '') {
  const result = []
  let fence = false
  for (const block of md.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const text = block.trim()
    if (!text) continue
    const fences = (text.match(/^\x60{3}/gm) ?? []).length
    if (!fence && !text.startsWith('\x60\x60\x60')) result.push(text)
    if (fences % 2) fence = !fence
  }
  return result
}

export function compareIO(a, b) {
  return (a.placement?.order ?? 0) - (b.placement?.order ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

export function box(value) {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) return null
  const [x, y, w, h] = value
  return x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.000001 && y + h <= 1.000001 ? value : null
}

export function framing(item, photo, aspect) {
  const crop = box(item?.crop) ?? [0, 0, 1, 1]
  const keep = box(item?.keep)
  const source = photo.width / photo.height || 1.5
  const frame = [...crop]
  if (keep && (keep[0] < crop[0] || keep[1] < crop[1] || keep[0] + keep[2] > crop[0] + crop[2] || keep[1] + keep[3] > crop[1] + crop[3])) return [0, 0, 1, 1]
  if (!aspect) return frame
  const ratio = crop[2] * source / crop[3]
  const axis = ratio > aspect ? 0 : 1
  const size = axis === 0 ? crop[3] * aspect / source : crop[2] * source / aspect
  if (keep && (keep[axis] < crop[axis] || keep[axis] + keep[axis + 2] > crop[axis] + crop[axis + 2] || keep[axis + 2] > size)) return [0, 0, 1, 1]
  const center = keep ? keep[axis] + keep[axis + 2] / 2 : crop[axis] + crop[axis + 2] / 2
  frame[axis] = Math.max(crop[axis], Math.min(crop[axis] + crop[axis + 2] - size, center - size / 2))
  frame[axis + 2] = size
  return frame
}

export function overlayFits(keep, frame, side) {
  if (!box(keep)) return true
  const [x, y, w, h] = keep
  const [left, top, width, height] = frame
  if (side === 'left') return x >= left + width * .57
  if (side === 'right') return x + w <= left + width * .43
  if (side === 'top') return y >= top + height * .38
  return y + h <= top + height * .62
}

const edges = ['left', 'right', 'top', 'bottom']
const textPositions = ['bottom-left', 'bottom-right', 'top-left', 'top-right', 'left', 'right', 'center']
const overlayDirections = { left: 'to right', right: 'to left', top: 'to bottom', bottom: 'to top' }

export function photoTextStyle(io, autoPosition) {
  const position = textPositions.includes(io.textPosition) ? io.textPosition : autoPosition
  if (!position) return null
  const overlay = io.overlay ?? {}
  const side = position.endsWith('right') ? 'right' : position.endsWith('left') ? 'left' : 'bottom'
  const from = edges.includes(overlay.from) ? overlay.from : position.startsWith('top') ? 'top' : side
  const light = overlay.colour === 'light'
  const strength = Number.isFinite(overlay.strength) ? Math.min(1, Math.max(0, overlay.strength)) : .55
  const tint = 'rgb(' + (light ? '255 253 244' : '19 30 24') + ' / ' + strength + ')'
  let background = 'linear-gradient(' + overlayDirections[from] + ', ' + tint + ', transparent 70%)'
  if (overlay.kind === 'none') background = 'none'
  if (overlay.kind === 'solid') background = tint

  const darkText = io.textTone === 'dark' || (io.textTone !== 'light' && light)
  return {
    position,
    style: { '--io-overlay': background, '--io-text': darkText ? 'var(--dark)' : 'var(--light)' },
  }
}

export function photoTextBox(io) {
  if (!((io.type === 'gallery-poster' && (!io.layout || io.layout === 'overlay')) ||
        (io.type === 'full-width' && io.captionOn === 'image'))) return null
  const t = io.textBox
  const bounds = box(t?.box)
  if (!bounds) return null
  const [x, y, w, h] = bounds
  const offsetX = x + w / 2 - .5
  const offsetY = y + h / 2 - .5
  const side = Math.abs(offsetX) > Math.abs(offsetY) ? (offsetX < 0 ? 'left' : 'right') : (offsetY < 0 ? 'top' : 'bottom')
  const overlay = io.overlay ?? (io.fade === 'bottom' ? { from: 'bottom' } : undefined)
  const style = photoTextStyle({ overlay, textTone: io.textTone }, side).style
  const panel = t.panel ?? {}
  const opacity = Number.isFinite(panel.opacity) ? Math.min(1, Math.max(0, panel.opacity)) : .6
  const panelColour = { dark: '19 30 24', light: '255 253 244' }
  const tint = Object.hasOwn(panelColour, panel.colour) ? 'rgb(' + panelColour[panel.colour] + ' / ' + opacity + ')' : 'transparent'
  return {
    align: ['right', 'center'].includes(t.align) ? t.align : 'left',
    size: ['s', 'l'].includes(t.size) ? t.size : 'm',
    shorten: t.deck === 'shorten',
    style: {
      ...style,
      '--box-x': x * 100 + '%', '--box-y': y * 100 + '%',
      '--box-w': w * 100 + '%', '--box-h': h * 100 + '%',
      '--box-panel': tint, '--box-radius': panel.corners === 'rounded' ? '1rem' : '0',
      '--box-mobile-ground': style['--io-text'] === 'var(--dark)' ? 'var(--light)' : 'var(--dark)',
    },
  }
}

const isPoint = value => Array.isArray(value) && value.length === 2 &&
  value.every(coordinate => Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1)

export function annotationMarks(marks, [fx, fy, fw, fh]) {
  if (!Array.isArray(marks)) return []
  const project = ([x, y]) => [(x - fx) / fw * 100, (y - fy) / fh * 100]
  return marks.flatMap((mark, index) => {
    const geometry = ['rect', 'circle'].includes(mark?.shape) ? box(mark.box) : null
    const points = mark?.shape === 'arrow' ? [mark.from, mark.to] : mark?.points
    const line = ['arrow', 'line'].includes(mark?.shape) && Array.isArray(points) &&
      points.length >= 2 && points.length <= 200 && points.every(isPoint) ? points.map(project) : null
    const anchor = geometry?.slice(0, 2) ?? (line ? points[0] : mark?.shape === 'point' && isPoint(mark.at) ? mark.at : null)
    if (!anchor) return []

    const [x, y] = project(anchor)
    const rect = geometry && { x, y, width: geometry[2] / fw * 100, height: geometry[3] / fh * 100 }
    const visible = x <= 100 && y <= 100 && x + (rect?.width ?? 0) >= 0 && y + (rect?.height ?? 0) >= 0
    const left = Math.max(0, x)
    const top = Math.max(0, y)
    const style = { left: left + '%', top: top + '%' }
    if (rect && mark.shape === 'rect') {
      style.width = Math.min(rect.width + x - left, 100 - left) + '%'
      style.height = Math.min(rect.height + y - top, 100 - top) + '%'
    }
    return [{ ...mark, number: index + 1, rect, line, visible, labelLeft: left > 55, style }]
  })
}

function mapGroupsFor(records, model) {
  const map = new Map()
  for (const io of records) {
    const cover = io.items?.[0]
    if (io.type !== 'map-group' || !model.photos.has(cover?.photoId)) continue
    const story = model.owner(io.destination?.kind === 'story' ? io.destination : io.owner)
    if (!story || !['lead', 'body', 'end'].includes(io.placement?.slot)) continue
    const seen = new Set([cover.photoId])
    const take = item => {
      if (!model.photos.has(item?.photoId) || seen.has(item.photoId)) return false
      seen.add(item.photoId)
      return true
    }
    const subgroups = (Array.isArray(io.subgroups) ? io.subgroups : []).flatMap(group =>
      take(group?.representative) ? [{ representative: group.representative, members: (Array.isArray(group.members) ? group.members : []).filter(take) }] : [])
    const photoAnchor = io.anchor?.kind === 'photo' ? model.position(model.photos.get(io.anchor.photoId)) : null
    map.set(io.id, { ...io, items: [cover], subgroups, destinationHref: story.href,
      context: story.record, center: photoAnchor ?? model.position(story.record) })
  }
  return map
}

export function organize(records, model) {
  const plans = new Map()
  const notes = new Map()
  const atlas = new Map()
  const bars = new Map()
  const sorted = [...records].sort(compareIO)
  const mapGroups = mapGroupsFor(sorted, model)
  const atlasTypes = { 'story-icon': 'icon', 'story-bar': 'bar', 'map-group': 'group' }
  function addToAtlas(destination, entry) {
    if (!atlas.has(destination)) atlas.set(destination, {})
    const story = atlas.get(destination)
    const key = atlasTypes[entry.type]
    if (story[key]) return false
    story[key] = entry
    return true
  }
  for (const io of sorted) {
    const owner = model.owner(io.owner)
    const slot = io.placement?.slot
    const report = { io, href: owner?.href, status: 'Shown', detail: '' }
    if (typeof io.id !== 'string' || !Object.hasOwn(types, io.type)) {
      notes.set(io, { ...report, status: 'Skipped', detail: 'Unknown IO type or missing ID' })
      continue
    }
    const atlasOnly = slot === 'atlas' && ['story-icon', 'story-bar'].includes(io.type)
    const slots = {
      'story-icon': ['atlas'], 'story-bar': ['atlas', 'end'], 'comparison-pair': ['body', 'end'],
    }
    if (!owner || !(slots[io.type] ?? ['lead', 'body', 'end']).includes(slot)) {
      notes.set(io, { ...report, status: 'Skipped', detail: 'Unknown owner or placement' })
      continue
    }
    let items = (Array.isArray(io.items) ? io.items : []).filter(item => model.photos.has(item?.photoId))
    const missing = (io.items?.length ?? 0) - items.length
    if (io.type === 'gallery-grid' && io.source) {
      const source = model.owner(io.source)
      items = (source?.members ?? []).filter(id => model.photos.has(id)).map(photoId => ({ photoId }))
    }
    const linkedMap = io.type === 'map-inset' && mapGroups.has(io.mapGroupId)
    if (io.type === 'map-inset' && !linkedMap) {
      if (!io.items?.length) items = (owner.members ?? []).map(photoId => ({ photoId }))
      items = items.filter(item => model.position(model.photos.get(item.photoId)))
    }
    const min = ['photo-sequence', 'comparison-pair'].includes(io.type) ? 2 : linkedMap ? 0 : 1
    const badPair = io.type === 'comparison-pair' && (items.length !== 2 || items[0]?.photoId === items[1]?.photoId)
    const group = mapGroups.get(io.id)
    if (items.length < min || badPair || (io.type === 'map-group' && !group)) {
      notes.set(io, { ...report, status: 'Skipped', detail: io.type === 'map-inset' ? 'No positioned photos' : 'Too few delivered photos' })
      continue
    }
    if (!plans.has(owner.href)) plans.set(owner.href, { lead: [], body: new Map(), end: [] })
    const plan = plans.get(owner.href)
    const destination = model.owner(io.destination)
    const entry = group ?? { ...io, items, destinationHref: destination?.href, context: owner.record }
    if (atlasOnly) {
      const placed = io.destination?.kind === 'story' && destination && addToAtlas(destination.href, entry)
      if (placed && io.type === 'story-bar') bars.set(io.id, entry)
      notes.set(io, placed ? { ...report, href: '/atlas/', detail: 'Atlas' }
        : { ...report, status: 'Skipped', detail: destination ? 'Another object already represents this Story' : 'No delivered Story destination' })
      continue
    }
    const warnings = []
    if (missing > 0) warnings.push(missing + ' missing photo references')
    if (!destination && ['gallery-poster', 'story-card'].includes(io.type)) warnings.push('No delivered destination')
    if (slot === 'lead' && plan.lead.length) {
      notes.set(io, { ...report, status: 'Skipped', detail: 'Another object already occupies the lead slot' })
      continue
    }
    if (slot === 'body') {
      const quote = io.placement.anchor?.quote
      const blocks = paragraphs(owner.writeup)
      const index = typeof quote === 'string' && quote ? blocks.findIndex(block => plainText(block).startsWith(quote)) : -1
      if (index < 0) {
        plan.end.push(entry)
        report.status = 'Moved'
        warnings.push('Paragraph anchor unavailable; placed after the write-up')
      } else {
        const key = index + ':' + (io.placement.anchor.side === 'before' ? 'before' : 'after')
        if (!plan.body.has(key)) plan.body.set(key, [])
        plan.body.get(key).push(entry)
      }
    } else plan[slot].push(entry)
    if (entry.type === 'map-group' && entry.atlas === true) addToAtlas(entry.destinationHref, entry)
    if (entry.type === 'story-bar') bars.set(entry.id, entry)
    notes.set(io, { ...report, detail: warnings.join(' · ') })
  }
  for (const plan of plans.values()) plan.end.sort(compareIO)
  return { plans, atlas, bars, mapGroups, notes: [...notes.values()] }
}
