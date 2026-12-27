(() => {
  const pill = [...document.querySelectorAll('span, div, button')]
    .find(el => el.textContent.trim().replace(/^[●•]\s*/, '') === 'Online');
  if (!pill) return;
  function showStatus() {
    pill.textContent = navigator.onLine ? '● Online' : '● Offline';
    pill.style.color = navigator.onLine ? '#1fa971' : '#9a9088';
  }
  window.addEventListener('online', showStatus);
  window.addEventListener('offline', showStatus);
  showStatus();
})();
