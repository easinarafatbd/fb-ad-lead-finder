// Light or dark before the page draws (no flash). A separate file because the page doesn't allow inline scripts.
// The visitor's own choice (the sun/moon button) wins; without one, the computer's light/dark setting.
try {
  var saved = localStorage.getItem('fblf_theme');
  var dark = saved ? saved === 'dark' : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch {
  /* storage blocked */
}
