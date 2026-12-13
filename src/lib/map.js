let leaflet

export async function createMap(canvas) {
  const L = await (leaflet ??= import('leaflet').then(module => module.default))
  const map = L.map(canvas, { scrollWheelZoom: false })
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map)
  return { L, map }
}
