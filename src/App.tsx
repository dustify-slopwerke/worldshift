import { useEffect, useMemo, useState } from 'react'
import { MAP } from './lib/map'
import {
  buildSchedules,
  durationMinutes,
  formatDuration,
  formatOffset,
  formatTimeInZone,
  type ScheduleSettings,
  type ZoneSchedule,
} from './lib/time'
import { SCORE_GRADIENT, scoreColor } from './lib/color'
import { WorldMap } from './components/WorldMap'
import { TimeField } from './components/TimeField'

const STORAGE_KEY = 'worldshift.schedule.v1'

const COMMON_TIME_ZONES = [
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Athens',
  'Europe/Moscow',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Etc/UTC',
]

const AWAKE_PRESETS = [
  { label: 'Night shift', start: '19:00', end: '10:00' },
  { label: 'Evening', start: '18:00', end: '01:00' },
  { label: 'Late', start: '22:00', end: '06:00' },
  { label: 'Weekend', start: '10:00', end: '02:00' },
]

const HUBS = [
  {
    id: 'Europe/London',
    region: 'UK & Ireland',
    city: 'London',
  },
  {
    id: 'Europe/Paris',
    region: 'Central Europe',
    city: 'Berlin · Paris · Rome',
  },
  {
    id: 'Europe/Athens',
    region: 'Eastern Europe',
    city: 'Athens · Helsinki',
  },
  {
    id: 'America/New_York',
    region: 'US East',
    city: 'New York · Toronto',
  },
  {
    id: 'America/Chicago',
    region: 'US Central',
    city: 'Chicago · Dallas',
  },
  {
    id: 'America/Denver',
    region: 'US Mountain',
    city: 'Denver · Salt Lake City',
  },
  {
    id: 'America/Los_Angeles',
    region: 'US West',
    city: 'Los Angeles · Seattle',
  },
  {
    id: 'America/Sao_Paulo',
    region: 'Brazil',
    city: 'São Paulo · Rio',
  },
  {
    id: 'Asia/Dubai',
    region: 'Gulf',
    city: 'Dubai · Abu Dhabi',
  },
  {
    id: 'Asia/Kolkata',
    region: 'South Asia',
    city: 'Mumbai · Delhi',
  },
  {
    id: 'Asia/Manila',
    region: 'Southeast Asia',
    city: 'Manila · Singapore',
  },
  {
    id: 'Asia/Tokyo',
    region: 'Japan & Korea',
    city: 'Tokyo · Seoul',
  },
  {
    id: 'Australia/Sydney',
    region: 'Australia East',
    city: 'Sydney · Melbourne',
  },
  {
    id: 'Pacific/Auckland',
    region: 'New Zealand',
    city: 'Auckland · Wellington',
  },
] as const

function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Etc/UTC'
  } catch {
    return 'Etc/UTC'
  }
}

function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone }).format(new Date())
    return true
  } catch {
    return false
  }
}

const detectedTimeZone = detectTimeZone()

const DEFAULT_SETTINGS: ScheduleSettings = {
  awakeStart: '19:00',
  awakeEnd: '10:00',
  gamingStart: '18:00',
  gamingEnd: '01:00',
  timeZone: detectedTimeZone,
}

function loadSettings(): ScheduleSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_SETTINGS
    const parsed = JSON.parse(raw) as Partial<ScheduleSettings>
    return {
      awakeStart:
        typeof parsed.awakeStart === 'string'
          ? parsed.awakeStart
          : DEFAULT_SETTINGS.awakeStart,
      awakeEnd:
        typeof parsed.awakeEnd === 'string'
          ? parsed.awakeEnd
          : DEFAULT_SETTINGS.awakeEnd,
      gamingStart:
        typeof parsed.gamingStart === 'string'
          ? parsed.gamingStart
          : DEFAULT_SETTINGS.gamingStart,
      gamingEnd:
        typeof parsed.gamingEnd === 'string'
          ? parsed.gamingEnd
          : DEFAULT_SETTINGS.gamingEnd,
      timeZone:
        typeof parsed.timeZone === 'string' &&
        isValidTimeZone(parsed.timeZone)
          ? parsed.timeZone
          : DEFAULT_SETTINGS.timeZone,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

function supportedTimeZones(): string[] {
  const intl = Intl as typeof Intl & {
    supportedValuesOf?: (key: string) => string[]
  }
  let values: string[] = []
  try {
    values = intl.supportedValuesOf?.('timeZone') ?? []
  } catch {
    values = []
  }
  const all = new Set<string>([
    detectedTimeZone,
    ...COMMON_TIME_ZONES,
    ...values,
  ])
  all.delete('UTC')
  all.add('Etc/UTC')
  return [...all].sort((a, b) => a.localeCompare(b))
}

function timeZoneGroups(timeZones: string[]) {
  const groups = new Map<string, string[]>()
  for (const zone of timeZones) {
    const group = zone.split('/')[0] || 'Other'
    const list = groups.get(group) ?? []
    list.push(zone)
    groups.set(group, list)
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))
}

