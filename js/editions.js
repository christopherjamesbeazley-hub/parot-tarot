const section = document.querySelector('#deck-editions');
const endpoint = '/.netlify/functions/editions';

async function showEditions() {
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error('Edition list unavailable');
  for (const edition of await response.json()) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = edition.name;
    const preview = document.createElement('img');
    preview.src = edition.preview;
    preview.alt = edition.name + ' preview';
    preview.loading = 'lazy';
    preview.width = 180;
    const link = document.createElement('a');
    link.className = 'btn';
    link.textContent = 'Buy and download · ' + new Intl.NumberFormat('en', {style:'currency', currency:'EUR'}).format(edition.cents / 100);
    link.href = 'https://payzip.netlify.app/api/checkout?provider=stripe&product=' + encodeURIComponent(edition.id);
    details.append(summary, preview, link);
    section.append(details);
  }
}
showEditions().catch(() => {
  const message = document.createElement('p');
  message.textContent = 'Special editions are temporarily unavailable.';
  section.append(message);
});
