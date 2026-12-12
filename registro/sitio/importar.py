"""Trae el sitio público de Gesicom (8 páginas) a registro/web/.

Uso, desde la raíz del repo:
    python3 registro/sitio/importar.py <carpeta-del-sitio>

<carpeta-del-sitio> es la carpeta "site-saas-01" donde se escribe y se revisa el
sitio (index.html, fisicos.html, ..., img/). Este script no cambia ningún texto:
solo lo adapta para servirlo desde gesicomm.com.

- Las páginas quedan en registro/web/ (index.html pasa a inicio.html).
- Las imágenes van a public/brand/sitio/ con un código en el nombre, para que
  el navegador no muestre una versión vieja después de cambiarlas.
- Los enlaces "pagina.html" pasan a "/pagina".
- Los botones de prueba apuntan a https://gesicomm.com/solicitar-prueba.
- Se agrega el Pixel de Meta y la medición de clics en "Probalo 3 días gratis".
- Las fotos del carrusel "¿Qué vendés?" se cambian por un fondo de la marca
  hasta que lleguen las fotos reales (pendiente del encargo).
"""
import hashlib
import re
import shutil
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
WEB = REPO / 'registro' / 'web'
IMAGENES = REPO / 'public' / 'brand' / 'sitio'
PAGINAS = {'index.html': 'inicio.html', 'fisicos.html': 'fisicos.html', 'digitales.html': 'digitales.html',
           'servicios.html': 'servicios.html', 'ia.html': 'ia.html', 'precios.html': 'precios.html',
           'ayuda.html': 'ayuda.html', 'sobre.html': 'sobre.html'}
RUTAS = {'index': '/', 'fisicos': '/fisicos', 'digitales': '/digitales', 'servicios': '/servicios', 'ia': '/ia',
         'precios': '/precios', 'ayuda': '/ayuda', 'sobre': '/sobre'}
PRUEBA = '/empezar'  # elige: negocio (prueba de 3 días) o proveedor
WHATSAPP = 'https://wa.me/595981722333'  # 0981 722 333

# Botón flotante de WhatsApp, en todas las páginas del sitio y en /empezar.
BOTON_WA = '<a class="wa-flotante" href="https://wa.me/595981722333" target="_blank" rel="noopener" aria-label="Escribinos por WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/></svg></a>\n'
BOTON_WA_CSS = '.wa-flotante{position:fixed;right:max(18px,env(safe-area-inset-right));bottom:max(18px,env(safe-area-inset-bottom));z-index:55;display:grid;place-items:center;width:60px;height:60px;border-radius:50%;background:#25D366;box-shadow:0 10px 28px rgb(0 0 0 / .35);transition:transform .2s ease}.wa-flotante:hover{transform:scale(1.07)}.wa-flotante:focus-visible{outline:3px solid #76E4FF;outline-offset:3px}.wa-flotante svg{width:32px;height:32px}body::after{content:"";display:block;height:88px}@media (prefers-reduced-motion:reduce){.wa-flotante{transition:none}.wa-flotante:hover{transform:none}}'
# Las mismas políticas que enlazaba la portada anterior (páginas ya publicadas de la app).
LEGALES = ('<nav class="rodape__legal" aria-label="Políticas">'
           '<a href="https://gesicomm.com/privacy">Política de privacidad</a>'
           '<a href="https://gesicomm.com/terms">Términos y condiciones</a>'
           '<a href="https://gesicomm.com/cookies">Política de cookies</a>'
           '<a href="https://gesicomm.com/data-deletion">Eliminación de datos</a></nav>')
LEGALES_CSS = ('.rodape__legal{display:flex;flex-wrap:wrap;gap:var(--esp-2) var(--esp-5);margin-top:var(--esp-4);font-size:.875rem}'
               '.rodape__legal a{color:var(--cor-texto-suave);min-height:44px;display:inline-flex;align-items:center}'
               '.rodape__legal a:hover{color:var(--cor-texto)}')

PIXEL = """<script id="gc-meta-pixel">
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];
var cargar=function(){t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)};
var hecho=0,ya=function(){if(hecho)return;hecho=1;cargar()};
['pointerdown','keydown','scroll','touchstart'].forEach(function(x){f.addEventListener(x,ya,{once:true,passive:true})});
var listo=function(){setTimeout(ya,4000)};
b.readyState==='complete'?listo():f.addEventListener('load',listo,{once:true})}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','3636737413142726');
fbq('track','PageView');
window.__gcTrackMeta=function(evento,params,eventId){try{if(typeof window.fbq!=='function')return;var id=eventId||(typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'ev-'+Date.now()+'-'+Math.random().toString(16).slice(2));window.fbq('track',evento,params||{},{eventID:id});}catch{}};
</script>
"""
NOSCRIPT = ('<noscript><img height="1" width="1" style="display:none" alt="" '
            'src="https://www.facebook.com/tr?id=3636737413142726&amp;ev=PageView&amp;noscript=1"></noscript>\n')
