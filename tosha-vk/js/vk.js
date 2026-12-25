(() => {
  'use strict';
  const bridge = window.vkBridge;
  if (!bridge || !bridge.isEmbedded()) return;

  // VK can hide a WebView before the engine finishes booting.
  let hidden = false;
  function sync() {
    if (typeof G === 'undefined' || !G.stage) return;
    if (hidden) G.pause(true, 'vk');
    else if (G._pauseReasons.has('vk')) G.resume('vk');
  }
  bridge.subscribe(({detail}) => {
    if (detail?.type !== 'VKWebAppViewHide' && detail?.type !== 'VKWebAppViewRestore') return;
    hidden = detail.type === 'VKWebAppViewHide';
    sync();
  });
  document.addEventListener('DOMContentLoaded', sync, {once:true});
  bridge.send('VKWebAppInit').catch(() => console.warn('VK did not acknowledge the game launch.'));
})();
