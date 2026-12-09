const connectState = document.getElementById('connectState');
const micState = document.getElementById('micState');

const showConnect = async () => {
  const { token, workspaceId } = await chrome.storage.local.get(['token', 'workspaceId']);
  if (token && workspaceId) {
    connectState.textContent = 'Connected.';
    connectState.className = 'ok';
  } else {
    connectState.textContent = token ? 'Signed in, but no workspace is picked yet.' : 'Not connected yet.';
    connectState.className = 'bad';
  }
};
showConnect();
chrome.storage.onChanged.addListener(showConnect);

const showMic = (state) => {
  micState.textContent = state === 'granted' ? 'Allowed.' : state === 'denied' ? 'Blocked. Allow it from the icon in the address bar.' : '';
  micState.className = state === 'granted' ? 'ok' : 'bad';
};
navigator.permissions.query({ name: 'microphone' }).then((status) => {
  showMic(status.state);
  status.onchange = () => showMic(status.state);
}).catch(() => {});

document.getElementById('mic').addEventListener('click', async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    showMic('granted');
  } catch {
    showMic('denied');
  }
});
