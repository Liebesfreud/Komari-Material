<script setup lang="ts">
import type { NodeData } from '@/stores/nodes'
import { useIntersectionObserver } from '@vueuse/core'
import { computed, defineAsyncComponent, h, ref } from 'vue'
import { useAppStore } from '@/stores/app'
import { useNodesStore } from '@/stores/nodes'
import { getWorldMapMarkers } from '@/utils/worldMap'

const emit = defineEmits<{
  nodeClick: [node: NodeData]
}>()

const WorldMapDialog = defineAsyncComponent(() => import('@/components/WorldMapDialog.vue'))
const WorldMapChart = defineAsyncComponent(() => import('@/components/WorldMapChart.vue'))
const mapSection = ref<HTMLElement | null>(null)
const chartVisible = ref(false)
const chartReady = ref(false)
const { isSupported, stop } = useIntersectionObserver(mapSection, ([entry]) => {
  if (entry?.isIntersecting) {
    chartVisible.value = true
    stop()
  }
}, { rootMargin: '160px' })
const shouldLoadChart = computed(() => chartVisible.value || !isSupported.value)

const appStore = useAppStore()
const nodesStore = useNodesStore()

const hasBackgroundBlur = computed(() => appStore.backgroundEnabled && appStore.cardBlurRadius > 0)
const cardBlurClass = computed(() => {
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

const regionMarkers = computed(() => getWorldMapMarkers(nodesStore.nodes))

function handleNodeClick(node: NodeData): void {
  emit('nodeClick', node)
}

function openExpandedMap(): void {
  window.$modal.create({
    title: '节点世界分布地图',
    content: () => h(WorldMapDialog, {
      nodes: nodesStore.nodes,
      onNodeClick: (node: NodeData) => {
        window.$modal.destroyAll()
        emit('nodeClick', node)
      },
    }),
    size: 'large',
    className: 'material-modal-card--world-map',
  })
}
</script>

<template>
  <section ref="mapSection" class="world-map-section">
    <article
      class="md-card world-map-card"
      :class="[{ 'md-surface-glass': hasBackgroundBlur }, cardBlurClass]"
      aria-label="节点世界分布地图"
    >
      <div class="world-map-card__body">
        <div v-if="regionMarkers.length > 0" class="world-map__viewport">
          <div class="world-map__chart" :aria-busy="!chartReady">
            <WorldMapChart
              v-if="shouldLoadChart"
              :markers="regionMarkers"
              @node-click="handleNodeClick"
              @vue:mounted="chartReady = true"
            />
            <div v-if="!chartReady" class="world-map__loading" role="status">
              正在加载地图
            </div>
          </div>

          <button
            class="material-icon-button world-map__expand"
            type="button"
            title="展开地图"
            aria-label="展开节点世界分布地图"
            aria-haspopup="dialog"
            @click="openExpandedMap"
          >
            <span class="material-symbols-rounded" aria-hidden="true">open_in_full</span>
          </button>
        </div>

        <div v-else class="world-map__empty">
          <span class="material-symbols-rounded" aria-hidden="true">location_off</span>
          <strong>暂无可定位的节点</strong>
          <span>节点地区信息同步后会显示在地图上</span>
        </div>
      </div>
    </article>
  </section>
</template>

<style scoped lang="scss">
.world-map-section {
  padding: 0 16px 12px;
}

.world-map-card {
  display: block;
  min-width: 0;
  /* 撑满栅格行高：两栏布局下与左侧卡片等高，不再在右列底部留空。 */
  height: 100%;
  padding: 8px;
}

.world-map-card__body {
  min-width: 0;
  height: 100%;
  min-height: 0;
}

.world-map__viewport {
  position: relative;
  display: flex;
  justify-content: center;
  /* 与地图本身一致的比例；栅格行更高时由 height 撑开，地图随之缩放。
     width 固定为 100%：否则确定高度会把 2.13 比例反向换算成宽度并溢出卡片。 */
  width: 100%;
  aspect-ratio: 2.13 / 1;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-radius: var(--md-app-card-radius, 24px);
}

.world-map__chart {
  position: relative;
  width: 100%;
  height: 100%;
  min-width: 0;
}

.world-map__loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-low);
}

/* Small FAB：40dp、12dp 圆角、surface 容器色、elevation-1。 */
.world-map__expand {
  position: absolute;
  right: 10px;
  bottom: 10px;
  z-index: 1;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: var(--md-sys-shape-corner-md);
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-high);
  box-shadow: var(--md-app-elevation-1);
  transition:
    box-shadow var(--md-app-motion-duration-short) var(--md-app-motion-easing-standard),
    background-color var(--md-app-motion-duration-short) var(--md-app-motion-easing-standard);

  &:hover,
  &:focus-visible {
    background: var(--md-sys-color-surface-container-highest);
    box-shadow: var(--md-app-elevation-2);
    outline: none;
  }

  .material-symbols-rounded {
    font-size: 24px;
  }
}

.world-map__empty {
  display: flex;
  width: 100%;
  aspect-ratio: 2.13 / 1;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--md-sys-space-100);
  border: 1px dashed var(--md-sys-color-outline-variant);
  border-radius: 24px;
  color: var(--md-sys-color-on-surface-variant);
  background: var(--md-sys-color-surface-container-low);

  .material-symbols-rounded {
    color: var(--md-sys-color-primary);
    font-size: 32px;
  }

  strong {
    color: var(--md-sys-color-on-surface);
    font-family: var(--md-sys-typescale-title-small-font);
    font-size: var(--md-sys-typescale-title-small-size);
  }

  span:last-child {
    font-family: var(--md-sys-typescale-body-small-font);
    font-size: var(--md-sys-typescale-body-small-size);
  }
}

@media (max-width: 520px) {
  .world-map-card {
    padding: 8px;
  }

  .world-map__expand {
    right: 8px;
    bottom: 8px;
  }
}
</style>
