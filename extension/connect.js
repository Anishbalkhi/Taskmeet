// Runs on the MeetTask website only. Tells the extension who is signed in, and passes a finished
// meeting transcript to the page when its Meetings screen says it is ready.
(() => {
  // The extension opens MeetTask with the workspace the meeting's tasks should go to.
  // This runs before the site's own code, so the site starts in that workspace.
  try {
    const params = new URLSearchParams(location.search);
    const wanted = params.get('workspace') || '';
    // Only on the page the extension itself opens, and the rest of the address is left as it was
    if (location.pathname === '/dashboard/meetings' && /^[a-f0-9]{24}$/.test(wanted)) {
      localStorage.setItem('selectedWorkspaceId', wanted);
      params.delete('workspace');
      const rest = params.toString();
      history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
    }
  } catch {
    // storage blocked: the site keeps the workspace it had
  }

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
