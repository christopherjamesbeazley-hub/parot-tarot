const session = new URLSearchParams(location.search).get('session_id');
const note = document.querySelector('#download-note');
if (/^cs_live_[A-Za-z0-9]+$/.test(session || '')) {
  const download = document.querySelector('#download');
  download.href = '/.netlify/functions/editions?session_id=' + encodeURIComponent(session);
  download.hidden = false;
  note.textContent = 'Download your deck here. If your payment is still processing, return to this page and try again.';
} else {
  note.textContent = 'Open the return page from your edition checkout to download your deck.';
}
