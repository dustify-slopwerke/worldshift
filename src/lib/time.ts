export type TimeParts = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

export type ScheduleSettings = {
  awakeStart: string
  awakeEnd: string
  gamingStart: string
  gamingEnd: string
  timeZone: string
}

export type ZoneSchedule = {
  id: string
  score: number
  overlapMinutes: number
  gamingMinutes: number
  localAtStart: string
  localNow: string
  offsetLabel: string
  primeNow: boolean
  gamingWindowLabel: string
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()
const timeCache = new Map<string, Intl.DateTimeFormat>()
const dateCache = new Map<string, Intl.DateTimeFormat>()

function zonedFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
    formatterCache.set(timeZone, formatter)
  }
  return formatter
}

export function parseTime(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

export function formatMinutes(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440
  const hours = Math.floor(normalized / 60)
  const minutes = normalized % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function durationMinutes(start: string, end: string): number {
  const startMinutes = parseTime(start)
  const endMinutes = parseTime(end)
  if (startMinutes === null || endMinutes === null) return 0
  const span = endMinutes - startMinutes
  if (span === 0) return 1440
  return span > 0 ? span : span + 1440
}

export function formatDuration(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes))
  const hours = Math.floor(rounded / 60)
  const mins = rounded % 60
  if (hours === 0) return `${mins}m`
  if (mins === 0) return `${hours}h`
  return `${hours}h ${mins}m`
}


export function getZonedParts(date: Date, timeZone: string): TimeParts {
  const parts = zonedFormatter(timeZone).formatToParts(date)
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0)
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    hour: value('hour'),
    minute: value('minute'),
    second: value('second'),
  }
}

export function getOffsetMinutes(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone)
  const rounded = new Date(Math.floor(date.getTime() / 1000) * 1000)
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  )
  return Math.round((asUtc - rounded.getTime()) / 60000)
}

export function formatOffset(date: Date, timeZone: string): string {
  const offset = getOffsetMinutes(date, timeZone)
  if (offset === 0) return 'UTC'
  const sign = offset > 0 ? '+' : '−'
  const absolute = Math.abs(offset)
  const hours = Math.floor(absolute / 60)
  const minutes = absolute % 60
  return `UTC${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`
}

export function formatTimeInZone(date: Date, timeZone: string): string {
  let formatter = timeCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    timeCache.set(timeZone, formatter)
  }
  return formatter.format(date)
}

export function formatDateInZone(date: Date, timeZone: string): string {
  let formatter = dateCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
    dateCache.set(timeZone, formatter)
  }
  return formatter.format(date)
}

function addDays(parts: Pick<TimeParts, 'year' | 'month' | 'day'>, days: number) {
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days))
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  }
}

/**
 * Turn a wall-clock time in a specific IANA zone into a real UTC instant.
 * The offset is sampled twice so zones that change offset on this date resolve
 * against the offset in force at the resulting instant.
 */
export function zonedDateTimeToUtc(
  parts: Pick<TimeParts, 'year' | 'month' | 'day'>,
  minutes: number,
  timeZone: string,
): Date {
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  const naive = Date.UTC(parts.year, parts.month - 1, parts.day, hour, minute)
  const firstOffset = getOffsetMinutes(new Date(naive), timeZone)
  let candidate = naive - firstOffset * 60000
  const settledOffset = getOffsetMinutes(new Date(candidate), timeZone)
  candidate = naive - settledOffset * 60000
  return new Date(candidate)
}

function localMinuteOfDay(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone)
  return parts.hour * 60 + parts.minute
}

function isInsideDailyWindow(minute: number, start: number, end: number): boolean {
  if (start === end) return true
  return start < end ? minute >= start && minute < end : minute >= start || minute < end
}

function overlapMinutes(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart)) / 60000
}

export type UserWindow = {
  start: Date
  end: Date
  duration: number
  crossesMidnight: boolean
  dateLabel: string
  anchor: Pick<TimeParts, 'year' | 'month' | 'day'>
  awakeStart: number
  awakeEnd: number
}

export function getUserWindow(settings: ScheduleSettings, now: Date): UserWindow {
  const awakeStart = parseTime(settings.awakeStart) ?? 19 * 60
  const awakeEnd = parseTime(settings.awakeEnd) ?? 10 * 60
  const anchorParts = getZonedParts(now, settings.timeZone)
  const anchor = {
    year: anchorParts.year,
    month: anchorParts.month,
    day: anchorParts.day,
  }
  const crossesMidnight = awakeEnd <= awakeStart
  const start = zonedDateTimeToUtc(anchor, awakeStart, settings.timeZone)
  const endDate = crossesMidnight ? addDays(anchor, 1) : anchor
  const end = zonedDateTimeToUtc(endDate, awakeEnd, settings.timeZone)
  return {
    start,
    end,
    duration: durationMinutes(settings.awakeStart, settings.awakeEnd),
    crossesMidnight,
    dateLabel: formatDateInZone(now, settings.timeZone),
    anchor,
    awakeStart,
    awakeEnd,
  }
}

export function getZoneSchedule(
  id: string,
  settings: ScheduleSettings,
  now: Date,
  window: UserWindow,
): ZoneSchedule {
  const gamingStart = parseTime(settings.gamingStart) ?? 18 * 60
  const gamingEnd = parseTime(settings.gamingEnd) ?? 60
  const gamingMinutes = durationMinutes(settings.gamingStart, settings.gamingEnd)
  const crossesMidnight = gamingEnd <= gamingStart
  const userStart = window.start.getTime()
  const userEnd = window.end.getTime()

  let bestOverlap = 0
  for (const dayOffset of [-1, 0, 1]) {
    const day = addDays(window.anchor, dayOffset)
    const start = zonedDateTimeToUtc(day, gamingStart, id)
    const endDay = crossesMidnight ? addDays(day, 1) : day
    const end = zonedDateTimeToUtc(endDay, gamingEnd, id)
    bestOverlap = Math.max(
      bestOverlap,
      overlapMinutes(userStart, userEnd, start.getTime(), end.getTime()),
    )
  }

  const minuteNow = localMinuteOfDay(now, id)

  return {
    id,
    score: gamingMinutes > 0 ? Math.min(1, bestOverlap / gamingMinutes) : 0,
    overlapMinutes: bestOverlap,
    gamingMinutes,
    localAtStart: formatTimeInZone(window.start, id),
    localNow: formatTimeInZone(now, id),
    offsetLabel: formatOffset(now, id),
    primeNow: isInsideDailyWindow(minuteNow, gamingStart, gamingEnd),
    gamingWindowLabel: `${formatMinutes(gamingStart)}–${formatMinutes(gamingEnd)}`,
  }
}

export function buildSchedules(
  ids: string[],
  settings: ScheduleSettings,
  now: Date,
): { window: UserWindow; zones: ZoneSchedule[] } {
  const window = getUserWindow(settings, now)
  return {
    window,
    zones: ids.map((id) => getZoneSchedule(id, settings, now, window)),
  }
}
