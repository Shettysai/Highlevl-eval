<!-- The levers of one configuration as chips: model, skill, memory, tools. -->
<template>
  <div class="row chips">
    <span class="chip on mono">{{ config.model }}</span>
    <span class="chip" :class="{ on: config.skills.length }">
      {{ config.skills.length ? `skill · ${config.skillMode === 'discover' ? 'installed' : 'preloaded'}` : 'no skill' }}
    </span>
    <span class="chip" :class="{ on: config.memory }">{{ config.memory ? 'memory' : 'no memory' }}</span>
    <span v-if="!compact" class="chip">tools: {{ config.toolsets.join(', ') }}</span>
  </div>
</template>

<script setup lang="ts">
import { AgentConfig } from '../api';
defineProps<{ config: AgentConfig & { skillMode?: string }; compact?: boolean }>();
</script>

<style scoped>
.chips { gap: 6px; }
</style>
