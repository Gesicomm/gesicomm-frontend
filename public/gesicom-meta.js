(() => {
  const { hostname, pathname, search, origin } = window.location;
  if (!['gesicomm.com', 'www.gesicomm.com'].includes(hostname) || window.__gesicomMeta) return;

  const key = 'gesicom:atribucion-hotmart';
  const fields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'src', 'sck'];
  const incoming = new URLSearchParams(search);
  const attribution = new URLSearchParams();
  try {
    const saved = new URLSearchParams(sessionStorage.getItem(key) || '');
    for (const name of fields) {
      if (saved.has(name)) attribution.set(name, saved.get(name));
    }
  } catch {}
  for (const name of fields) {
    if (incoming.has(name)) attribution.set(name, incoming.get(name));
  }
  try { sessionStorage.setItem(key, attribution.toString()); } catch {}

  const isHotmart = url => url.protocol === 'https:' && url.hostname === 'pay.hotmart.com';
  function addAttribution(url) {
    for (const [name, value] of attribution) {
      if (!url.searchParams.has(name)) url.searchParams.set(name, value);
    }
    return url;
  }

  function checkout(destination) {
    const url = new URL(destination, origin);
    return isHotmart(url) ? addAttribution(url) : destination;
  }

  function continuar(destination) {
    const url = addAttribution(new URL(destination, origin));
    return url.pathname + url.search + url.hash;
  }

  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');

  const fbq = window.fbq;
  const suscribirme = () => fbq('trackCustom', 'ClicSuscribirmeGesicom');
  window.__gesicomMeta = { checkout, continuar, suscribirme };
  fbq('init', '1465153415687489');
  fbq('track', 'PageView');
  if (pathname === '/') {
    fbq('track', 'ViewContent', { content_name: 'Gesicom', value: 47, currency: 'USD' });
  }

  window.__gcTrackMeta = (event, params, eventId) => {
    const id = eventId || window.crypto?.randomUUID?.() || 'ev-' + Date.now() + '-' + Math.random().toString(16).slice(2);
    fbq('track', event, params || {}, { eventID: id });
  };
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    const url = new URL(link.href, origin);
    if (isHotmart(url)) {
      link.href = addAttribution(url);
      suscribirme();
    } else if (attribution.size && url.origin === origin && ['/empezar', '/solicitar-prueba', '/crear-cuenta'].includes(url.pathname)) {
      link.href = addAttribution(url);
    }
  }, true);
})();
