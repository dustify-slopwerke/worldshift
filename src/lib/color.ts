export const SCORE_STOPS = [
  { at: 0, color: '#a2404a' },
  { at: 0.22, color: '#b55148' },
  { at: 0.45, color: '#c47c44' },
  { at: 0.64, color: '#c5a54e' },
  { at: 0.82, color: '#8bc26f' },
  { at: 1, color: '#4bd99a' },
] as const

export const SCORE_GRADIENT = `linear-gradient(90deg, ${SCORE_STOPS.map(
  (stop) => `${stop.color} ${(stop.at * 100).toFixed(0)}%`,
).join(', ')})`

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export function scoreColor(score: number): string {
  const clamped = Math.min(1, Math.max(0, score))
  for (let index = 1; index < SCORE_STOPS.length; index += 1) {
    const previous = SCORE_STOPS[index - 1]
    const current = SCORE_STOPS[index]
    if (clamped <= current.at) {
      const mix = (clamped - previous.at) / (current.at - previous.at || 1)
      const from = hexToRgb(previous.color)
      const to = hexToRgb(current.color)
      const channels = from.map((channel, channelIndex) =>
        Math.round(channel + (to[channelIndex] - channel) * mix),
      )
      return `rgb(${channels.join(', ')})`
    }
  }
  return SCORE_STOPS.at(-1)!.color
}

export function scoreBand(score: number): 'quiet' | 'partial' | 'strong' | 'prime' {
  if (score >= 0.85) return 'prime'
  if (score >= 0.55) return 'strong'
  if (score > 0.02) return 'partial'
  return 'quiet'
}
