import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildSchedules,
  durationMinutes,
  formatDuration,
  formatMinutes,
  formatOffset,
  getUserWindow,
  parseTime,
  zonedDateTimeToUtc,
  type ScheduleSettings,
} from './time.ts'

const schedule: ScheduleSettings = {
  awakeStart: '19:00',
  awakeEnd: '10:00',
  gamingStart: '18:00',
  gamingEnd: '01:00',
  timeZone: 'Europe/London',
}

const winterNoon = new Date('2026-12-11T12:00:00.000Z')
const summerNoon = new Date('2026-07-01T12:00:00.000Z')

describe('time parsing', () => {
  it('parses valid 24-hour values and rejects impossible ones', () => {
    assert.equal(parseTime('00:00'), 0)
    assert.equal(parseTime('19:30'), 1170)
    assert.equal(parseTime('23:59'), 1439)
    assert.equal(parseTime('24:00'), null)
    assert.equal(parseTime('9:00'), null)
    assert.equal(parseTime(''), null)
  })

  it('formats minutes across midnight', () => {
    assert.equal(formatMinutes(0), '00:00')
    assert.equal(formatMinutes(1170), '19:30')
    assert.equal(formatMinutes(1500), '01:00')
    assert.equal(formatMinutes(-60), '23:00')
  })
})

describe('durations', () => {
  it('handles daytime, overnight and all-day windows', () => {
    assert.equal(durationMinutes('09:00', '17:30'), 510)
    assert.equal(durationMinutes('19:00', '10:00'), 900)
    assert.equal(durationMinutes('22:00', '22:00'), 1440)
  })

  it('formats shared durations', () => {
    assert.equal(formatDuration(0), '0m')
    assert.equal(formatDuration(300), '5h')
    assert.equal(formatDuration(330), '5h 30m')
    assert.equal(formatDuration(420), '7h')
  })
})

describe('timezone conversion', () => {
  it('resolves wall-clock times in the zone offset in force', () => {
    const winter = zonedDateTimeToUtc(
      { year: 2026, month: 12, day: 11 },
      19 * 60,
      'Europe/London',
    )
    assert.equal(winter.toISOString(), '2026-12-11T19:00:00.000Z')

    const summer = zonedDateTimeToUtc(
      { year: 2026, month: 7, day: 1 },
      19 * 60,
      'Europe/London',
    )
    assert.equal(summer.toISOString(), '2026-07-01T18:00:00.000Z')
  })

  it('formats offset labels using real IANA rules', () => {
    assert.equal(formatOffset(winterNoon, 'Europe/London'), 'UTC')
    assert.equal(formatOffset(winterNoon, 'Europe/Paris'), 'UTC+1')
    assert.equal(formatOffset(winterNoon, 'America/New_York'), 'UTC−5')
    assert.equal(formatOffset(winterNoon, 'Asia/Kathmandu'), 'UTC+5:45')
    assert.equal(formatOffset(summerNoon, 'America/New_York'), 'UTC−4')
  })
})

describe('overlap scoring', () => {
  it('captures the user window and its overnight span', () => {
    const window = getUserWindow(schedule, winterNoon)
    assert.equal(window.duration, 900)
    assert.equal(window.crossesMidnight, true)
    assert.equal(window.start.toISOString(), '2026-12-11T19:00:00.000Z')
    assert.equal(window.end.toISOString(), '2026-12-12T10:00:00.000Z')
    assert.equal(window.dateLabel, 'Fri 11 Dec')
  })

  it('scores full, partial and zero overlaps correctly', () => {
    const { zones } = buildSchedules(
      ['Europe/Paris', 'America/New_York', 'Asia/Tokyo', 'Asia/Kolkata'],
      schedule,
      winterNoon,
    )
    const byId = Object.fromEntries(zones.map((zone) => [zone.id, zone]))

    assert.equal(byId['Europe/Paris'].overlapMinutes, 300)
    assert.ok(Math.abs(byId['Europe/Paris'].score - 5 / 7) < 1e-9)
    assert.equal(byId['Europe/Paris'].localAtStart, '20:00')
    assert.equal(byId['Europe/Paris'].offsetLabel, 'UTC+1')

    assert.equal(byId['America/New_York'].overlapMinutes, 420)
    assert.equal(byId['America/New_York'].score, 1)
    assert.equal(byId['America/New_York'].localAtStart, '14:00')

    assert.equal(byId['Asia/Tokyo'].overlapMinutes, 60)
    assert.ok(Math.abs(byId['Asia/Tokyo'].score - 1 / 7) < 1e-9)
    assert.equal(byId['Asia/Tokyo'].localAtStart, '04:00')

    assert.equal(byId['Asia/Kolkata'].overlapMinutes, 30)
    assert.ok(Math.abs(byId['Asia/Kolkata'].score - 1 / 14) < 1e-9)
  })

  it('finds an overlap that falls on the following local date', () => {
    const { zones } = buildSchedules(
      ['Pacific/Auckland'],
      schedule,
      winterNoon,
    )
    const auckland = zones[0]
    assert.equal(auckland.overlapMinutes, 300)
    assert.ok(Math.abs(auckland.score - 5 / 7) < 1e-9)
    assert.equal(auckland.localAtStart, '08:00')
  })

  it('marks a zone as prime now when its local clock is in the gaming window', () => {
    const { zones } = buildSchedules(
      ['Europe/Paris', 'Asia/Tokyo', 'America/New_York'],
      schedule,
      winterNoon,
    )
    const byId = Object.fromEntries(zones.map((zone) => [zone.id, zone]))
    assert.equal(byId['Europe/Paris'].primeNow, false)
    assert.equal(byId['Asia/Tokyo'].primeNow, true)
    assert.equal(byId['America/New_York'].primeNow, false)
  })

  it('accounts for daylight saving time in both zones', () => {
    const { zones } = buildSchedules(
      ['Europe/Paris', 'America/New_York'],
      schedule,
      summerNoon,
    )
    const byId = Object.fromEntries(zones.map((zone) => [zone.id, zone]))
    assert.equal(byId['Europe/Paris'].localAtStart, '20:00')
    assert.equal(byId['Europe/Paris'].offsetLabel, 'UTC+2')
    assert.equal(byId['America/New_York'].localAtStart, '14:00')
    assert.equal(byId['America/New_York'].offsetLabel, 'UTC−4')
  })
})
