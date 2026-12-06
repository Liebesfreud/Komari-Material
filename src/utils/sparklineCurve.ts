export interface CurvePoint {
  x: number
  y: number
}

export interface CurveBounds {
  minY: number
  maxY: number
}

// Catmull–Rom 的切线系数。标准取值 1/6 对应常见的「张力 0.5」；调大峰值附近
// 更夸张，调小更接近折线。
const TANGENT_SCALE = 1 / 6

function formatSvgNumber(value: number): string {
  return Number(value.toFixed(2)).toString()
}

function clampToBounds(value: number, bounds?: CurveBounds): number {
  if (!bounds)
    return value
  return Math.min(Math.max(value, bounds.minY), bounds.maxY)
}

// 折线改曲线用 Catmull–Rom：切线取自前后两点连线，所以每个采样点两侧的切线
// 方向一致，曲线在连接处没有折角。先前试过单调三次插值，它为了保证不过冲会
// 把极值处的切线压成零，顶部于是变成平顶接急转，看上去仍有棱角。
// 代价是峰值附近可能轻微过冲，因此控制点按 bounds 收进绘图区，曲线不会画到
// 卡片外面去。
export function buildCurvePath(points: readonly CurvePoint[], bounds?: CurveBounds): string {
  const head = points[0]
  if (!head)
    return ''

  const tail = points[points.length - 1]
  if (!tail || points.length < 2)
    return `M ${formatSvgNumber(head.x)} ${formatSvgNumber(head.y)}`

  // 端点没有前驱或后继，用自身顶替，切线退化为单侧差分。
  const pointAt = (index: number) => points[Math.min(Math.max(index, 0), points.length - 1)] ?? head

  const commands = [`M ${formatSvgNumber(head.x)} ${formatSvgNumber(head.y)}`]
  for (let index = 0; index < points.length - 1; index += 1) {
    const from = pointAt(index)
    const to = pointAt(index + 1)
    const incoming = pointAt(index - 1)
    const outgoing = pointAt(index + 2)

    const control1 = {
      x: from.x + (to.x - incoming.x) * TANGENT_SCALE,
      y: clampToBounds(from.y + (to.y - incoming.y) * TANGENT_SCALE, bounds),
    }
    const control2 = {
      x: to.x - (outgoing.x - from.x) * TANGENT_SCALE,
      y: clampToBounds(to.y - (outgoing.y - from.y) * TANGENT_SCALE, bounds),
    }

    commands.push(
      `C ${formatSvgNumber(control1.x)} ${formatSvgNumber(control1.y)}`
      + ` ${formatSvgNumber(control2.x)} ${formatSvgNumber(control2.y)}`
      + ` ${formatSvgNumber(to.x)} ${formatSvgNumber(to.y)}`,
    )
  }

  return commands.join(' ')
}
