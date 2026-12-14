(() => {
  const { hostname, pathname, search, origin } = window.location;
  // La autorización llega en el fragmento antes de arrancar el router.
  if (/^\/team-ai\/?$/.test(pathname)) return;
  if (!['gesicomm.com', 'www.gesicomm.com', 'proveedores.gesicomm.com'].includes(hostname) || window.__gesicomMeta) return;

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
  const pixelId = '1465153415687489';
  const nuevoId = () => window.crypto?.randomUUID?.() || 'ev-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  const sent = new Set();

  function identificar({ correo, telefono, nombre, apellido, pais } = {}) {
    const nombres = String(nombre || '').trim().split(/\s+/);
    const em = String(correo || '').trim().toLowerCase();
    const fn = (apellido ? nombres.join(' ') : nombres.shift()).toLowerCase();
    const ln = (apellido || nombres.join(' ')).trim().toLowerCase();
    const countries = {paraguay:'py', argentina:'ar', bolivia:'bo', brasil:'br', chile:'cl',
      colombia:'co', ecuador:'ec', espana:'es', mexico:'mx', peru:'pe', uruguay:'uy'};
    const input = String(pais || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const country = /^[a-z]{2}$/.test(input) ? input : countries[input] || countries[input.split(/[,/]/)[0].trim()];
    const phone = String(telefono || '').trim();
    let ph = phone.replace(/\D/g, '');
    if (phone.startsWith('00')) ph = ph.slice(2);
    else if (country === 'py' && ph.startsWith('0')) ph = '595' + ph.slice(1);
    else if (!phone.startsWith('+') && !ph.startsWith('595')) ph = '';
    const datos = Object.fromEntries(Object.entries({ em, ph, fn, ln, country }).filter(([, value]) => value));
    if (Object.keys(datos).length) fbq('init', pixelId, datos);
  }

  async function unaVez(event, params, datos) {
    const email = String(datos.correo || '').trim().toLowerCase();
    if (!email || !window.crypto?.subtle) return;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('gesicom:' + event + ':' + email));
    const hash = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
    const id = 'gesicom-' + event.toLowerCase() + '-' + hash;
    if (sent.has(id)) return;
    try { if (localStorage.getItem(id)) return; } catch {}
    sent.add(id);
    identificar(datos);
    window.__gcTrackMeta(event, params, id);
    try { localStorage.setItem(id, '1'); } catch {}
  }

  const registrarPrueba = datos => unaVez('StartTrial', {
    content_name: 'Gesicom suscripción', content_category: 'negocio',
    content_ids: ['gesicom-suscripcion'], value: 47, currency: 'USD', predicted_ltv: 47,
  }, datos);
  const suscribirme = () => fbq('trackCustom', 'ClicSuscribirmeGesicom');
  window.__gesicomMeta = { checkout, continuar, suscribirme, identificar, unaVez, registrarPrueba, atribucion: name => attribution.get(name) };
  fbq('init', pixelId);
  fbq('track', 'PageView');
  if (pathname === '/' && hostname !== 'proveedores.gesicomm.com') {
    fbq('track', 'ViewContent', { content_name: 'Gesicom', content_category: 'negocio', content_ids: ['gesicom-suscripcion'], value: 47, currency: 'USD' });
  }

  window.__gcTrackMeta = (event, params, eventId) => {
    fbq('track', event, params || {}, { eventID: eventId || nuevoId() });
  };
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    if (!link) return;
    const url = new URL(link.href, origin);
    if (link.matches('.wa-flotante')) window.__gcTrackMeta('Contact', { content_category: 'whatsapp', pagina: location.pathname });
    if (attribution.size && url.origin === 'https://proveedores.gesicomm.com' && url.searchParams.get('registro') === '1') {
      link.href = addAttribution(url);
    } else if (isHotmart(url)) {
      link.href = addAttribution(url);
      suscribirme();
    } else if (attribution.size && url.origin === origin && ['/empezar', '/solicitar-prueba', '/crear-cuenta'].includes(url.pathname)) {
      link.href = addAttribution(url);
    }
  }, true);
})();
