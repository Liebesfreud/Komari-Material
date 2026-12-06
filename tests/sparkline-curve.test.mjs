import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTypescript } from './load-typescript.mjs'

const { buildCurvePath } = loadTypescript('../src/utils/sparklineCurve.ts')

// path 的形态固定为 "M x y" 加逐段 "C c1x c1y c2x c2y x y"，命令字母与数字
// 交替出现，按命令顺序取数即可。
function parsePath(path) {
  const tokens = path.match(/[MC]|-?\d+(?:\.\d+)?/g) ?? []
  assert.equal(tokens[0], 'M', `第一条命令应为 M：${path}`)

  const start = { x: Number(tokens[1]), y: Number(tokens[2]) }
  const segments = []
  let cursor = 3
  while (cursor < tokens.length) {
    assert.equal(tokens[cursor], 'C', `后续命令应为 C：${path}`)
    const [c1x, c1y, c2x, c2y, x, y] = tokens.slice(cursor + 1, cursor + 7)
    segments.push({
      from: segments.length === 0 ? start : segments[segments.length - 1].to,
      control1: { x: Number(c1x), y: Number(c1y) },
      control2: { x: Number(c2x), y: Number(c2y) },
      to: { x: Number(x), y: Number(y) },
    })
    cursor += 7
  }

  return { start, segments }
}

function sampleAt(segment, t) {
  const { from, control1, control2, to } = segment
  const inverse = 1 - t
  const a = inverse ** 3
  const b = 3 * inverse ** 2 * t
  const c = 3 * inverse * t ** 2
  const d = t ** 3
  return {
    x: a * from.x + b * control1.x + c * control2.x + d * to.x,
    y: a * from.y + b * control1.y + c * control2.y + d * to.y,
  }
}

const cases = [
  ['单调上涨', [12, 18, 27, 41, 58, 70, 84]],
  ['单调下跌', [94, 71, 66, 40, 22, 9]],
  ['单个尖峰', [3, 4, 96, 5, 3]],
  ['尖谷', [88, 84, 2, 86, 90]],
  ['平直', [42, 42, 42, 42]],
  ['两段往返', [0, 55, 0, 55, 0]],
  ['阶跃', [1, 1, 1, 30, 30, 30, 1, 1]],
]

function toPoints(values) {
  return values.map((y, index) => ({ x: index * 16, y }))
}

test('曲线穿过每一个采样点', () => {
  for (const [label, values] of cases) {
    const points = toPoints(values)
    const { start, segments } = parsePath(buildCurvePath(points))

    assert.equal(segments.length, points.length - 1, `${label}：段数应等于点数减一`)
    assert.deepEqual(start, points[0], `${label}：起点应落在首个采样点上`)
    for (const [index, segment] of segments.entries()) {
      const expected = points[index + 1]
      assert.ok(Math.abs(segment.to.x - expected.x) < 0.01, `${label}：第 ${index} 段终点 x`)
      assert.ok(Math.abs(segment.to.y - expected.y) < 0.01, `${label}：第 ${index} 段终点 y`)
    }
  }
})

test('采样点两侧切线共线，连接处不出现折角', () => {
  for (const [label, values] of cases) {
    const { segments } = parsePath(buildCurvePath(toPoints(values)))

    for (let index = 1; index < segments.length; index += 1) {
      const shared = segments[index].from
      const approach = { x: shared.x - segments[index - 1].control2.x, y: shared.y - segments[index - 1].control2.y }
      const leave = { x: segments[index].control1.x - shared.x, y: segments[index].control1.y - shared.y }

      // 折角消失的条件是两侧切线方向相同且长度相等，也就是该点正好是
      // 两个控制点的中点。
      const midpoint = {
        x: (segments[index - 1].control2.x + segments[index].control1.x) / 2,
        y: (segments[index - 1].control2.y + segments[index].control1.y) / 2,
      }
      assert.ok(Math.abs(midpoint.x - shared.x) < 0.02, `${label}：第 ${index} 个采样点切线方向不连续`)
      assert.ok(Math.abs(midpoint.y - shared.y) < 0.02, `${label}：第 ${index} 个采样点切线长度不等`)
      assert.ok(Math.abs(approach.y - leave.y) < 0.02, `${label}：第 ${index} 个采样点两侧纵向切线不等`)
    }
  }
})

