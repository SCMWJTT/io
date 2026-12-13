import { createMap } from './map.js'

function markerPoint(L, point, occupied) {
  const clear = candidate => occupied.every(other => candidate.distanceTo(other) >= 46)
  if (clear(point)) return point
  for (let ring = 1; ; ring++) {
    const count = ring * 8
    for (let i = 0; i < count; i++) {
      const angle = i * 2 * Math.PI / count
      const candidate = point.add(L.point(Math.cos(angle), Math.sin(angle)).multiplyBy(48 * ring))
      if (clear(candidate)) return candidate
    }
  }
}

function markerIcon(L, link) {
  const square = link.hasAttribute('data-map-square')
  const icon = document.createElement('span')
  const thumbnail = link.querySelector('.picture')
  if (thumbnail) icon.append(thumbnail.cloneNode(true))
  else if (link.dataset.mapThumb) {
    const image = document.createElement('img')
    image.src = link.dataset.mapThumb
    image.alt = ''
    icon.append(image)
  } else icon.textContent = '•'
  icon.setAttribute('aria-hidden', 'true')
  return L.divIcon({ html:icon, className:'rich-map-marker' + (square ? ' is-square' : ''), iconSize:[42,42] })
}

async function initialize(panel) {
  const visual = panel.querySelector('[data-rich-visual]')
  if (!visual) return
  const links = [...panel.querySelectorAll('[data-rich-point]')].filter(link => link.closest('[data-rich-map]') === panel)
  if (!links.length) return
  const canvas = panel.querySelector('[data-rich-canvas]')
  const back = panel.querySelector('[data-map-back]')
  const status = panel.querySelector('[data-map-status]')
  const initial = panel.dataset.mapInitial
  const center = panel.dataset.mapCenter?.split(',').map(Number)
  let level = initial
  try {
    visual.hidden = false
    const { L, map } = await createMap(canvas)
    const markers = L.layerGroup().addTo(map)
    const atLevel = () => links.filter(link => link.dataset.richPoint === level)
    const coordinates = link => L.latLng(Number(link.dataset.lat), Number(link.dataset.lon))

    function draw() {
      markers.clearLayers()
      const occupied = []
      for (const link of atLevel()) {
        const actual = coordinates(link)
        const point = map.latLngToLayerPoint(actual)
        const space = markerPoint(L, point, occupied)
        occupied.push(space)
        const displaced = map.layerPointToLatLng(space)
        if (!space.equals(point)) L.polyline([actual, displaced], { color:'#17251f', weight:2, interactive:false }).addTo(markers)
        const label = link.dataset.mapLabel || link.textContent.trim()
        const marker = L.marker(displaced, { icon:markerIcon(L, link), title:label, alt:label }).addTo(markers)
        marker.getElement()?.setAttribute('aria-label', label)
        marker.on('click', () => {
          const details = link.closest('details')
          if (link.matches('summary')) {
            details.open = true
            if (link.dataset.richNext) changeLevel(link.dataset.richNext, link)
            else link.focus()
          } else {
            if (details) details.open = true
            link.click()
          }
        })
      }
    }

    function changeLevel(target, source) {
      level = target
      const points = atLevel().map(coordinates)
      const anchor = source && links.includes(source) ? coordinates(source) : null
      if (level === initial && center) {
        const origin = map.project(center, 0)
        const reach = L.point(0, 0)
        for (const point of points) {
          const distance = map.project(point, 0).subtract(origin)
          reach.x = Math.max(reach.x, Math.abs(distance.x))
          reach.y = Math.max(reach.y, Math.abs(distance.y))
        }
        const area = L.latLngBounds(map.unproject(origin.subtract(reach), 0), map.unproject(origin.add(reach), 0))
        map.setView(center, Math.min(15, map.getBoundsZoom(area, false, L.point(88, 88))))
      } else if (points.length) map.fitBounds(points, { padding:[43,43], maxZoom:15 })
      else if (anchor) map.setView(anchor, 15)
      draw()
      if (back) {
        back.hidden = level === initial
        if (source?.getRootNode().activeElement !== source) back.focus({ preventScroll:true })
      }
      if (status) {
        const name = level === 'cover' ? 'Cover' : level === 'groups' ? 'Representatives' : 'Members'
        status.textContent = points.length ? name : name + ' are available in the list.'
      }
    }

    panel.addEventListener('click', event => {
      const link = event.target instanceof Element && event.target.closest('[data-rich-next]')
      if (link && link.closest('[data-rich-map]') === panel) changeLevel(link.dataset.richNext, link)
    })
    back?.addEventListener('click', () => {
      const target = level.startsWith('members-') ? 'groups' : initial
      changeLevel(target)
      if (back.hidden) {
        const marker = markers.getLayers().find(layer => typeof layer.getElement === 'function')
        marker?.getElement()?.focus({ preventScroll:true })
      }
    })
    const control = panel.querySelector('[data-map-control]')
    if (control) control.hidden = false
    map.on('zoomend', draw)
    new ResizeObserver(() => {
      if (canvas.clientWidth) { map.invalidateSize(); draw() }
    }).observe(canvas)
    changeLevel(initial)
  } catch (error) {
    visual.hidden = true
    console.warn('Map unavailable. Its photographs remain available in the list.', error)
  }
}

const richMaps = [...document.querySelectorAll('[data-rich-map]')]
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target)
      initialize(entry.target)
    }
  }, { rootMargin:'150px' })
  richMaps.forEach(panel => observer.observe(panel))
} else richMaps.forEach(initialize)
