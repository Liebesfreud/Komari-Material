<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import { computed, defineAsyncComponent, h } from 'vue'
import NodePingSummary from '@/components/NodePingSummary.vue'
import TrafficProgress from '@/components/TrafficProgress.vue'
import { useAppStore } from '@/stores/app'
import { formatBytesWithConfig, formatDateTime, formatUptimeWithFormat, getStatus } from '@/utils/helper'
import { getOSImage, getOSName } from '@/utils/osImageHelper'
import { getRegionCode, getRegionDisplayName } from '@/utils/regionHelper'
import { formatPriceWithCycle, getDaysUntilExpired, getExpireStatus, parseTags } from '@/utils/tagHelper'

const props = defineProps<{
  nodes: NodeData[]
}>()

const emit = defineEmits<{
  click: [node: NodeData]
}>()

// 懒加载：PingChart 引入 echarts（~552KB），仅在点击按钮打开图表时才需要。
// 静态 import 会把它拖进首屏 chunk，改异步后 echarts 不再阻塞首屏。
const PingChart = defineAsyncComponent(() => import('@/components/PingChart.vue'))

const appStore = useAppStore()
const themeColors = computed(() => appStore.materialThemeTokens.chartColors)

const formatBytes = (bytes: number) => formatBytesWithConfig(bytes, appStore.byteDecimals)
const formatUptime = (seconds: number) => formatUptimeWithFormat(seconds, appStore.uptimeFormat)

const hasBackgroundBlur = computed(() => appStore.backgroundEnabled && appStore.cardBlurRadius > 0)
const listBlurClass = computed(() => {
  if (!hasBackgroundBlur.value)
    return ''
  const radius = appStore.cardBlurRadius
  if (radius <= 8)
    return 'glass-8'
  if (radius <= 12)
    return 'glass-12'
  if (radius <= 16)
    return 'glass-16'
  if (radius <= 20)
    return 'glass-20'
  return `glass-${radius}`
})

function getFlagSrc(region: string): string {
  return `/images/flags/${getRegionCode(region)}.svg`
}

function handleClick(node: NodeData) {
  emit('click', node)
}

function openPingChart(node: NodeData) {
  window.$modal.create({
    title: `${node.name} - 延迟监控`,
    content: () => h(PingChart, { uuid: node.uuid }),
    size: 'large',
  })
}

function showTrafficProgress(node: NodeData): boolean {
  return node.traffic_limit > 0
}

function getTrafficUsedPercentage(node: NodeData): number {
  if (node.traffic_limit <= 0)
    return 0

  return Math.min((getTrafficUsed(node) / node.traffic_limit) * 100, 100)
}

function getTrafficUsed(node: NodeData): number {
  const { net_total_up = 0, net_total_down = 0, traffic_limit_type } = node
  switch (traffic_limit_type) {
    case 'up':
      return net_total_up
    case 'down':
      return net_total_down
    case 'min':
      return Math.min(net_total_up, net_total_down)
    case 'max':
      return Math.max(net_total_up, net_total_down)
    case 'sum':
    default:
      return net_total_up + net_total_down
  }
}

function getExpireBadgeColor(status: string): string {
  switch (status) {
    case 'expired':
    case 'critical':
      return 'var(--md-sys-color-error)'
    case 'warning':
      return 'var(--md-chart-warning)'
    case 'long_term':
      return 'var(--md-sys-color-outline)'
    case 'normal':
    default:
      return 'var(--md-chart-success)'
  }
}