# Si la persona eligió "Anual", el botón de prueba lleva ?billing=annual (lo usa /solicitar-prueba).
# Cuántas visitas tocan el botón de prueba, y desde qué página. No es un evento estándar:
# no cambia cómo optimizan las campañas. "Lead" se sigue enviando en /solicitar-prueba.
MEDICION = """<script id="gc-medicion-prueba">
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('[data-demo]');if(!a)return;if(document.querySelector('[data-plan="ano"][aria-pressed="true"]')){var u=new URL(a.href,location.href);u.searchParams.set('billing','annual');a.href=u.href;}try{window.fbq&&window.fbq('trackCustom','ClicPrueba',{pagina:location.pathname,ubicacion:a.getAttribute('data-campo')||''});}catch(_){}});
</script>
"""
FONDO_CASO = ('.card-caso__fondo{width:100%;aspect-ratio:4/3;border-radius:var(--raio);display:grid;place-items:center;'
              'background:radial-gradient(circle at 30% 20%,rgba(118,228,255,.16),transparent 60%),'
              'radial-gradient(rgba(249,246,243,.10) 1px,transparent 1.6px) 0 0/14px 14px,#0e0a47}'
              '.card-caso__fondo img{width:22%!important;height:auto!important;aspect-ratio:auto!important;border-radius:0!important;opacity:.85}')


# Reglas del encargo: el titular y el botón del hero se ven al instante, y ninguna
# animación pasa de 400 ms.
AJUSTES = (':root{--dur-entrada:400ms;--dur-lenta:400ms;--dur-barra:.4s}'
           '.js .hero :is([data-entrada],[data-entrada-grupo]>*):not(.hero__visual){opacity:1;filter:none;transform:none;transition:none}'
           '.cc__fio i,.cc__barra i,.cx__barras i,.cx__mov,.ig__luz,.cabecalho,.cabecalho>.container,.cabecalho__barra,'
           '.js .grafico__antes,.js .grafico__depois,.ventana{transition-duration:.4s}')


def con_codigo(origen):
    codigo = hashlib.sha256(origen.read_bytes()).hexdigest()[:12]
    return f'{origen.stem}.{codigo}{origen.suffix}'


def main(carpeta):
    carpeta = Path(carpeta).resolve()
    fuentes = {nombre: (carpeta / nombre).read_text() for nombre in PAGINAS}

    usadas = set()
    for texto in fuentes.values():
        usadas |= set(re.findall(r'img/([\w.-]+\.(?:webp|png|jpg|avif))', texto))
    usadas = {u for u in usadas if not u.startswith('caso-')} | {'gesicom-simbolo.webp'}
    IMAGENES.mkdir(parents=True, exist_ok=True)
    nombres = {}
    for nombre in sorted(usadas):
        destino = con_codigo(carpeta / 'img' / nombre)
        shutil.copyfile(carpeta / 'img' / nombre, IMAGENES / destino)
        nombres[nombre] = '/brand/sitio/' + destino

    for origen, destino in PAGINAS.items():
        texto = fuentes[origen]
        simbolo = nombres['gesicom-simbolo.webp']
        texto, cambios = re.subn(r'<img src="img/caso-\d\.webp"[^>]*>',
                                 f'<div class="card-caso__fondo" aria-hidden="true"><img src="{simbolo}" width="256" height="256" alt="" loading="lazy"></div>',
                                 texto)
        if cambios:
            texto = texto.replace('</style>\n</head>', FONDO_CASO + '\n</style>\n</head>', 1)
        texto = texto.replace('</style>\n</head>', AJUSTES + '\n</style>\n</head>', 1)
        assert AJUSTES in texto, origen
        texto = re.sub(r'<!--.*?-->', '', texto, flags=re.S)  # notas internas del borrador: no van al aire
        texto = re.sub(r'img/([\w.-]+\.(?:webp|png|jpg|avif))', lambda m: nombres[m.group(1)], texto)

        def ruta(m):
            pagina, ancla = m.group(1), m.group(2) or ''
            base = RUTAS[pagina]
            return f'href="{base}{ancla}"' if not (base == '/' and ancla) else f'href="/{ancla}"'
        texto = re.sub(r'href="(index|fisicos|digitales|servicios|ia|precios|ayuda|sobre)\.html(#[\w-]+)?"', ruta, texto)

        # el script del borrador copia este link a cada botón [data-demo] (y abre afuera si es absoluto)
        texto, n = re.subn(r"demonstracao: '[^']*'", f"demonstracao: '{PRUEBA}'", texto)
        assert n == 1, origen
        texto, botones = re.subn(r'href="#"(\s+data-demo)', f'href="{PRUEBA}"\\1', texto)
        assert botones >= 4, (origen, botones)
        # Lo que queda en "#" son los botones de WhatsApp ("Escribinos").
        texto, wa = re.subn(r'href="#"', f'href="{WHATSAPP}" target="_blank" rel="noopener"', texto)
        assert wa >= 1, origen
        texto, legal = re.subn(r'(<p class="rodape__base"[^>]*>.*?</p>)', LEGALES + r'\n\1', texto, count=1, flags=re.S)
        assert legal == 1, origen
        texto = texto.replace('</style>\n</head>', LEGALES_CSS + '\n</style>\n</head>', 1)
        assert 'Probalo 3 días gratis' in texto
        texto = texto.replace('</head>', PIXEL + '</head>', 1)
        texto = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + '\n' + NOSCRIPT, texto, count=1)
        texto = texto.replace('</body>', MEDICION + '</body>', 1)
        texto = texto.replace('</body>', BOTON_WA + '</body>', 1)
        texto = re.sub(r'\s*<link rel="preconnect" href="https://fonts\.(googleapis|gstatic)\.com"( crossorigin)?>', '', texto)
        texto, nf = re.subn(r'<link href="https://fonts\.googleapis\.com/css2\?[^"]+" rel="stylesheet">', lambda m: FUENTES_SITIO, texto)
        assert nf == 1, (origen, 'fuentes', nf)
        texto, nh = re.subn(r'(<img src="/brand/sitio/hero-ondas-desktop\.[0-9a-f]+\.webp")', r'\1 fetchpriority="high"', texto)
        if nh:
            movil = re.search(r'srcset="(/brand/sitio/hero-ondas-mobile\.[0-9a-f]+\.webp)"', texto).group(1)
            escritorio = re.search(r'src="(/brand/sitio/hero-ondas-desktop\.[0-9a-f]+\.webp)"', texto).group(1)
            texto = texto.replace('</head>', f'<link rel="preload" as="image" href="{movil}" media="(max-width: 767px)" fetchpriority="high"><link rel="preload" as="image" href="{escritorio}" media="(min-width: 768px)" fetchpriority="high">\n</head>', 1)
        texto = re.sub(r'<img src="(https://cdn\.shopify\.com/[^"]+)"(?![^>]*loading=)', r'<img src="\1" loading="lazy" decoding="async"', texto)
        texto = texto.replace('</head>', '<style>' + BOTON_WA_CSS + '</style>\n</head>', 1)
        assert 'wa-flotante{' in texto, origen
        assert '.html"' not in re.sub(r'https?://[^"]*', '', texto), origen
        (WEB / destino).write_text(texto)
        print(f'{destino:16} {len(texto):>7} bytes · {botones} botones de prueba')
    print('imágenes:', len(nombres), '→ public/brand/sitio/')
    vestir_registro(nombres['gesicom-logo-oscuro.webp'])


