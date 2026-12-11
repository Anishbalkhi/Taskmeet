// Runs on Google Meet only. When you are in a call and MeetTask is not listening, it shows a small
// reminder so the meeting is not missed. It reads nothing from the call.
(() => {
  let card = null;
  let dismissedFor = '';

  const inCall = () => {
    if (!/^\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(location.pathname)) return false;
    if (document.querySelector('[aria-label*="Leave call" i]')) return true;
    const waiting = [...document.querySelectorAll('button')].some((b) => /^(join now|ask to join)$/i.test((b.textContent || '').trim()));
    return !waiting && Boolean(document.querySelector('[data-participant-id]'));
  };

  const hide = () => {
    card?.remove();
    card = null;
  };

  const show = (shortcut) => {
    if (card) return;
    card = document.createElement('div');
    const root = card.attachShadow({ mode: 'closed' });
    const box = document.createElement('div');
    box.setAttribute('role', 'status');
    box.style.cssText = 'position:fixed;left:16px;bottom:96px;z-index:2147483647;max-width:280px;padding:12px 14px;border-radius:14px;background:#14151c;color:#fff;font:13px/1.45 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
    const title = document.createElement('strong');
    title.textContent = 'MeetTask is not listening';
    const text = document.createElement('p');
    text.style.cssText = 'margin:4px 0 10px';
    text.textContent = `To take notes of this meeting, click the MeetTask icon in the toolbar${shortcut ? ` or press ${shortcut}` : ''}.`;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Not this meeting';
    close.style.cssText = 'font:inherit;font-weight:600;padding:6px 12px;border-radius:99px;border:0;background:#fff;color:#14151c;cursor:pointer';
    close.addEventListener('click', () => {
      dismissedFor = location.pathname;
      hide();
    });
    box.append(title, text, close);
    root.append(box);
    document.documentElement.append(card);
  };

  const check = async () => {
    if (!inCall() || dismissedFor === location.pathname) return hide();
    let answer = null;
    try {
      answer = await chrome.runtime.sendMessage({ target: 'background', type: 'meet-joined' });
    } catch {
      return hide();   // the extension was reloaded: this page needs a refresh to talk to it again
    }
    if (answer?.connected && !answer.listening) show(String(answer.shortcut || '').slice(0, 30));
    else hide();
    return undefined;
  };

  setInterval(check, 3000);
})();
