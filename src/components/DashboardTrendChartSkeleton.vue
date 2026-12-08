<template>
  <div class="dashboard-trend-skeleton" role="status">
    <span class="sr-only">正在读取趋势数据</span>
  </div>
</template>

<style scoped lang="scss">
// 趋势图加载态。高度与边框必须与 DashboardTrendChart 的 .dashboard-trend 一致，
// 图表模块到货后原地替换，弹窗高度不动。
.dashboard-trend-skeleton {
  position: relative;
  width: 100%;
  min-width: 0;
  height: 300px;
  overflow: hidden;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-app-card-radius);
  background: color-mix(
    in srgb,
    var(--md-sys-color-surface-container-highest) 88%,
    var(--md-sys-color-outline-variant)
  );
}

.dashboard-trend-skeleton::after {
  content: '';
  position: absolute;
  inset: 0;
  transform: translateX(-100%);
  background: linear-gradient(
    90deg,
    transparent 0%,
    color-mix(in srgb, var(--md-sys-color-surface) 55%, transparent) 50%,
    transparent 100%
  );
  animation: md-skeleton-shimmer 1.4s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .dashboard-trend-skeleton::after {
    animation: none;
  }
}
</style>
