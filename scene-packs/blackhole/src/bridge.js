/**
 * KPanel desktop scene-pack postMessage bridge.
 */
const SOURCE_PACK = 'kpanel-scene-pack';
const SOURCE_HOST = 'kpanel-desktop';

export function postToHost(event) {
  if (window.parent !== window) {
    window.parent.postMessage(event, '*');
  }
}

export function reportReady(cameras) {
  postToHost({ source: SOURCE_PACK, type: 'ready', cameras });
}

export function reportCamera(index) {
  postToHost({ source: SOURCE_PACK, type: 'camera', index });
}

export function reportError(reason) {
  postToHost({ source: SOURCE_PACK, type: 'error', reason });
}

export function onHostCommand(handler) {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    const data = event.data;
    if (!data || data.source !== SOURCE_HOST) return;
    if (data.type === 'pause' || data.type === 'resume' || data.type === 'camera') {
      handler(data);
    }
  });
}
