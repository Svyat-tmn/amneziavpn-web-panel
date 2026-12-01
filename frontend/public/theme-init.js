try {
  const theme = localStorage.getItem('amnezia-theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
} catch {
  // System preference still applies if browser storage is unavailable.
}
