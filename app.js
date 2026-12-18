// Interactions communes : la navigation mobile reste native via <details>.
document.addEventListener('click', (event) => {
  const openMenus = document.querySelectorAll('.mobile-menu[open]');
  if (!openMenus.length) return;
  if (![...openMenus].some(menu => menu.contains(event.target))) openMenus.forEach(menu => menu.open = false);
});
