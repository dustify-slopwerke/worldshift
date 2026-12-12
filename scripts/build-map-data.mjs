#!/usr/bin/env node
/**
 * Build the map geometry bundled with the app.
 *
 * Inputs (not checked in):
 *   - timezone-boundary-builder `combined-now.json`, simplified with mapshaper
 *   - Natural Earth 1:110m admin-0 countries GeoJSON
 *
 * Usage:
 *   node scripts/build-map-data.mjs /tmp/tz-work/tz-simplified.geojson /tmp/world.geojson
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [, , tzPath, worldPath] = process.argv
if (!tzPath || !worldPath) {
  console.error('Usage: node scripts/build-map-data.mjs <timezones.geojson> <countries.geojson>')
  process.exit(1)
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = resolve(ROOT, 'src/data')
mkdirSync(OUT_DIR, { recursive: true })

const MAP_W = 1200
const TOP_LAT = 84
const BOTTOM_LAT = -58
const MAP_H = ((TOP_LAT - BOTTOM_LAT) / 360) * MAP_W

const project = ([lon, lat]) => {
  const x = ((lon + 180) / 360) * MAP_W
  const y = ((TOP_LAT - lat) / 360) * MAP_W
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
}

const ringArea = (ring) => {
  let sum = 0
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[i + 1]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum / 2)
}

const ringBounds = (ring) => {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of ring) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return { minX, minY, maxX, maxY }
}

const isAntarcticRing = (ring) => {
  const b = ringBounds(ring)
  return b.maxY < BOTTOM_LAT + 1.5 || b.minY < -60
}

const ringToPath = (ring) => {
  let d = ''
  for (let i = 0; i < ring.length; i += 1) {
    const [x, y] = project(ring[i])
    d += `${i === 0 ? 'M' : 'L'}${x} ${y}`
  }
  return `${d}Z`
}

const zoneNames = {
  'Africa/Abidjan': 'Greenwich Mean Time',
  'Africa/Cairo': 'Eastern European Time',
  'Africa/Johannesburg': 'South Africa Time',
  'Africa/Lagos': 'West Africa Time',
  'America/Adak': 'Hawaii–Aleutian Time · Adak',
  'America/Anchorage': 'Alaska Time',
  'America/Caracas': 'Venezuela Time',
  'America/Chicago': 'Central Time',
  'America/Denver': 'Mountain Time',
  'America/Halifax': 'Atlantic Time',
  'America/Havana': 'Cuba Time',
  'America/Lima': 'Peru Time',
  'America/Los_Angeles': 'Pacific Time',
  'America/Mexico_City': 'Central Time · Mexico',
  'America/Miquelon': 'St. Pierre & Miquelon',
  'America/New_York': 'Eastern Time',
  'America/Noronha': 'Fernando de Noronha',
  'America/Nuuk': 'Greenland Time',
  'America/Phoenix': 'Arizona Time',
  'America/Santiago': 'Chile Time',
  'America/Sao_Paulo': 'Brasília Time',
  'America/St_Johns': 'Newfoundland Time',
  'Antarctica/Troll': 'Troll Station',
  'Asia/Beirut': 'Eastern European Time · Beirut',
  'Asia/Dhaka': 'Bangladesh Time',
  'Asia/Dubai': 'Gulf Time',
  'Asia/Gaza': 'Palestine Time',
  'Asia/Jakarta': 'Western Indonesia Time',
  'Asia/Jerusalem': 'Israel Time',
  'Asia/Kabul': 'Afghanistan Time',
  'Asia/Karachi': 'Pakistan Time',
  'Asia/Kathmandu': 'Nepal Time',
  'Asia/Kolkata': 'India Time',
  'Asia/Manila': 'Philippine Time',
  'Asia/Sakhalin': 'Sakhalin Time',
  'Asia/Tehran': 'Iran Time',
  'Asia/Tokyo': 'Japan Time',
  'Asia/Yangon': 'Myanmar Time',
  'Atlantic/Azores': 'Azores Time',
  'Atlantic/Cape_Verde': 'Cape Verde Time',
  'Australia/Adelaide': 'Australian Central Time',
  'Australia/Brisbane': 'Australian Eastern Time · QLD',
  'Australia/Darwin': 'Australian Central Time · NT',
  'Australia/Eucla': 'Eucla Time',
  'Australia/Lord_Howe': 'Lord Howe Time',
  'Australia/Sydney': 'Australian Eastern Time',
  'Europe/Athens': 'Eastern European Time',
  'Europe/London': 'UK & Ireland Time',
  'Europe/Moscow': 'Moscow Time',
  'Europe/Paris': 'Central European Time',
  'Pacific/Auckland': 'New Zealand Time',
  'Pacific/Chatham': 'Chatham Time',
  'Pacific/Easter': 'Easter Island Time',
  'Pacific/Fiji': 'Fiji Time',
  'Pacific/Gambier': 'Gambier Time',
  'Pacific/Honolulu': 'Hawaii Time',
  'Pacific/Kiritimati': 'Line Islands Time',
  'Pacific/Marquesas': 'Marquesas Time',
  'Pacific/Norfolk': 'Norfolk Island Time',
  'Pacific/Pago_Pago': 'Samoa Time',
  'Pacific/Pitcairn': 'Pitcairn Time',
  'Pacific/Tongatapu': 'Tonga Time',
}

const tzGeo = JSON.parse(readFileSync(tzPath, 'utf8'))
const zones = []

for (const feature of tzGeo.features) {
  const id = feature.properties.tzid
  const polygons =
    feature.geometry.type === 'MultiPolygon'
      ? feature.geometry.coordinates
      : [feature.geometry.coordinates]

  const parts = []
  let area = 0
  for (const polygon of polygons) {
    const outer = polygon[0]
    if (isAntarcticRing(outer)) continue
    const outerBounds = ringBounds(outer)
    if (outerBounds.maxX - outerBounds.minX > 180) continue
    const outerArea = ringArea(outer)
    if (outerArea < 0.0004) continue
    area += outerArea
    for (const ring of polygon) {
      if (ring.length < 4) continue
      if (ringBounds(ring).maxX - ringBounds(ring).minX > 180) continue
      parts.push(ringToPath(ring))
    }
  }

  if (!parts.length) continue
  zones.push({
    id,
    name: zoneNames[id] ?? id.split('/').at(-1).replaceAll('_', ' '),
    path: parts.join(''),
    area: Math.round(area * 100) / 100,
  })
}

zones.sort((a, b) => b.area - a.area)

const world = JSON.parse(readFileSync(worldPath, 'utf8'))
const borderParts = []
const landParts = []

for (const feature of world.features) {
  if (!feature.geometry) continue
  const polygons =
    feature.geometry.type === 'MultiPolygon'
      ? feature.geometry.coordinates
      : [feature.geometry.coordinates]

  for (const polygon of polygons) {
    const outer = polygon[0]
    if (isAntarcticRing(outer)) continue
    const b = ringBounds(outer)
    if (b.maxX - b.minX > 180) continue
    landParts.push(ringToPath(outer))
    for (const ring of polygon) {
      if (ring.length < 4) continue
      if (ringBounds(ring).maxX - ringBounds(ring).minX > 180) continue
      borderParts.push(ringToPath(ring))
    }
  }
}

const mapData = {
  viewBox: `0 0 ${MAP_W} ${MAP_H.toFixed(2)}`,
  width: MAP_W,
  height: Math.round(MAP_H * 100) / 100,
  landPath: landParts.join(''),
  borderPath: borderParts.join(''),
  zones,
}

writeFileSync(resolve(OUT_DIR, 'map.json'), JSON.stringify(mapData))

const kb = (n) => `${(n / 1024).toFixed(1)} KB`
console.log(`Wrote ${zones.length} timezone regions`)
console.log(`  zones:  ${kb(JSON.stringify(zones).length)}`)
console.log(`  land:   ${kb(mapData.landPath.length)}`)
console.log(`  border: ${kb(mapData.borderPath.length)}`)
console.log(`  total:  ${kb(JSON.stringify(mapData).length)} -> src/data/map.json`)
