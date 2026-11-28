<!-- The levers of one variant as chips: model, skill, memory, tools. -->
<template>
  <div class="row chips">
    <span class="chip on mono">{{ variant.model }}</span>
    <span class="chip" :class="{ on: variant.skills.length }">
      {{ variant.skills.length ? `skill · ${variant.skillMode === 'discover' ? 'installed' : 'preloaded'}` : 'no skill' }}
    </span>
    <span class="chip" :class="{ on: variant.memory }">{{ variant.memory ? 'memory' : 'no memory' }}</span>
    <span v-if="!compact" class="chip">tools: {{ variant.toolsets.join(', ') }}</span>
  </div>
</template>

<script setup lang="ts">
import { AgentVariant } from '../api';
defineProps<{ variant: AgentVariant & { skillMode?: string }; compact?: boolean }>();
</script>

<style scoped>
.chips { gap: 6px; }
</style>
