// Runs on the MeetTask website only. Tells the extension who is signed in, and passes a finished
// meeting transcript to the page when its Meetings screen says it is ready.
(() => {
  const share = () => {
    try {
      chrome.runtime.sendMessage({
        target: 'background',
        type: 'connect',
        token: localStorage.getItem('token') || '',
        workspaceId: localStorage.getItem('selectedWorkspaceId') || '',
      });
    } catch {
      // the extension was reloaded; this page needs a refresh to talk to it again
    }
  };
  share();
  window.addEventListener('load', share);
  window.addEventListener('focus', share);
  document.addEventListener('visibilitychange', share);

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin) return;
    if (event.data?.type !== 'meettask:ready') return;
    share();
    try {
      chrome.runtime.sendMessage({ target: 'background', type: 'take-handoff' }, (handoff) => {
        if (chrome.runtime.lastError || !handoff?.notes) return;
        window.postMessage({ type: 'meettask:live', title: handoff.title, notes: handoff.notes }, location.origin);
      });
    } catch {
      // extension reloaded
    }
  });
})();
