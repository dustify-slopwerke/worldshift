import { useRef, useState } from 'react'
import { MAP } from '../lib/map'
import { formatDuration, formatMinutes, type UserWindow, type ZoneSchedule } from '../lib/time'
import { scoreBand, scoreColor } from '../lib/color'

const TOP_LAT = 84
const MAP_WIDTH = MAP.width

const project = (lon: number, lat: number) => [
  ((lon + 180) / 360) * MAP_WIDTH,
  ((TOP_LAT - lat) / 360) * MAP_WIDTH,
]

const CITY_LABELS = [
  {
    name: 'LOS ANGELES',
    lon: -118.244,
    lat: 34.052,
    dx: -8,
    dy: 3,
    anchor: 'end',
  },
  { name: 'NEW YORK', lon: -74.006, lat: 40.713, dx: 8, dy: 3, anchor: 'start' },
  { name: 'SÃO PAULO', lon: -46.633, lat: -23.551, dx: 8, dy: 3, anchor: 'start' },
  { name: 'LONDON', lon: -0.128, lat: 51.507, dx: -8, dy: 3, anchor: 'end' },
  { name: 'MOSCOW', lon: 37.617, lat: 55.756, dx: 8, dy: 3, anchor: 'start' },
  { name: 'DUBAI', lon: 55.271, lat: 25.205, dx: 8, dy: 3, anchor: 'start' },
  { name: 'SINGAPORE', lon: 103.82, lat: 1.352, dx: 8, dy: 3, anchor: 'start' },
  { name: 'TOKYO', lon: 139.692, lat: 35.69, dx: 8, dy: 3, anchor: 'start' },
  { name: 'SYDNEY', lon: 151.209, lat: -33.869, dx: 8, dy: 3, anchor: 'start' },
] as const

const GRATICULE_LONGITUDES = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150]
const GRATICULE_LATITUDES = [60, 30, 0, -30]

type HoverState = {
  id: string
  x: number
  y: number
}

type Props = {
  schedules: Record<string, ZoneSchedule>
  window: UserWindow
  showTextures: boolean
}

