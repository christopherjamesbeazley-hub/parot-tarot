const section = document.querySelector('#deck-editions');
const endpoint = '/.netlify/functions/editions';

async function showEditions() {
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error('Edition list unavailable');
  const editions = await response.json();
  const collectorId = 'parot-collectors-edition';
  const collector = editions.find(edition => edition.id === collectorId);
  const formatPrice = cents => new Intl.NumberFormat('en-IE', {style:'currency', currency:'EUR'}).format(cents / 100);
  if (document.querySelector('#collector-product')) {
    if (collector) {
      document.querySelector('#edition-price').textContent = 'Digital edition · ' + formatPrice(collector.cents);
      const buy = document.createElement('a');
      buy.className = 'btn';
      buy.href = 'https://payzip.netlify.app/api/checkout?provider=stripe&product=' + collectorId;
      buy.textContent = 'Purchase and download';
      document.querySelector('#edition-sale').replaceChildren(buy);
    }
    return;
  }
  if (collector) section.querySelector('.edition-shelf a span').textContent = 'Collector’s Edition · ' + formatPrice(collector.cents);
  for (const edition of editions.filter(item => item.id !== collectorId)) {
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
    const slot = section.querySelector('.edition-soon');
    if (slot) slot.replaceWith(details);
    else section.querySelector('.edition-shelf').append(details);
  }
}
showEditions().catch(() => {
  const message = document.createElement('p');
  message.textContent = 'Special editions are temporarily unavailable.';
  (section || document.querySelector('#edition-sale')).append(message);
});
