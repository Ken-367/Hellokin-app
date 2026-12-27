(() => {
  const css = document.createElement('style');
  css.textContent = `
  #hkChatConversationView:not([hidden]){position:fixed;left:0;right:0;top:0;height:100dvh;z-index:200;display:flex;flex-direction:column;background:var(--surface);margin:0;padding:0;box-sizing:border-box}
  #hkChatConversationView>*{flex:none}
  #hkChatConversationView>#hkChatMessages{flex:1;min-height:0;max-height:none;overflow-y:auto;padding:12px}
  #hkChatMessageForm{display:flex;align-items:flex-end;gap:8px;padding:8px;margin:0}
  #hkChatMessageInput{flex:1;min-width:0;border-radius:24px;padding:12px 16px;resize:none;max-height:120px}
  #hkChatSendButton{flex:none;min-width:56px;height:48px;border:0;border-radius:24px;background:#f59e0b;color:#201810;font-weight:700}
  `;
  document.head.appendChild(css);
  const view = document.getElementById('hkChatConversationView');
  const vv = window.visualViewport;
  if (!view || !vv) return;
  const fit = () => {
    view.style.height = vv.height + 'px';
    view.style.top = vv.offsetTop + 'px';
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
})();