function getNodeTags(node: NodeData): Array<{ text: string, color: string }> {
  const tags: Array<{ text: string, color: string }> = []
  const lang = appStore.lang

  if (node.price !== 0) {
    const days = getDaysUntilExpired(node.expired_at)
    const status = getExpireStatus(node.expired_at)
    const color = getExpireBadgeColor(status)

    if (status === 'expired') {
      tags.push({ text: lang === 'zh-CN' ? '已过期' : 'Expired', color })
    }
    else if (status === 'long_term') {
      tags.push({ text: lang === 'zh-CN' ? '长期' : 'Long-term', color })
    }
    else {
      tags.push({ text: lang === 'zh-CN' ? `剩余 ${days} 天` : `${days} days left`, color })
    }

    tags.push({ text: formatPriceWithCycle(node.price, node.billing_cycle, node.currency, lang), color: themeColors.value.primary })
  }

  for (const tag of parseTags(node.tags)) {
    tags.push({ text: tag.text, color: tag.hex })
  }

  return tags
}

// 列表行侧栏放不下全部标签。原先用 max-height 硬裁，被裁掉的没有任何提示。
// 这里显式取前两个并给出余数，超出部分通过 title 暴露完整内容。
const VISIBLE_TAG_LIMIT = 2

function visibleNodeTags(node: NodeData) {
  return getNodeTags(node).slice(0, VISIBLE_TAG_LIMIT)
}

function hiddenNodeTagCount(node: NodeData) {
  return Math.max(0, getNodeTags(node).length - VISIBLE_TAG_LIMIT)
}

function hiddenNodeTagTitle(node: NodeData) {
  return getNodeTags(node).slice(VISIBLE_TAG_LIMIT).map(tag => tag.text).join('、')
}

function tagStyle(color: string) {
  return {
    color,
    backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
    borderColor: `color-mix(in srgb, ${color} 32%, var(--md-sys-color-outline-variant))`,
  }
}

function statusColor(status: 'success' | 'warning' | 'error') {
  if (status === 'success')
    return themeColors.value.success
  if (status === 'warning')
    return themeColors.value.warning
  return themeColors.value.error
}

function progressValue(percentage: number) {
  return Math.min(Math.max(percentage, 0), 100) / 100
}

function formatLoad(node: NodeData) {
  return `${(node.load ?? 0).toFixed(2)}, ${(node.load5 ?? 0).toFixed(2)}, ${(node.load15 ?? 0).toFixed(2)}`
}

function memPercent(node: NodeData) {
  return (node.ram ?? 0) / (node.mem_total || 1) * 100
}

function diskPercent(node: NodeData) {
  return (node.disk ?? 0) / (node.disk_total || 1) * 100
}
</script>

