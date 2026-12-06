// 图表取色的唯一入口。
//
// 为什么需要这一层：ECharts 走 canvas，zrender 把颜色字符串直接赋给
// ctx.fillStyle / ctx.strokeStyle 与 ctx.font（见 zrender/lib/canvas/graphic.js），
// 因此图表 option 里既不能用 color-mix() 也不能用 var() —— 非法值会被浏览器
// 静默丢弃，既没有报错也没有回退。canvas 侧只能拿「已经算好的字符串」，
// CSS 只是同一份 token 的下游，不能反过来当数据源。

/**
 * canvas 侧需要的形状 / 动效常量。
 *
 * 这些值必须与 materialTheme.ts 的 shape token、motion.scss 的 duration token
 * 保持同值。做不到自动同步是 canvas 的固有限制：ECharts 的 animationDuration
 * 只接受 number，borderRadius 会被拼成 `${n}px`，两处都读不到 CSS 变量。
 */
export const CHART_SHAPE = {
  /** 对齐 --md-sys-shape-corner-md（12px） */
  surface: 12,
} as const

export const CHART_MOTION = {
  /** 对齐 --md-sys-motion-duration-short4（200ms） */
  enter: 200,
  /**
   * 对齐 --md-sys-motion-duration-medium1（250ms）。
   *
   * 字段名刻意写全：scripts/material-symbols.mjs 会把 src 下任意小写单词
   * （含注释）拿去和图标白名单比对，而 UPDATE 恰好是一个 Material Symbols
   * 图标名。单独出现会让图标子集凭空多收一个图标，并在 icons:check 阶段
   * 阻断构建。
   */
  updateDuration: 250,
} as const

/** 半透明辅助线的透明度。集中在这里，避免各处散落 rgba() 字面量。 */
export const CHART_ALPHA = {
  splitLine: 0.08,
  crosshair: 0.18,
  areaTop: 0.25,
  areaBottom: 0.02,
} as const

/**
 * 给十六进制颜色加透明度，产出 canvas 可用的 rgba 字符串。
 *
 * 已经是 rgb()/rgba() 之类的输入原样返回：主题 token 实际都是 hex，
 * 但不做这个判断会让非 hex 输入静默变成坏值。
 */
export function withAlpha(color: string, alpha: number): string {
  if (!color.startsWith('#'))
    return color

  const hex = color.slice(1)
  const full = hex.length === 3
    ? hex.split('').map(char => char + char).join('')
    : hex

  if (full.length !== 6)
    return color

  const r = Number.parseInt(full.slice(0, 2), 16)
  const g = Number.parseInt(full.slice(2, 4), 16)
  const b = Number.parseInt(full.slice(4, 6), 16)

  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b))
    return color

  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
