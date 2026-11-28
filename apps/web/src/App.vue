<template>
  <header class="top">
    <div class="top-inner">
      <RouterLink to="/" class="brand">
        <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="var(--accent)" />
          <path d="M8 17l5 5 11-12" stroke="white" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>Agent Evals</span>
        <span class="chip">on Hermes Agent</span>
      </RouterLink>
      <nav aria-label="Main">
        <RouterLink to="/" :class="{ active: $route.path === '/' || $route.path.startsWith('/experiments') || $route.path.startsWith('/runs') }">Experiments</RouterLink>
        <RouterLink to="/datasets" :class="{ active: $route.path.startsWith('/datasets') }">Datasets</RouterLink>
        <RouterLink to="/how-it-works" :class="{ active: $route.path.startsWith('/how-it-works') }">How it works</RouterLink>
      </nav>
    </div>
  </header>
  <RouterView />
</template>

<style scoped>
.top { position: sticky; top: 0; z-index: 10; background: color-mix(in srgb, var(--bg) 85%, transparent); backdrop-filter: blur(10px); border-bottom: 1px solid var(--border); }
.top-inner { max-width: 1240px; margin: 0 auto; padding: 12px 24px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 15px; letter-spacing: -0.01em; }
.brand { flex: none; }
nav { display: flex; gap: 4px; min-width: 0; }
nav a { padding: 6px 12px; border-radius: 8px; color: var(--muted); font-weight: 500; white-space: nowrap; flex: none; border: 1px solid transparent; }
nav a:hover { color: var(--text); }
nav a.active { background: var(--surface); color: var(--text); box-shadow: var(--shadow); border-color: var(--border); }
.brand:focus-visible, nav a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media (max-width: 720px) {
  .brand .chip { display: none; }
  .top-inner { padding: 10px 16px 8px; flex-wrap: wrap; gap: 8px; }
  nav {
    width: 100%; overflow-x: auto; scrollbar-width: none; gap: 6px;
    padding: 4px; scroll-padding-inline: 16px;
  }
  nav::-webkit-scrollbar { display: none; }
  nav a { padding: 6px 11px; font-size: 13.5px; }
}
</style>
