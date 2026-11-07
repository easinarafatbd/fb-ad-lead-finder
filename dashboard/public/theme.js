// Light or dark before the page draws (no flash). A separate file because the page doesn't allow inline scripts.
// Light is the default (the lavender design); the visitor's own choice — the sun/moon button — wins.
try {
  if (localStorage.getItem('fblf_theme') === 'dark') document.documentElement.classList.add('dark');
} catch {
  /* storage blocked: light */
}