const ALL_TIME_ZONES = supportedTimeZones()
const TIME_ZONE_GROUPS = timeZoneGroups(ALL_TIME_ZONES)
const ZONE_IDS = MAP.zones.map((zone) => zone.id)

function App() {
  const now = useNow()
  const [settings, setSettings] = useState<ScheduleSettings>(loadSettings)
  const [showTextures, setShowTextures] = useState(false)
  const [showAllZones, setShowAllZones] = useState(false)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Private browsing or storage disabled: state still works for this session.
    }
  }, [settings])

  useEffect(() => {
    const queries = [
      window.matchMedia('(forced-colors: active)'),
      window.matchMedia('(prefers-contrast: more)'),
    ]
    const applyAssistiveTexture = () => {
      if (queries.some((query) => query.matches)) setShowTextures(true)
    }
    applyAssistiveTexture()
    for (const query of queries) query.addEventListener('change', applyAssistiveTexture)
    return () => {
      for (const query of queries) query.removeEventListener('change', applyAssistiveTexture)
    }
  }, [])

  const { window: userWindow, zones } = useMemo(
    () => buildSchedules(ZONE_IDS, settings, now),
    [settings, now],
  )

  const schedulesById = useMemo(() => {
    const map: Record<string, ZoneSchedule> = {}
    for (const zone of zones) map[zone.id] = zone
    return map
  }, [zones])

  const geometryById = useMemo(() => {
    const map = new Map(MAP.zones.map((zone) => [zone.id, zone]))
    return map
  }, [])

  const rankedZones = useMemo(
    () =>
      zones
        .map((schedule) => ({
          schedule,
          geometry: geometryById.get(schedule.id),
        }))
        .filter(
          (
            row,
          ): row is {
            schedule: ZoneSchedule
            geometry: NonNullable<ReturnType<typeof geometryById.get>>
          } => Boolean(row.geometry),
        )
        .sort(
          (a, b) =>
            b.schedule.score - a.schedule.score ||
            b.schedule.overlapMinutes - a.schedule.overlapMinutes ||
            a.geometry.name.localeCompare(b.geometry.name),
        ),
    [zones, geometryById],
  )

  const topHubs = useMemo(
    () =>
      HUBS.map((hub) => ({
        ...hub,
        schedule: schedulesById[hub.id],
      }))
        .filter((hub) => Boolean(hub.schedule))
        .sort(
          (a, b) =>
            b.schedule.score - a.schedule.score ||
            b.schedule.overlapMinutes - a.schedule.overlapMinutes,
        )
        .slice(0, 6),
    [schedulesById],
  )

  const strongCount = zones.filter((zone) => zone.score >= 0.85).length
  const partialCount = zones.filter(
    (zone) => zone.score > 0.02 && zone.score < 0.85,
  ).length
  const quietCount = zones.filter((zone) => zone.score <= 0.02).length
  const gamingDuration = durationMinutes(
    settings.gamingStart,
    settings.gamingEnd,
  )
  const localClock = formatTimeInZone(now, settings.timeZone)
  const utcClock = formatTimeInZone(now, 'Etc/UTC')
  const selectedOffset = formatOffset(now, settings.timeZone)
  const exactAwakePreset = AWAKE_PRESETS.find(
    (preset) =>
      preset.start === settings.awakeStart && preset.end === settings.awakeEnd,
  )

  const update = (patch: Partial<ScheduleSettings>) =>
    setSettings((current) => ({ ...current, ...patch }))

  const reset = () => setSettings(DEFAULT_SETTINGS)

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg
            className="brand-mark"
            viewBox="0 0 34 34"
            aria-hidden="true"
          >
            <circle
              cx="17"
              cy="17"
              r="14.2"
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.22"
            />
            <path
              d="M17 2.8a14.2 14.2 0 0 1 14.2 14.2"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M17 17V8.7M17 17l6.4 3.7"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <circle cx="17" cy="17" r="1.7" fill="var(--accent)" />
          </svg>
          <div className="brand-copy">
            <span className="brand-name">worldshift</span>
            <span className="brand-sub">Play across timezones</span>
          </div>
        </div>

        <div className="header-readouts">
          <span className="live-pill">
            <i />
            Today
          </span>
          <div className="clock-block">
            <span className="clock-label">Your time</span>
            <strong className="clock-value">{localClock}</strong>
            <span className="clock-zone">
              {settings.timeZone.replaceAll('_', ' ')}
            </span>
          </div>
          <div className="clock-rule" aria-hidden="true" />
          <div className="clock-block clock-block--utc">
            <span className="clock-label">UTC</span>
            <strong className="clock-value">{utcClock}</strong>
            <span className="clock-zone">Universal</span>
          </div>
        </div>
      </header>

      <main className="main">
        <aside className="controls" aria-label="Your schedule">
          <div className="control-section control-section--awake">
          <div className="panel-head">
            <div>
              <p className="kicker">
                <span className="kicker-index">01</span>
                Your wake window
              </p>
              <h2>When are you online?</h2>
            </div>
            <button className="reset-button" type="button" onClick={reset}>
              Reset
            </button>
          </div>

          <div className="time-range">
            <TimeField
              value={settings.awakeStart}
              onChange={(value) => update({ awakeStart: value })}
              label="From"
              ariaLabel="Awake window start, 24-hour time"
            />
            <span className="range-arrow" aria-hidden="true">
              →
            </span>
            <TimeField
              value={settings.awakeEnd}
              onChange={(value) => update({ awakeEnd: value })}
              label="Until"
              ariaLabel="Awake window end, 24-hour time"
            />
          </div>

          <div className="range-summary">
            <span className="range-summary-main">
              {formatDuration(userWindow.duration)} awake
            </span>
            <span className="range-summary-dot" />
            <span>
              {userWindow.crossesMidnight ? 'crosses midnight' : 'same day'}
            </span>
          </div>

          <div className="preset-row" aria-label="Window presets">
            {AWAKE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                className={`preset-chip${
                  exactAwakePreset?.label === preset.label ? ' is-active' : ''
                }`}
                onClick={() =>
                  update({
                    awakeStart: preset.start,
                    awakeEnd: preset.end,
                  })
                }
                aria-pressed={exactAwakePreset?.label === preset.label}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <label className="timezone-field">
            <span className="field-label">Your timezone</span>
            <span className="select-shell">
              <select
                value={settings.timeZone}
                onChange={(event) => update({ timeZone: event.target.value })}
              >
                {TIME_ZONE_GROUPS.map(([group, entries]) => (
                  <optgroup key={group} label={group}>
                    {entries.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {!ALL_TIME_ZONES.includes(settings.timeZone) && (
                  <option value={settings.timeZone}>
                    {settings.timeZone.replaceAll('_', ' ')}
                  </option>
                )}
              </select>
              <svg viewBox="0 0 12 8" aria-hidden="true">
                <path d="M1 1.5 6 6.5l5-5" />
              </svg>
            </span>
          </label>

          <p className="timezone-note">
            <span>{selectedOffset}</span>
            <span aria-hidden="true">·</span>
            <span>
              {userWindow.dateLabel} · offsets are DST-aware
            </span>
          </p>
          </div>

          <div className="panel-rule" />

          <div className="control-section control-section--gaming">
          <div className="panel-head panel-head--compact">
            <div>
              <p className="kicker">
                <span className="kicker-index">02</span>
                Their prime time
              </p>
              <h2>When do they play?</h2>
            </div>
            <span className="window-length">{formatDuration(gamingDuration)}</span>
          </div>

          <p className="field-help">
            The typical evening window in every other timezone. We compare it to
            yours.
          </p>

          <div className="time-range time-range--compact">
            <TimeField
              value={settings.gamingStart}
              onChange={(value) => update({ gamingStart: value })}
              label="From"
              ariaLabel="Their gaming window start, 24-hour time"
              compact
            />
            <span className="range-arrow" aria-hidden="true">
              →
            </span>
            <TimeField
              value={settings.gamingEnd}
              onChange={(value) => update({ gamingEnd: value })}
              label="Until"
              ariaLabel="Their gaming window end, 24-hour time"
              compact
            />
          </div>

          <div className="method-note">
            <span className="method-icon" aria-hidden="true">
              <svg viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="7.2" />
                <path d="M10 6.1v4.2l2.6 1.6" />
              </svg>
            </span>
            <p>
              <strong>How to read it.</strong> Green means their whole gaming
              evening sits inside your awake window. Red means you barely
              overlap.
            </p>
          </div>
          </div>
        </aside>

        <section className="stage" aria-labelledby="stage-title">
          <div className="stage-head">
            <div className="stage-title-wrap">
              <p className="kicker kicker--stage">
                <span className="kicker-index">{userWindow.dateLabel}</span>
                Availability map
              </p>
              <h1 id="stage-title">Who&apos;s awake when you are?</h1>
              <p className="stage-sub">
                {zones.length} timezone regions
                <span className="sub-dot" />
                <strong>{strongCount}</strong> strong
                <span className="sub-dot" />
                <strong>{partialCount}</strong> partial
                <span className="sub-dot" />
                <strong>{quietCount}</strong> low
              </p>
            </div>

            <div className="legend" aria-label="Color scale for shared gaming time">
              <div className="legend-head">
                <span className="legend-title">Shared prime time</span>
                <button
                  type="button"
                  className={`texture-toggle${showTextures ? ' is-active' : ''}`}
                  onClick={() => setShowTextures((current) => !current)}
                  aria-pressed={showTextures}
                  title="Add texture to make the value scale easier to read with colour vision differences"
                  aria-label="Toggle texture overlay for colour vision accessibility"
                >
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M2 11 11 2M5 14 14 5M2 5l3-3M11 14l3-3" />
                  </svg>
                  Texture
                </button>
              </div>
              <div
                className="legend-ramp"
                style={{ background: SCORE_GRADIENT }}
              />
              <div className="legend-ticks">
                <span>No overlap</span>
                <span>{formatDuration(gamingDuration)} shared</span>
              </div>
            </div>
          </div>

          <WorldMap
            schedules={schedulesById}
            window={userWindow}
            showTextures={showTextures}
          />

          <section className="matches" aria-labelledby="matches-title">
            <div className="matches-head">
              <div>
                <p className="kicker kicker--small">Top matches</p>
                <h2 id="matches-title">Best places to find players</h2>
              </div>
              <p className="matches-note">Ranked by shared hours</p>
            </div>

            <div className="matches-grid">
              {topHubs.map((hub) => {
                const color = scoreColor(hub.schedule.score)
                return (
                  <article className="hub-card" key={hub.id}>
                    <div className="hub-top">
                      <span
                        className="hub-dot"
                        style={{ background: color }}
                        aria-hidden="true"
                      />
                      <span className="hub-region">{hub.region}</span>
                      <span className="hub-share">
                        {formatDuration(hub.schedule.overlapMinutes)}
                      </span>
                    </div>
                    <p className="hub-city">{hub.city}</p>
                    <div className="hub-meta">
                      <span>{hub.schedule.localAtStart} there</span>
                      <span>{hub.schedule.offsetLabel}</span>
                    </div>
                    <div className="hub-meter" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.max(4, hub.schedule.score * 100)}%`,
                          background: color,
                        }}
                      />
                    </div>
                  </article>
                )
              })}
            </div>
          </section>

          <section className="zone-table-section">
            <button
              type="button"
              className="table-toggle"
              onClick={() => setShowAllZones((current) => !current)}
              aria-expanded={showAllZones}
              aria-controls="zone-table"
            >
              <span>
                <span className="table-toggle-title">All timezone values</span>
                <span className="table-toggle-note">
                  Every region on the map, in text
                </span>
              </span>
              <span className="table-toggle-action">
                {showAllZones ? 'Hide' : 'Show'}
                <svg
                  viewBox="0 0 12 8"
                  aria-hidden="true"
                  className={showAllZones ? 'is-open' : undefined}
                >
                  <path d="M1 1.5 6 6.5l5-5" />
                </svg>
              </span>
            </button>

            {showAllZones && (
              <div className="table-scroll" id="zone-table">
                <table className="zone-table">
                  <caption className="sr-only">
                    Timezone overlap values for your wake window and the typical
                    gaming window
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Timezone</th>
                      <th scope="col">Local now</th>
                      <th scope="col">When you log on</th>
                      <th scope="col">Shared</th>
                      <th scope="col">Fit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankedZones.map(({ schedule, geometry }) => (
                      <tr key={schedule.id}>
                        <th scope="row">
                          <span className="zone-cell">
                            <span
                              className="hub-dot"
                              style={{ background: scoreColor(schedule.score) }}
                              aria-hidden="true"
                            />
                            <span>
                              <span className="zone-name">{geometry.name}</span>
                              <span className="zone-id">{geometry.id}</span>
                            </span>
                          </span>
                        </th>
                        <td>
                          {schedule.localNow}
                          {schedule.primeNow && (
                            <span className="table-prime">prime</span>
                          )}
                        </td>
                        <td>{schedule.localAtStart}</td>
                        <td>{formatDuration(schedule.overlapMinutes)}</td>
                        <td>
                          <span className="fit-cell">
                            <span className="fit-value">
                              {Math.round(schedule.score * 100)}%
                            </span>
                            <span className="fit-bar" aria-hidden="true">
                              <span
                                style={{
                                  width: `${Math.max(2, schedule.score * 100)}%`,
                                  background: scoreColor(schedule.score),
                                }}
                              />
                            </span>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <footer className="stage-footer">
            <p>
              Times calculated for {userWindow.dateLabel}. Each region uses its
              own current UTC offset.
            </p>
            <p>
              Boundaries ©{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                OpenStreetMap contributors
              </a>{' '}
              · ODbL
            </p>
          </footer>
        </section>
      </main>
    </div>
  )
}

export default App
