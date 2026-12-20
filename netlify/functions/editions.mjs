// PAYZIP_EDITIONS is a JSON array of { id, name, cents, preview, objectPath }.
const json = (value, status = 200) => Response.json(value, {status, headers: {'Cache-Control':'no-store'}});
export default async function editions(request) {
  if (request.method !== 'GET') return json({error:'GET only'}, 405);
  try {
    const editions = JSON.parse(process.env.PAYZIP_EDITIONS || '[]');
    const params = new URL(request.url).searchParams;
    if (!params.has('session_id')) {
      return json(editions.map(({id, name, cents, preview}) => ({id, name, cents, preview})));
    }
    const session = params.get('session_id');
    if (!/^cs_live_[A-Za-z0-9]+$/.test(session)) return json({error:'A live checkout reference is required.'}, 400);
    const status = await fetch('https://payzip.netlify.app/api/status?session_id=' + session, {cache:'no-store'});
    if (!status.ok) return json({error:'Payment lookup unavailable. Retry this page.'}, 503);
    const payment = await status.json();
    const edition = editions.find(item => item.id === payment.productId);
    if (!edition || payment.state !== 'paid' || payment.tarotSession?.payment_status !== 'paid' ||
        payment.tarotSession?.id !== session || payment.currency !== 'EUR' || payment.amount !== edition.cents || !(edition.cents > 0)) {
      return json({error:'Payment for this edition is not confirmed. Retry this page after payment clears.'}, 403);
    }
    const objectPath = edition.objectPath.split('/').map(encodeURIComponent).join('/');
    const storage = new URL('/storage/v1/', process.env.EDITION_STORAGE_URL);
    const signer = new URL('object/sign/' + objectPath, storage);
    const key = process.env.EDITION_STORAGE_KEY;
    const signed = await fetch(signer, {
      method:'POST', headers:{apikey:key, Authorization:'Bearer ' + key, 'Content-Type':'application/json'},
      body:JSON.stringify({expiresIn:300})
    });
    if (!signed.ok) return json({error:'Download unavailable. Retry with the same order.'}, 503);
    const {signedURL} = await signed.json();
    if (typeof signedURL !== 'string' || !signedURL.startsWith('/object/sign/')) throw Error('Invalid storage response');
    const download = new URL(signedURL.slice(1), storage);
    download.searchParams.set('download', 'parrot-tarot-edition.zip');
    return new Response(null, {status:303, headers:{Location:download.href, 'Cache-Control':'private, no-store', 'Referrer-Policy':'no-referrer'}});
  } catch {
    return json({error:'Edition service unavailable. Retry with the same order.'}, 503);
  }
}