<template>
  <div class="node-list-wrapper">
    <div class="node-list">
      <article
        v-for="node in props.nodes"
        :key="node.uuid"
        class="md-card md-card--interactive node-list-card"
        :class="[
          node.online ? 'node-list-card--online' : 'node-list-card--offline',
          { 'md-surface-glass': hasBackgroundBlur },
          listBlurClass,
        ]"
        role="button"
        tabindex="0"
        @click="handleClick(node)"
        @keydown.enter.self="handleClick(node)"
        @keydown.space.self.prevent="handleClick(node)"
      >
        <div class="node-list-card__identity">
          <span v-if="appStore.listStatusStyle === 'tag'" class="md-chip node-list-card__status" :class="node.online ? 'md-chip--success' : 'md-chip--error'">
            {{ node.online ? '在线' : '离线' }}
          </span>
          <span v-else class="node-list-card__status-badge" :class="{ 'node-list-card__status-badge--online': node.online }">
            {{ node.online ? '在线' : '离线' }}
          </span>

          <img class="node-list-card__flag" :src="getFlagSrc(node.region)" :alt="getRegionDisplayName(node.region)">

          <div class="node-list-card__name-stack">
            <h3 class="node-list-card__name">
              {{ node.name }}
            </h3>
            <div class="node-list-card__meta">
              <span>{{ getRegionDisplayName(node.region) }}</span>
              <span>{{ formatUptime(node.uptime ?? 0) }}</span>
            </div>
          </div>

          <img
            class="node-list-card__os-logo"
            :src="getOSImage(node.os)"
            :alt="getOSName(node.os)"
            :title="`${getOSName(node.os)} / ${node.arch}`"
          >
        </div>

        <div class="node-list-card__metrics">
          <div class="node-list-card__metric">
            <div class="node-list-card__metric-head">
              <span class="md-label">CPU</span>
              <span class="md-number">{{ (node.cpu ?? 0).toFixed(1) }}%</span>
            </div>
            <md-linear-progress
              class="md-progress"
              :value="progressValue(node.cpu ?? 0)"
              aria-label="CPU"
              :style="{ '--md-linear-progress-active-indicator-color': statusColor(getStatus(node.cpu ?? 0)) }"
            />
            <span class="node-list-card__hint md-number">{{ formatLoad(node) }}</span>
          </div>

          <div class="node-list-card__metric">
            <div class="node-list-card__metric-head">
              <span class="md-label">内存</span>
              <span class="md-number">{{ memPercent(node).toFixed(1) }}%</span>
            </div>
            <md-linear-progress
              class="md-progress"
              :value="progressValue(memPercent(node))"
              aria-label="内存"
              :style="{ '--md-linear-progress-active-indicator-color': statusColor(getStatus(memPercent(node))) }"
            />
            <span class="node-list-card__hint md-number">{{ formatBytes(node.ram ?? 0) }} / {{ formatBytes(node.mem_total ?? 0) }}</span>
          </div>

          <div class="node-list-card__metric">
            <div class="node-list-card__metric-head">
              <span class="md-label">硬盘</span>
              <span class="md-number">{{ diskPercent(node).toFixed(1) }}%</span>
            </div>
            <md-linear-progress
              class="md-progress"
              :value="progressValue(diskPercent(node))"
              aria-label="硬盘"
              :style="{ '--md-linear-progress-active-indicator-color': statusColor(getStatus(diskPercent(node))) }"
            />
            <span class="node-list-card__hint md-number">{{ formatBytes(node.disk ?? 0) }} / {{ formatBytes(node.disk_total ?? 0) }}</span>
          </div>

          <div class="node-list-card__metric">
            <div class="node-list-card__metric-head">
              <span class="md-label">流量</span>
              <span class="md-number">
                <template v-if="showTrafficProgress(node)">{{ getTrafficUsedPercentage(node).toFixed(1) }}%</template>
                <template v-else>∞</template>
              </span>
            </div>
            <TrafficProgress
              :upload="node.net_total_up ?? 0"
              :download="node.net_total_down ?? 0"
              :traffic-limit="node.traffic_limit"
              :traffic-limit-type="(node.traffic_limit_type || 'sum')"
            />
            <span class="node-list-card__hint md-number">
              {{ formatBytes(getTrafficUsed(node)) }} /
              <template v-if="showTrafficProgress(node)">{{ formatBytes(node.traffic_limit) }}</template>
              <template v-else>∞</template>
            </span>
          </div>
        </div>

        <NodePingSummary
          class="node-list-card__ping"
          :uuid="node.uuid"
          :upload-speed="node.net_out ?? 0"
          :download-speed="node.net_in ?? 0"
          density="compact"
        />

        <div class="node-list-card__side">
          <div v-if="getNodeTags(node).length > 0" class="node-list-card__tags">
            <span v-for="(tag, index) in visibleNodeTags(node)" :key="index" class="md-chip" :style="tagStyle(tag.color)" :title="tag.text">
              <span class="node-list-card__tag-text">{{ tag.text }}</span>
            </span>
            <span
              v-if="hiddenNodeTagCount(node) > 0"
              class="node-list-card__tag-overflow"
              :title="hiddenNodeTagTitle(node)"
            >+{{ hiddenNodeTagCount(node) }}</span>
          </div>

          <button
            v-if="appStore.showPingChartButton"
            class="material-icon-button node-list-card__chart-button"
            type="button"
            title="查看延迟图表"
            aria-label="查看延迟图表"
            @click.stop="openPingChart(node)"
          >
            <span class="material-symbols-rounded">show_chart</span>
          </button>
        </div>

        <div v-if="!node.online" class="node-list-card__offline-overlay" aria-hidden="true">
          <img class="node-list-card__flag" :src="getFlagSrc(node.region)" :alt="getRegionDisplayName(node.region)">
          <strong>{{ node.name }}</strong>
          <span class="md-number">最后在线 {{ formatDateTime(node.time) }}</span>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped lang="scss">
