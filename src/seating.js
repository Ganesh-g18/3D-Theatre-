// One source of truth for every seat, label and on-screen count.

export const SEAT_PITCH = 0.86
export const AISLE_GAP = 1.05

const NARROW_SPLIT = [3, 9, 3]
const WIDE_SPLIT = [4, 10, 4]

const layoutCache = new Map()

/**
 * Place blocks of seats from left to right, with one aisle between blocks.
 * Seat faces point toward +Z, where the stage is.
 */
export function getRowLayout(split) {
  const key = split.join('-')
  if (layoutCache.has(key)) return layoutCache.get(key)

  const blockWidths = split.map((count) => count * SEAT_PITCH)
  const aisleCount = split.length - 1
  const total = blockWidths.reduce((sum, width) => sum + width, 0) + aisleCount * AISLE_GAP

  let cursor = -total / 2
  const blocks = []
  const positions = []
  const aisles = []

  split.forEach((count, index) => {
    const start = cursor
    const blockPositions = []

    for (let i = 0; i < count; i += 1) {
      const x = start + (i + 0.5) * SEAT_PITCH
      blockPositions.push(x)
      positions.push(x)
    }

    cursor = start + count * SEAT_PITCH
    blocks.push({ start, end: cursor, positions: blockPositions })

    if (index < split.length - 1) {
      const aisleStart = cursor
      aisles.push({
        start: aisleStart,
        end: aisleStart + AISLE_GAP,
        center: aisleStart + AISLE_GAP / 2,
      })
      cursor += AISLE_GAP
    }
  })

  const layout = { positions, blocks, aisles, total, halfWidth: total / 2 }
  layoutCache.set(key, layout)
  return layout
}

// Front to rear. Rows grow wider toward the rear, as in the reference chart.
export const FIRST_CLASS_ROWS = [
  { row: 'A', bank: 'front', split: NARROW_SPLIT, z: 4.95, baseY: 0.06 },
  { row: 'B', bank: 'front', split: NARROW_SPLIT, z: 3.75, baseY: 0.06 + 0.16 },
  { row: 'C', bank: 'middle', split: WIDE_SPLIT, z: 2.05, baseY: 0.06 + 0.32 },
  { row: 'D', bank: 'rear', split: WIDE_SPLIT, z: 0.2, baseY: 0.06 + 0.48 },
  { row: 'E', bank: 'rear', split: WIDE_SPLIT, z: -1.0, baseY: 0.06 + 0.64 },
]

export const BOX_CLUSTERS = [
  { key: 'left', label: 'Box · Left', centerX: -8.1, outer: -1 },
  { key: 'right', label: 'Box · Right', centerX: 8.1, outer: 1 },
]

export const BOX_ROWS = [
  { row: 'A', z: -5.05, baseY: 0.86 },
  { row: 'B', z: -6.75, baseY: 1.0 },
]

export const BOX_SEAT_OFFSETS = [-1.54, -0.62, 0.62, 1.54]
export const BOX_TABLE_Z_OFFSET = -0.02

function buildSeats() {
  const seats = []

  for (const config of FIRST_CLASS_ROWS) {
    const layout = getRowLayout(config.split)

    layout.positions.forEach((x, index) => {
      seats.push({
        id: `fc-${config.row}-${index + 1}`,
        section: 'first-class',
        sectionLabel: 'First Class',
        bank: config.bank,
        row: config.row,
        number: index + 1,
        x,
        z: config.z,
        baseY: config.baseY,
      })
    })
  }

  for (const cluster of BOX_CLUSTERS) {
    for (const row of BOX_ROWS) {
      BOX_SEAT_OFFSETS.forEach((offset, index) => {
        seats.push({
          id: `box-${cluster.key}-${row.row}-${index + 1}`,
          section: 'box',
          sectionLabel: cluster.label,
          cluster: cluster.key,
          bank: row.row,
          row: row.row,
          number: index + 1,
          x: cluster.centerX + offset,
          z: row.z,
          baseY: row.baseY,
        })
      })
    }
  }

  return Object.freeze(seats.map((seat) => Object.freeze(seat)))
}

export const SEATS = buildSeats()

export const SEAT_COUNTS = Object.freeze({
  total: SEATS.length,
  firstClass: SEATS.filter((seat) => seat.section === 'first-class').length,
  box: SEATS.filter((seat) => seat.section === 'box').length,
})

if (SEAT_COUNTS.total !== 100) {
  throw new Error(`The seat layout must contain 100 seats, found ${SEAT_COUNTS.total}.`)
}