test('给定范围时曲线整体收在范围内', () => {
  const bounds = { minY: 3, maxY: 41 }
  // 归一化之后数据本身就落在范围内，bounds 只用来兜住过冲的控制点。
  for (const [label, values] of [['缓升', [10, 12, 20, 28, 34]], ['尖峰', [10, 12, 40, 14, 11]], ['阶跃', [8, 8, 8, 38, 38, 8, 8]]]) {
    const points = toPoints(values)
    const { start, segments } = parsePath(buildCurvePath(points, bounds))

    const sampled = [{ from: start, control1: start, control2: start, to: start }]
    for (const segment of segments)
      sampled.push(segment)

    for (const [index, segment] of sampled.entries()) {
      for (let step = 0; step <= 40; step += 1) {
        const { y } = sampleAt(segment, step / 40)
        assert.ok(y >= bounds.minY - 0.02 && y <= bounds.maxY + 0.02, `${label}：第 ${index} 段的 y=${y} 越出绘图区`)
      }
    }
  }
})

test('尖峰两侧允许轻微过冲，但不至于离开绘图区', () => {
  const bounds = { minY: 3, maxY: 41 }
  // 峰值两侧不对称，切线不为零，所以曲线会在峰后继续上冲一点。
  const values = [10, 11, 38, 20, 12]
  const { segments } = parsePath(buildCurvePath(toPoints(values), bounds))

  let sampledMin = Infinity
  let sampledMax = -Infinity
  for (const segment of segments) {
    for (let step = 0; step <= 40; step += 1) {
      const { y } = sampleAt(segment, step / 40)
      sampledMin = Math.min(sampledMin, y)
      sampledMax = Math.max(sampledMax, y)
    }
  }

  // 数据本身最大值是 38，曲线可以越过它一点，但不会冲破绘图区上限。
  assert.ok(sampledMax > 38, `曲线应在峰值处略有上冲，实测 ${sampledMax}`)
  assert.ok(sampledMax <= bounds.maxY + 0.02, `曲线越出上限：${sampledMax}`)
  assert.ok(sampledMin >= bounds.minY - 0.02, `曲线越出下限：${sampledMin}`)
})

test('横坐标沿路径单调递增', () => {
  const { start, segments } = parsePath(buildCurvePath(toPoints([10, 40, 20, 70, 30])))
  let previous = start.x
  for (const segment of segments) {
    assert.ok(segment.control1.x + 0.01 >= previous, '第一控制点回退')
    assert.ok(segment.control2.x + 0.01 >= segment.control1.x, '第二控制点回退')
    assert.ok(segment.to.x + 0.01 >= segment.control2.x, '终点回退')
    previous = segment.to.x
  }
})

test('平直数据不产生弯曲', () => {
  const { start, segments } = parsePath(buildCurvePath(toPoints([42, 42, 42, 42])))
  for (const segment of segments) {
    assert.equal(segment.control1.y, start.y)
    assert.equal(segment.control2.y, start.y)
    assert.equal(segment.to.y, start.y)
  }
})

test('空输入与单点退化为无曲线', () => {
  assert.equal(buildCurvePath([]), '')
  assert.equal(buildCurvePath([{ x: 5, y: 7 }]), 'M 5 7')
  assert.ok(!buildCurvePath([{ x: 5, y: 7 }]).includes('C'))
})

test('两个点之间只有一条直线段', () => {
  const { start, segments } = parsePath(buildCurvePath([{ x: 0, y: 0 }, { x: 30, y: 12 }]))
  assert.deepEqual(start, { x: 0, y: 0 })
  assert.equal(segments.length, 1)
  assert.deepEqual(segments[0].to, { x: 30, y: 12 })

  // 两个控制点落在两端连线上，曲线因此退化为直线，只是推进速度不均匀。
  for (const control of [segments[0].control1, segments[0].control2]) {
    assert.ok(Math.abs(control.y - control.x * (12 / 30)) < 0.01, `控制点应落在连线上：${JSON.stringify(control)}`)
    assert.ok(control.x > 0 && control.x < 30, `控制点应位于两端之间：${control.x}`)
  }
})