.node-list-wrapper {
  min-width: 0;
}

.node-list {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--md-sys-space-125);
}

.node-list-card {
  display: grid;
  min-width: 0;
  min-height: 96px;
  grid-template-columns: minmax(240px, 0.9fr) minmax(400px, 1.5fr) minmax(300px, 1fr) minmax(196px, 0.6fr);
  gap: 18px;
  align-items: center;
  padding: 12px 14px;
}

.node-list-card__identity {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: var(--md-sys-space-125);
}

.node-list-card__status {
  min-height: 28px;
  flex: 0 0 auto;
  padding: 4px 10px;
}

.node-list-card__status-badge {
  display: inline-flex;
  min-height: 24px;
  flex: 0 0 auto;
  align-items: center;
  border-radius: var(--md-sys-shape-corner-full);
  padding: 0 9px;
  color: var(--md-sys-color-on-error-container);
  background: var(--md-sys-color-error-container);
  font-family: var(--md-sys-typescale-label-small-font);
  font-size: var(--md-sys-typescale-label-small-size);
  font-weight: var(--md-sys-typescale-label-small-weight);
  line-height: var(--md-sys-typescale-label-small-line-height);
  letter-spacing: var(--md-sys-typescale-label-small-tracking);
}

.node-list-card__status-badge--online {
  color: var(--md-chart-success);
  background: color-mix(in srgb, var(--md-chart-success) 18%, transparent);
}

.node-list-card__flag {
  width: 22px;
  height: 22px;
  flex: 0 0 auto;
  border-radius: 5px;
  object-fit: cover;
}

.node-list-card__name-stack {
  display: flex;
  min-width: 0;
  flex: 1 1 auto;
  flex-direction: column;
  gap: var(--md-sys-space-50);
}

.node-list-card__name {
  overflow: hidden;
  margin: 0;
  color: var(--md-sys-color-on-surface);
  font-family: var(--md-sys-typescale-title-medium-font);
  font-size: var(--md-sys-typescale-title-medium-size);
  font-weight: 800;
  line-height: var(--md-sys-typescale-title-medium-line-height);
  letter-spacing: var(--md-sys-typescale-title-medium-tracking);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-list-card__meta {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  gap: 6px 10px;
  color: var(--md-sys-color-on-surface-variant);
  font-family: var(--md-sys-typescale-body-small-font);
  font-size: var(--md-sys-typescale-body-small-size);
  line-height: var(--md-sys-typescale-body-small-line-height);
  letter-spacing: var(--md-sys-typescale-body-small-tracking);
}

.node-list-card__os-logo {
  width: 24px;
  height: 24px;
  flex: 0 0 auto;
  object-fit: contain;
}

.node-list-card__metrics {
  display: grid;
  min-width: 0;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--md-sys-space-150);
  align-items: center;
}

.node-list-card__metric {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--md-sys-space-75);
}

.node-list-card__metric-head {
  display: flex;
  min-width: 0;
  align-items: center;
  // 不用 space-between：那会把「标签」和「数值」推到格子两端，而数值到下一个
  // 标签的距离反而更近，读起来像是「15.1% 内存」。四个标签字数接近，
  // 左对齐后数值仍然成列。
  justify-content: flex-start;
  gap: var(--md-sys-space-100);
  font-family: var(--md-sys-typescale-label-medium-font);
  font-size: var(--md-sys-typescale-label-medium-size);
  line-height: var(--md-sys-typescale-label-medium-line-height);
  letter-spacing: var(--md-sys-typescale-label-medium-tracking);

  > .md-number {
    font-weight: 800;
  }
}