FUENTES = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500'
           '&amp;family=Instrument+Sans:wght@500;600;700&amp;family=Inter:wght@400;500;600;700&amp;display=swap">')


# Fuentes de Google sin bloquear la página y en modo "optional": el texto aparece al instante
# y la fuente no se cambia a mitad de la visita (sin saltos de diseño).
FUENTES_URL = ('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500'
               '&amp;family=Instrument+Sans:wght@500;600;700&amp;family=Inter:wght@400;500;600;700&amp;display=optional')
FUENTES_SITIO = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
                 f'<link rel="stylesheet" href="{FUENTES_URL}" media="print" onload="this.media=' + "'all'" + f'"><noscript><link rel="stylesheet" href="{FUENTES_URL}"></noscript>')


def vestir_registro(logo):
    """Le pone la piel del sitio a /solicitar-prueba y /crear-cuenta. Se puede correr varias veces."""
    piel = (Path(__file__).parent / 'piel-registro.css').read_text()
    bloque = f'<!--gc-piel-sitio-->{FUENTES}<style id="gc-piel-sitio">\n{piel}</style><!--/gc-piel-sitio-->'
    empezar = WEB / 'empezar.html'
    t = re.sub(r'/brand/sitio/gesicom-logo-oscuro\.[0-9a-f]+\.webp', logo, empezar.read_text())
    t = re.sub(r'<link rel="preconnect" href="https://fonts\.(googleapis|gstatic)\.com"( crossorigin)?>\n', '', t)
    t = re.sub(r'<link rel="preload" as="style" href="https://fonts\.googleapis\.com/[^"]+">.*?</noscript>|<link rel="preload" as="font".*?</style>',
               lambda m: FUENTES_SITIO, t, count=1, flags=re.S)
    empezar.write_text(t)
    for nombre in ('solicitar-prueba.html', 'crear-cuenta.html'):
        ruta = WEB / nombre
        texto = re.sub(r'\n*<!--gc-piel-sitio-->.*?<!--/gc-piel-sitio-->\n*', '\n', ruta.read_text(), flags=re.S)
        texto, n = re.subn(r'<a class="logo" href="/">.*?</a>',
                           f'<a class="logo" href="/"><img src="{logo}" width="640" height="161" alt="Gesicom"></a>',
                           texto, count=1, flags=re.S)
        assert n == 1, nombre
        # al final del documento, para que gane sobre los estilos propios de la página
        texto = texto.replace('</html>', bloque + '\n</html>', 1)
        assert bloque in texto, nombre
        ruta.write_text(texto)
        print(f'{nombre:22} con la piel del sitio')


if __name__ == '__main__':
    main(sys.argv[1])
