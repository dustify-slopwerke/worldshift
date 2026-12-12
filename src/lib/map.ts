import rawMap from '../data/map.json'

export type MapZoneGeometry = {
  id: string
  name: string
  path: string
  area: number
}

export type MapData = {
  viewBox: string
  width: number
  height: number
  landPath: string
  borderPath: string
  zones: MapZoneGeometry[]
}

export const MAP = rawMap as unknown as MapData
