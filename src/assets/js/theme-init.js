// Dark mode before the first paint (no light flash); ThemeService takes over after bootstrap.
// Loaded as a blocking classic script in <head>, so keep it small and dependency-free.
(() => {
  let theme = null;
  try {
    theme = localStorage.getItem('hvtdp-theme');
  } catch (error) {
    // Storage blocked (e.g. strict privacy settings): follow the system setting.
    console.warn('Theme: saved choice not readable, using the system setting.', error);
  }
  const dark =
    theme === 'dark' ||
    (theme !== 'light' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  if (dark) {
    document.documentElement.classList.add('dark');
    // Same colors as ThemeService.
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#141a3f');
  }
})();