export function WorldMap({ schedules, window, showTextures }: Props) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<HoverState | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const activeSchedule = hover ? schedules[hover.id] : null
  const activeGeometry = hover
    ? MAP.zones.find((zone) => zone.id === hover.id)
    : undefined
  const selectedSchedule = selectedId ? schedules[selectedId] : undefined
  const selectedGeometry = selectedId
    ? MAP.zones.find((zone) => zone.id === selectedId)
    : undefined

  const placeTooltip = (clientX: number, clientY: number, id: string) => {
    const frame = frameRef.current
    if (!frame) return
    const rect = frame.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    const tooltipWidth = Math.min(300, rect.width - 24)
    const tooltipHeight = 250
    const left = Math.max(
      12,
      Math.min(x + 18, rect.width - tooltipWidth - 12),
    )
    const top = Math.max(
      12,
      Math.min(y - 42, rect.height - tooltipHeight - 12),
    )
    setHover({ id, x: left, y: top })
  }

  const tooltipStyle = activeSchedule
    ? { left: hover!.x, top: hover!.y }
    : undefined
  const activeColor = activeSchedule ? scoreColor(activeSchedule.score) : undefined
  const selectedColor = selectedSchedule
    ? scoreColor(selectedSchedule.score)
    : undefined

  return (
    <div className="map-block">
    <div className="map-frame" ref={frameRef}>
      <div className="map-glow" aria-hidden="true" />
      <svg
        className="world-map"
        viewBox={MAP.viewBox}
        role="img"
        aria-labelledby="world-map-title world-map-desc"
        onPointerLeave={() => setHover(null)}
      >
        <title id="world-map-title">World map colored by timezone overlap</title>
        <desc id="world-map-desc">
          Each land region is colored from red to green by how much of its typical
          gaming evening overlaps your awake window. A complete table of timezone
          values follows below the map.
        </desc>
        <defs>
          <pattern
            id="texture-low"
            width="7"
            height="7"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(135)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="7"
              stroke="rgba(245, 251, 246, 0.44)"
              strokeWidth="1.1"
            />
          </pattern>
          <pattern
            id="texture-mid"
            width="11"
            height="11"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="11"
              stroke="rgba(6, 13, 16, 0.34)"
              strokeWidth="1.4"
            />
          </pattern>
          <radialGradient id="land-shade" cx="48%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#152129" />
            <stop offset="100%" stopColor="#0d151a" />
          </radialGradient>
        </defs>

        <g className="graticule" aria-hidden="true">
          {GRATICULE_LONGITUDES.map((lon) => {
            const [x] = project(lon, 0)
            return <line key={`lon-${lon}`} x1={x} y1="0" x2={x} y2={MAP.height} />
          })}
          {GRATICULE_LATITUDES.map((lat) => {
            const [, y] = project(0, lat)
            return (
              <line
                key={`lat-${lat}`}
                x1="0"
                y1={y}
                x2={MAP.width}
                y2={y}
                className={lat === 0 ? 'equator' : undefined}
              />
            )
          })}
        </g>

        <path className="land-base" d={MAP.landPath} fill="url(#land-shade)" />

        <g className="timezone-layer">
          {MAP.zones.map((zone) => {
            const schedule = schedules[zone.id]
            if (!schedule) return null
            const color = scoreColor(schedule.score)
            const band = scoreBand(schedule.score)
            const active =
              hover?.id === zone.id || selectedId === zone.id
            return (
              <g key={zone.id}>
                <path
                  d={zone.path}
                  fill={color}
                  fillRule="evenodd"
                  className={`zone-shape${active ? ' is-active' : ''}`}
                  data-zone-id={zone.id}
                  vectorEffect="non-scaling-stroke"
                  onPointerEnter={(event) => {
                    placeTooltip(event.clientX, event.clientY, zone.id)
                    if (event.pointerType === 'touch') {
                      setSelectedId(zone.id)
                    }
                  }}
                  onPointerMove={(event) =>
                    placeTooltip(event.clientX, event.clientY, zone.id)
                  }
                  onClick={(event) => {
                    placeTooltip(event.clientX, event.clientY, zone.id)
                    setSelectedId(zone.id)
                  }}
                />
                {showTextures && band !== 'prime' && (
                  <path
                    d={zone.path}
                    fillRule="evenodd"
                    fill={`url(#texture-${band === 'quiet' || band === 'partial' ? 'low' : 'mid'})`}
                    className="texture-layer"
                    pointerEvents="none"
                  />
                )}
              </g>
            )
          })}
        </g>

        <path
          className="country-borders"
          d={MAP.borderPath}
          vectorEffect="non-scaling-stroke"
        />

        <g className="city-labels" aria-hidden="true">
          {CITY_LABELS.map((city) => {
            const [x, y] = project(city.lon, city.lat)
            return (
              <g key={city.name} transform={`translate(${x} ${y})`}>
                <circle className="city-dot" r="1.8" />
                <text
                  x={city.dx}
                  y={city.dy}
                  textAnchor={city.anchor}
                  className="city-label"
                >
                  {city.name}
                </text>
              </g>
            )
          })}
        </g>
      </svg>

      <div className="map-hud map-hud--left" aria-hidden="true">
        <span className="map-hud-label">YOUR WINDOW</span>
        <span className="map-hud-value">
          {formatMinutes(window.awakeStart)}
          <span className="map-hud-arrow">→</span>
          {formatMinutes(window.awakeEnd)}
        </span>
        <span className="map-hud-meta">
          {window.crossesMidnight ? 'NEXT DAY' : 'SAME DAY'} ·{' '}
          {formatDuration(window.duration)}
        </span>
      </div>

      <div className="map-hud map-hud--right" aria-hidden="true">
        <span className="hover-hint">
          <span className="hover-hint-dot" />
          <span className="hint-desktop">HOVER A REGION</span>
          <span className="hint-mobile">TAP A REGION</span>
        </span>
      </div>

      {activeSchedule && activeGeometry && (
        <div
          className="zone-tooltip"
          style={tooltipStyle}
          aria-hidden="true"
        >
          <span
            className="zone-tooltip-accent"
            style={{ background: activeColor }}
          />
          <div className="zone-tooltip-head">
            <div>
              <p className="zone-tooltip-name">{activeGeometry.name}</p>
              <p className="zone-tooltip-id">{activeGeometry.id}</p>
            </div>
            <span className="zone-tooltip-offset">
              {activeSchedule.offsetLabel}
            </span>
          </div>

          <div className="zone-tooltip-hero">
            <span
              className="zone-tooltip-time"
              style={{ color: activeColor }}
            >
              {activeSchedule.localAtStart}
            </span>
            <span className="zone-tooltip-caption">
              their local time when you log on
            </span>
          </div>

          <div className="zone-tooltip-grid">
            <div>
              <span>Shared</span>
              <strong>{formatDuration(activeSchedule.overlapMinutes)}</strong>
            </div>
            <div>
              <span>Their prime</span>
              <strong>{activeSchedule.gamingWindowLabel}</strong>
            </div>
            <div>
              <span>Local now</span>
              <strong>
                {activeSchedule.localNow}
                {activeSchedule.primeNow && (
                  <i className="prime-flag">prime</i>
                )}
              </strong>
            </div>
          </div>

          <div className="zone-tooltip-meter">
            <span
              style={{
                width: `${activeSchedule.score * 100}%`,
                background: activeColor,
              }}
            />
          </div>
          <p className="zone-tooltip-foot">
            {activeSchedule.score === 0
              ? 'No overlap with their typical gaming window.'
              : `${Math.round(activeSchedule.score * 100)}% of their gaming window falls inside yours.`}
          </p>
        </div>
      )}
    </div>

    {selectedSchedule && selectedGeometry && (
      <section
        className="mobile-zone-detail"
        aria-label="Selected timezone details"
        aria-live="polite"
      >
        <div className="mobile-zone-head">
          <div className="mobile-zone-title">
            <span
              className="hub-dot"
              style={{ background: selectedColor }}
              aria-hidden="true"
            />
            <div>
              <p className="mobile-zone-name">{selectedGeometry.name}</p>
              <p className="mobile-zone-id">
                {selectedGeometry.id} · {selectedSchedule.offsetLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="mobile-zone-close"
            onClick={() => setSelectedId(null)}
            aria-label="Close timezone details"
          >
            ×
          </button>
        </div>
        <div className="mobile-zone-grid">
          <div>
            <span>When you log on</span>
            <strong>{selectedSchedule.localAtStart}</strong>
          </div>
          <div>
            <span>Shared</span>
            <strong>{formatDuration(selectedSchedule.overlapMinutes)}</strong>
          </div>
          <div>
            <span>Their prime</span>
            <strong>{selectedSchedule.gamingWindowLabel}</strong>
          </div>
        </div>
        <div className="mobile-zone-meter">
          <span
            style={{
              width: `${selectedSchedule.score * 100}%`,
              background: selectedColor,
            }}
          />
        </div>
        <p className="mobile-zone-foot">
          Local now {selectedSchedule.localNow}
          {selectedSchedule.primeNow ? ' · in prime time' : ''} ·{' '}
          {Math.round(selectedSchedule.score * 100)}% of their gaming window
          overlaps yours
        </p>
      </section>
    )}
    </div>
  )
}