.node-list-card__hint {
  overflow: hidden;
  color: var(--md-sys-color-on-surface-variant);
  font-family: var(--md-sys-typescale-body-small-font);
  font-size: var(--md-sys-typescale-body-small-size);
  line-height: var(--md-sys-typescale-body-small-line-height);
  letter-spacing: var(--md-sys-typescale-body-small-tracking);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.node-list-card__side {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px 10px;
  align-items: center;
}

.node-list-card__ping {
  min-width: 0;
}

.node-list-card__tags {
  display: flex;
  min-width: 0;
  // 单行不折行。折行会让行高从 32px 跳到 60px，一列里出现高矮不齐的行，
  // 而溢出的那个标签又只差几像素就能放下。改为允许标签自身收缩并省略。
  flex-wrap: nowrap;
  grid-column: 1 / -1;
  gap: var(--md-sys-space-50);
  overflow: hidden;
}

.node-list-card__tag-text {
  overflow: hidden;
  min-width: 0;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// 余数提示。原先这三个标签靠 max-height: 32px 硬裁，被裁掉的两个没有任何
// 提示，等于信息静默丢失。现在最多展示两个 + 一个余数标记。
.node-list-card__tag-overflow {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  align-self: center;
  color: var(--md-sys-color-on-surface-variant);
  font-family: var(--md-sys-typescale-label-small-font);
  font-size: var(--md-sys-typescale-label-small-size);
  font-weight: var(--md-sys-typescale-label-small-weight);
  letter-spacing: var(--md-sys-typescale-label-small-tracking);
  white-space: nowrap;
}

// 余数标记自身不收缩，空间不够时让标签先收缩。
.node-list-card__tags .md-chip {
  min-width: 0;
  min-height: 32px;
  flex: 0 1 auto;
  // 侧栏只有 208px，两个标签加余数标记按默认内边距只差 2px 就要省略，
  // 那点省略没有信息量、只是噪声。收紧左右内边距换回余量。
  padding: 5px 9px;
}

.node-list-card__chart-button {
  width: 48px;
  height: 48px;
  grid-row: 1;
  grid-column: 2;
}

.node-list-card__offline-overlay {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--md-sys-space-125);
  padding: 0 18px;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-high);
  pointer-events: none;
  transition: opacity var(--md-app-motion-duration-short) var(--md-app-motion-easing-standard);

  strong {
    min-width: 0;
    overflow: hidden;
    color: var(--md-sys-color-on-surface);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.node-list-card:hover .node-list-card__offline-overlay,
.node-list-card:focus-visible .node-list-card__offline-overlay {
  opacity: 0;
}

@media (max-width: 1360px) {
  .node-list-card {
    grid-template-columns: 1fr;
  }

  .node-list-card__metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .node-list-card__side {
    grid-template-columns: minmax(0, 1fr) auto;
  }
}

@media (max-width: 599.98px) {
  .node-list {
    gap: var(--md-sys-space-100);
  }

  .node-list-card {
    min-height: 0;
    gap: var(--md-sys-space-175);
    padding: 12px;
  }

  .node-list-card__identity {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .node-list-card__name-stack {
    flex-basis: calc(100% - 86px);
  }

  // 移动端也保持两列。收成一列会让单个节点占到 533px，而同样宽度下卡片
  // 视图只占 345px，列表反而更费屏幕。
  .node-list-card__metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .node-list-card__side {
    // 移动端侧栏改为单行：标签在左、图表按钮在右。用 grid 的话按钮会独占
    // 一行，白多出 48px。
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--md-sys-space-100);
  }

  .node-list-card__tags {
    flex: 1 1 auto;
  }

  .node-list-card__offline-overlay {
    flex-wrap: wrap;
    padding: 16px;
    text-align: center;
  }
}
</style>
