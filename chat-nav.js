(() => {
  const chat = document.getElementById('chatPage');
  const nav = document.querySelector('.bottom-nav');
  if (!chat || !nav) return;
  const update = () => {
    nav.style.display = chat.getClientRects().length ? 'none' : '';
  };
  new MutationObserver(update).observe(chat, { attributes: true });
  update();
})();
