import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, RefreshCw, Users, Image as ImageIcon } from 'lucide-react';
import { api } from '../../utils/api';

const FASES = { PRESENTACION: 'Presentación', EVALUACION: 'Evaluación', CONVERSION: 'Conversión', ASCENSION: 'Ascensión' };
const ESTADOS = { ACTIVE: 'Activo', PAUSED: 'Pausado', ARCHIVED: 'Archivado', DELETED: 'Eliminado', CAMPAIGN_PAUSED: 'Campaña pausada', ADSET_PAUSED: 'Conjunto pausado', WITH_ISSUES: 'Con problemas', IN_PROCESS: 'En revisión', DISAPPROVED: 'Rechazado', PENDING_REVIEW: 'En revisión' };
const NIVEL = { campaign: 'la campaña', adset: 'el conjunto', ad: 'el anuncio' };
const PARAMETROS_URL = 'utm_source=meta&utm_campaign={{campaign.id}}&utm_content={{adset.id}}&utm_term={{ad.id}}';

const numero = new Intl.NumberFormat('es-PY', { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat('es-PY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// El más rentable primero: ganancia real si hay entregas; si no, el menor costo
// por compra según Meta. Lo que no tiene datos queda al final.
function ordenarConjuntos(lista) {
  const hayReales = lista.some(c => c.reales?.entregados > 0);
  return [...lista].sort((a, b) => {
    if (hayReales) return (b.reales?.ganancia ?? -Infinity) - (a.reales?.ganancia ?? -Infinity);
    return (a.meta.costo_por_compra ?? Infinity) - (b.meta.costo_por_compra ?? Infinity);
  });
}
const ordenarAnuncios = lista => [...lista].sort((a, b) => (a.meta.costo_por_compra ?? Infinity) - (b.meta.costo_por_compra ?? Infinity));

function publicoTexto(p) {
  if (!p) return [];
  if (p.abierto) return ['Abierto', p.ubicacion].filter(Boolean);
  return [p.sexo, p.edad && `${p.edad} años`, ...p.audiencias, ...p.intereses, p.ubicacion,
    ...p.excluidas.map(nombre => `Excluye: ${nombre}`)].filter(Boolean);
}

function Estado({ estado }) {
  const clase = estado === 'ACTIVE' ? 'badge-active' : estado === 'PAUSED' ? 'badge-paused' : 'badge-archived';
  return <span className={`badge ${clase}`}>{ESTADOS[estado] || estado}</span>;
}

function Cifra({ etiqueta, valor, destacada = false }) {
  return (
    <div className={`ads-detalle-cifra${destacada ? ' ads-detalle-cifra--destacada' : ''}`}>
      <span>{etiqueta}</span>
      <strong className="tabular-nums">{valor}</strong>
    </div>
  );
}

function BloqueVentas({ meta, reales, money, sinAnuncio = false }) {
  const cpv = valor => (valor == null ? '—' : money.format(valor));
  return (
    <div className="ads-detalle-ventas">
      <div className="ads-detalle-fuente">
        <h4>Según Meta</h4>
        <div className="ads-detalle-cifras">
          <Cifra etiqueta="Gasto" valor={money.format(meta.gasto)} />
          <Cifra etiqueta="Compras" valor={numero.format(meta.compras)} destacada />
          <Cifra etiqueta="Costo por compra" valor={cpv(meta.costo_por_compra)} destacada />
          <Cifra etiqueta="ROAS" valor={meta.roas == null ? '—' : `${decimal.format(meta.roas)}x`} />
        </div>
      </div>
      <div className="ads-detalle-fuente ads-detalle-fuente--real">
        <h4>Reales de Gesicom</h4>
        {reales ? (
          <div className="ads-detalle-cifras">
            <Cifra etiqueta="Leads" valor={numero.format(reales.leads || 0)} />
            <Cifra etiqueta="Pedidos" valor={`${numero.format(reales.pedidos)}${reales.cancelados ? ` · ${numero.format(reales.cancelados)} caídos` : ''}`} />
            <Cifra etiqueta="Confirmados" valor={numero.format(reales.confirmados || 0)} />
            <Cifra etiqueta="Entregados" valor={numero.format(reales.entregados)} destacada />
            <Cifra etiqueta="Costo por venta" valor={cpv(reales.costo_por_venta)} destacada />
            <Cifra etiqueta="Facturación" valor={money.format(reales.facturacion)} />
            <Cifra etiqueta="Ganancia" valor={money.format(reales.ganancia)} />
          </div>
        ) : (
          <p className="ads-detalle-nota">{sinAnuncio ? 'Para ver ventas reales por anuncio, los links tienen que llevar utm_term={{ad.id}}.' : 'Sin datos.'}</p>
        )}
      </div>
    </div>
  );
}

export default function CampanaDetalleMeta({ storeId, adAccountId, campaignId, dates, currency, canManage, onBack, onStatusChanged }) {
  const [detalle, setDetalle] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [aCambiar, setACambiar] = useState(null);
  const [cambiando, setCambiando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const pedido = useRef(0);
  const confirmRef = useRef(null);
  const tituloRef = useRef(null);
  const money = new Intl.NumberFormat('es-PY', { style: 'currency', currency: /^[A-Z]{3}$/.test(detalle?.currency || currency) ? (detalle?.currency || currency) : 'PYG' });

  const cargar = useCallback(async () => {
    const id = ++pedido.current;
    setCargando(true);
    setError(null);
    try {
      const data = await api.post('/api/meta/campaign-detail', {
        store_id: storeId, ad_account_id: adAccountId, campaign_id: campaignId,
        date_start: dates.start || undefined, date_end: dates.end || undefined,
      });
      if (id === pedido.current) setDetalle(data);
    } catch (err) {
      if (id === pedido.current) setError(err.message || 'No se pudo cargar el detalle de la campaña.');
    } finally {
      if (id === pedido.current) setCargando(false);
    }
  }, [storeId, adAccountId, campaignId, dates.start, dates.end]);

  useEffect(() => { cargar(); return () => { pedido.current++; }; }, [cargar]);
  useEffect(() => { tituloRef.current?.focus(); }, []);
  useEffect(() => { if (aCambiar) confirmRef.current?.focus(); }, [aCambiar]);

  const cambiarEstado = async () => {
    if (!aCambiar) return;
    const { nivel, id, nombre, estado } = aCambiar;
    const siguiente = estado === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setCambiando(true);
    setMensaje(null);
    try {
      await api.post('/api/meta/campaign-status', { store_id: storeId, ad_account_id: adAccountId, nivel, objeto_id: id, status: siguiente });
      setMensaje({ tipo: 'success', texto: `“${nombre}” quedó ${siguiente === 'PAUSED' ? 'apagado' : 'prendido'} en Meta.` });
      if (nivel === 'campaign') onStatusChanged?.(id, siguiente);
      await cargar();
    } catch (err) {
      setMensaje({ tipo: 'error', texto: err.message || 'Meta no pudo cambiar el estado.' });
    } finally {
      setCambiando(false);
      setACambiar(null);
    }
  };

  const botonEstado = (nivel, obj) => canManage && ['ACTIVE', 'PAUSED'].includes(obj.estado_editable) && (
    <button type="button" className="ads-meta-status-button" disabled={cambiando}
      onClick={() => { setMensaje(null); setACambiar({ nivel, id: obj.id, nombre: obj.nombre, estado: obj.estado_editable }); }}>
      {obj.estado_editable === 'ACTIVE' ? 'Apagar' : 'Prender'}
    </button>
  );

  const c = detalle?.campana;
  const sinEtiquetas = c && c.reales.pedidos === 0 && !c.reales.leads;

  return (
    <section className="ads-meta-results ads-detalle" aria-labelledby="ads-detalle-titulo" aria-busy={cargando}>
      <div className="ads-detalle-barra">
        <button type="button" className="btn-secondary" onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /> Volver a campañas</button>
        <button type="button" className="btn-secondary" onClick={cargar} disabled={cargando || cambiando}><RefreshCw size={16} aria-hidden="true" /> Actualizar</button>
      </div>

      <h2 id="ads-detalle-titulo" ref={tituloRef} tabIndex={-1}>{c?.nombre || 'Detalle de la campaña'}</h2>

      {error && <p className="ads-meta-feedback error" role="alert">{error}</p>}
      {mensaje && <p className={`ads-meta-feedback ${mensaje.tipo}`} role={mensaje.tipo === 'error' ? 'alert' : 'status'}>{mensaje.texto}</p>}
      {aCambiar && (
        <div ref={confirmRef} tabIndex={-1} className="ads-meta-confirm" role="region" aria-labelledby="ads-detalle-confirmar">
          <h3 id="ads-detalle-confirmar">{aCambiar.estado === 'ACTIVE' ? 'Apagar' : 'Prender'} {NIVEL[aCambiar.nivel]} en Meta</h3>
          <p>{aCambiar.nombre}. {aCambiar.estado === 'ACTIVE' ? 'Deja de publicarse hasta que lo vuelvas a prender.' : 'Meta puede volver a publicarlo y gastar presupuesto.'}</p>
          <div className="ads-meta-confirm-actions">
            <button type="button" className="btn-secondary" onClick={() => setACambiar(null)} disabled={cambiando}>Cancelar</button>
            <button type="button" className="btn-primary" onClick={cambiarEstado} disabled={cambiando}>{cambiando ? 'Guardando…' : `Sí, ${aCambiar.estado === 'ACTIVE' ? 'apagar' : 'prender'}`}</button>
          </div>
        </div>
      )}

      {cargando && !detalle && (
        <div className="ads-detalle-cargando" role="status">
          <div className="skeleton-row" style={{ width: '70%' }} />
          <div className="skeleton-row" style={{ width: '100%' }} />
          <div className="skeleton-row" style={{ width: '90%' }} />
          <span className="visually-hidden">Cargando la campaña…</span>
        </div>
      )}

      {c && (
        <>
          <div className="ads-detalle-campana">
            <div className="ads-detalle-estado"><Estado estado={c.estado} />{botonEstado('campaign', c)}</div>
            <dl className="ads-detalle-ficha">
              <div><dt>Objetivo</dt><dd>{c.objetivo_texto || '—'}</dd></div>
              <div><dt>Presupuesto</dt><dd>{c.tipo_presupuesto}{c.presupuesto ? ` · ${money.format(c.presupuesto.monto)} ${c.presupuesto.tipo === 'diario' ? 'por día' : 'en total'}` : ' · por conjunto'}</dd></div>
              <div><dt>Producto</dt><dd>{c.producto || '—'}</dd></div>
              <div><dt>Canal</dt><dd>{c.canal || '—'}</dd></div>
              <div><dt>Fase de venta</dt><dd>{FASES[c.fase] || '—'}</dd></div>
            </dl>
            {!c.producto && <p className="ads-detalle-nota">Producto, canal y fase salen del nombre de la campaña cuando sigue el formato «ID | Producto | Canal | Fase | ABO/CBO» de la vista manual.</p>}
            <BloqueVentas meta={c.meta} reales={c.reales} money={money} />
          </div>

          {sinEtiquetas && (
            <div className="ads-detalle-aviso">
              <p><strong>No hay pedidos de Gesicom con el origen de esta campaña.</strong> Para que las ventas reales aparezcan por conjunto y anuncio, cargá esto en <em>Parámetros de URL</em> de cada anuncio en Meta:</p>
              <code>{PARAMETROS_URL}</code>
              <p>Las ventas por WhatsApp se atribuyen automáticamente cuando el mensaje trae la referencia del anuncio.</p>
            </div>
          )}

          <h3 className="ads-detalle-subtitulo">Conjuntos de anuncios <span>({detalle.conjuntos.length}) · del más rentable al menos rentable</span></h3>
          {detalle.conjuntos.length === 0 && <p className="ads-detalle-nota">Esta campaña no tiene conjuntos de anuncios.</p>}
          <ol className="ads-detalle-conjuntos">
            {ordenarConjuntos(detalle.conjuntos).map(conjunto => (
              <li key={conjunto.id} className="ads-detalle-conjunto">
                <div className="ads-detalle-conjunto-cabecera">
                  <div>
                    <h4>{conjunto.nombre}</h4>
                    <div className="ads-detalle-estado"><Estado estado={conjunto.estado} />{botonEstado('adset', conjunto)}</div>
                  </div>
                  {conjunto.presupuesto && <p className="ads-detalle-presupuesto">{money.format(conjunto.presupuesto.monto)} {conjunto.presupuesto.tipo === 'diario' ? 'por día' : 'en total'}</p>}
                </div>
                <p className="ads-detalle-publico"><Users size={16} aria-hidden="true" /> <span className="visually-hidden">Público: </span>
                  {publicoTexto(conjunto.publico).map(t => <span key={t} className="ads-detalle-chip">{t}</span>)}
                </p>
                <BloqueVentas meta={conjunto.meta} reales={conjunto.reales} money={money} />
                <h5 className="ads-detalle-subtitulo-chico">Anuncios ({conjunto.anuncios.length})</h5>
                <ul className="ads-detalle-anuncios">
                  {ordenarAnuncios(conjunto.anuncios).map(anuncio => (
                    <li key={anuncio.id} className="ads-detalle-anuncio">
                      <div className="ads-detalle-anuncio-cabecera">
                        {anuncio.miniatura
                          ? <img src={anuncio.miniatura} alt="" loading="lazy" referrerPolicy="no-referrer" className="ads-detalle-miniatura" />
                          : <span className="ads-detalle-miniatura ads-detalle-miniatura--vacia" aria-hidden="true"><ImageIcon size={20} /></span>}
                        <div>
                          <strong>{anuncio.nombre}</strong>
                          <div className="ads-detalle-estado"><Estado estado={anuncio.estado} />{botonEstado('ad', anuncio)}</div>
                        </div>
                      </div>
                      <BloqueVentas meta={anuncio.meta} reales={anuncio.reales} money={money} sinAnuncio={!detalle.ventas_por_anuncio} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>

          {detalle.sin_conjunto && (
            <p className="ads-detalle-nota">{numero.format(detalle.sin_conjunto.pedidos)} pedido(s) y {numero.format(detalle.sin_conjunto.leads || 0)} lead(s) de esta campaña llegaron sin un conjunto identificado. Cuentan en el total de la campaña.</p>
          )}
        </>
      )}
    </section>
  );
}
