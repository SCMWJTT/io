import { createMap } from './map.js'
import './rich-map.js'

const dialog = document.querySelector('#photo-viewer')
const viewerImage = dialog.querySelector('[data-view-img]')
const viewerCaption = dialog.querySelector('[data-view-caption]')
const viewerCount = dialog.querySelector('[data-view-count]')
const prev = dialog.querySelector('[data-view-prev]')
const next = dialog.querySelector('[data-view-next]')
let queue = []
let index = 0
let initiator

function showPhoto() {
  const item = queue[index]
  viewerImage.src = item.dataset.src
  viewerImage.alt = item.dataset.alt || ''
  viewerCaption.textContent = item.dataset.caption || ''
  viewerCount.textContent = (index + 1) + ' / ' + queue.length
  prev.disabled = index === 0
  next.disabled = index === queue.length - 1
}

document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const target = event.target instanceof Element ? event.target.closest('[data-view-photo]') : null
  if (!target?.dataset.src || typeof dialog.showModal !== 'function') return
  const group = target.closest('[data-view-group]')
  queue = group ? Array.from(group.querySelectorAll('[data-view-photo][data-src]')) : [target]
  index = queue.indexOf(target)
  if (index < 0) return
  event.preventDefault()
  initiator = target
  showPhoto()
  if (!dialog.open) dialog.showModal()
  dialog.querySelector('[data-view-close]').focus()
})
dialog.querySelector('[data-view-close]').addEventListener('click', () => dialog.close())
dialog.addEventListener('close', () => { viewerImage.removeAttribute('src'); initiator?.focus() })
prev.addEventListener('click', () => { if (index > 0) { index--; showPhoto() } })
next.addEventListener('click', () => { if (index < queue.length - 1) { index++; showPhoto() } })
dialog.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') prev.click()
  if (event.key === 'ArrowRight') next.click()
})

for (const range of document.querySelectorAll('[data-compare-range]')) {
  const comparison = range.closest('.comparison')
  range.addEventListener('input', () => comparison.style.setProperty('--compare-split', range.value + '%'))
  comparison.classList.add('slider-ready')
  range.hidden = false
}

const panels = [...document.querySelectorAll('[data-map-panel]')]
const cache = new WeakMap()
async function initializeMap(panel) {
  if (cache.has(panel)) return
  cache.set(panel, true)
  const canvas = panel.querySelector('[data-map-canvas]')
  try {
    const links = [...panel.querySelectorAll('[data-lat][data-lon]')]
    if (!links.length) return
    canvas.hidden = false
    const { L, map } = await createMap(canvas)
    const bounds = []
    const groups = new Map()
    for (const link of links) {
      const pt = [Number(link.dataset.lat), Number(link.dataset.lon)]
      const key = pt.join(',')
      if (!groups.has(key)) groups.set(key, { pt, links: [] })
      groups.get(key).links.push(link)
    }
    for (const group of groups.values()) {
      bounds.push(group.pt)
      const marker = L.marker(group.pt, { alt:'Open photograph location', icon:L.divIcon({ className:'map-dot',iconSize:[16,16] }) }).addTo(map)
      marker.on('click', () => {
        if (group.links.length === 1) { group.links[0].click(); return }
        const popup = document.createElement('div')
        for (const link of group.links) {
          const row = document.createElement('div')
          const button = document.createElement('button')
          button.type = 'button'
          button.textContent = link.textContent
          button.addEventListener('click', () => link.click())
          row.append(button)
          popup.append(row)
        }
        marker.bindPopup(popup).openPopup()
      })
    }
    map.fitBounds(bounds, { padding:[30,30], maxZoom: 15 })
    setTimeout(() => map.invalidateSize(), 100)
    panel.querySelector('details').open = false
    const expand = panel.querySelector('[data-map-expand]')
    if (expand) {
      expand.hidden = false
      function resize(expanded) {
        panel.classList.toggle('map-expanded', expanded)
        expand.setAttribute('aria-expanded', String(expanded))
        expand.textContent = expanded ? 'Close expanded map ×' : 'Expand map ↗'
        map.invalidateSize()
        map.fitBounds(bounds,{ padding:[30,30], maxZoom:expanded ? 16 : 15 })
      }
      expand.addEventListener('click', () => resize(!panel.classList.contains('map-expanded')))
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !dialog.open && panel.classList.contains('map-expanded')) { resize(false); expand.focus() }
      })
    }
  } catch (error) {
    canvas.hidden = true
    console.warn('Map unavailable. Its photographs remain available in the list.', error)
  }
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { observer.unobserve(entry.target); initializeMap(entry.target) }
  }, { rootMargin:'250px' })
  panels.forEach(panel => observer.observe(panel))
} else panels.forEach(initializeMap)
