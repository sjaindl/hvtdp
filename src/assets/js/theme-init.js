// Dark mode before the first paint (no light flash); ThemeService takes over after bootstrap.
// Loaded as a blocking classic script in <head>, so keep it small and dependency-free.
try {
  const theme = localStorage.getItem('hvtdp-theme');
  if (
    theme === 'dark' ||
    (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  ) {
    document.documentElement.classList.add('dark');
  }
} catch (error) {
  // Storage blocked (e.g. strict privacy settings): stay light, ThemeService applies the system setting.
  console.warn('Theme: saved choice not readable, using the default.', error);
}
