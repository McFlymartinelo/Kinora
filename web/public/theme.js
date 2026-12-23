// Chargé avant les styles : la page s'affiche tout de suite dans le bon thème.
try {
  const theme = localStorage.getItem('kinora-theme');
  if (theme) document.documentElement.dataset.theme = theme;
} catch {}
