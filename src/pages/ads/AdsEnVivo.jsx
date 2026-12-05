import { useState, useEffect, useRef, useCallback } from 'react';
import { Filter, ChevronLeft, ChevronRight, MessageCircle, Globe, ArrowUpRight, Link2, CircleCheck, RefreshCw } from 'lucide-react';
import Select from 'react-select';
import { api } from '../../utils/api';
import { apiOrigin } from '../../utils/apiBase';
import { verificarSesion } from '../../utils/auth';
import { selectStylesDark as selectStyles } from '../../components/reactSelectDarkStyles';
import { formatPct } from './adsShared';
import CampanaDetalleMeta from './CampanaDetalleMeta';

const metaSelectStyles = {
  ...selectStyles,
  control: (base, state) => ({ ...selectStyles.control(base, state), minHeight: 46, borderRadius: 12 }),
  option: (base, state) => ({ ...selectStyles.option(base, state), fontSize: 16 }),
  singleValue: base => ({ ...selectStyles.singleValue(base), fontSize: 16 }),
  input: base => ({ ...selectStyles.input(base), fontSize: 16 }),
  placeholder: base => ({ ...base, color: 'var(--color-fg-muted)', fontSize: 16 }),
};
const ALL_CAMPAIGNS = { value: 'ALL', label: 'Todas las campañas' };
const ALL_DATES = { start: '', end: '' };

function MetaHero({ title, children, compact = false }) {
  return (
    <section className={`ads-meta-hero${compact ? ' ads-meta-hero--compact' : ''}`} aria-labelledby="ads-meta-title">
      <div className="ads-meta-hero-copy">
        <span className="ads-meta-product"><Link2 size={17} aria-hidden="true" /> Meta Ads</span>
        <h2 id="ads-meta-title">{title}</h2>
        {children}
      </div>
      <div className="ads-meta-illustration" aria-hidden="true">
        <div className="ads-meta-orbit" />
        <img src="/brand/identidad/gesicom-avatar-transparente.png" width="1241" height="1268" alt="" decoding="async" />
      </div>
    </section>
  );
}

function connectHref(mode = 'connect') {
  const params = new URLSearchParams({ mode, redirect_to: window.location.pathname });
  return `${apiOrigin()}/api/meta/connect?${params}`;
}

function rememberPendingOAuth(pending, url = window.location.href) {
  const state = { ...window.history.state };
  if (pending) state.metaAdsPending = true;
  else delete state.metaAdsPending;
  window.history.replaceState(state, '', url);
}

export default function AdsEnVivo() {
  const [oauth] = useState(() => new URLSearchParams(window.location.search));
  const [selectedStore, setSelectedStore] = useState(null);
  const [portfolios, setPortfolios] = useState(null);
  const [businessId, setBusinessId] = useState('');
  const [busySelection, setBusySelection] = useState(false);
  const [loadingFilters, setLoadingFilters] = useState(true);
  const [connectionError, setConnectionError] = useState(oauth.get('meta_error'));
  const [retryConnection, setRetryConnection] = useState(0);

  const [adAccounts, setAdAccounts] = useState([]);
  const [selectedAdAccount, setSelectedAdAccount] = useState('');
  const [campaignOptions, setCampaignOptions] = useState(null);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [selectedCampaign, setSelectedCampaign] = useState(ALL_CAMPAIGNS);
  const [selectedStatus, setSelectedStatus] = useState('ALL');
  const [draftDates, setDraftDates] = useState(ALL_DATES);
  const [dates, setDates] = useState(ALL_DATES);

  const [campaigns, setCampaigns] = useState([]);
  const [currency, setCurrency] = useState('PYG');
  const [paging, setPaging] = useState(null);
  const [historyCursors, setHistoryCursors] = useState([]);
  const [currentCursor, setCurrentCursor] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState(null);
  const [user, setUser] = useState(null);
  const [campaignToChange, setCampaignToChange] = useState(null);
  const [changingCampaignId, setChangingCampaignId] = useState(null);
  const [changeMessage, setChangeMessage] = useState(null);
  // Campaña abierta en detalle. Estado del componente, nunca en la URL.
  const [detailCampaignId, setDetailCampaignId] = useState(null);
  const listScroll = useRef(0);
  const confirmRef = useRef(null);
  const campaignRequest = useRef(0);
  const optionsRequest = useRef(0);
  const pendingOAuth = useRef(oauth.has('meta_pending') || window.history.state?.metaAdsPending);
  const canManage = Boolean(user && (user.rol !== 'colaborador' || user.accesos?.publicidad === 'gestionar'));
  const canConnect = Boolean(user && (user.rol !== 'colaborador' || user.accesos?.configuracion === 'gestionar'));
  const money = new Intl.NumberFormat('es-PY', { style: 'currency', currency: /^[A-Z]{3}$/.test(currency) ? currency : 'PYG' });

  useEffect(() => {
    if (campaignToChange) confirmRef.current?.focus();
  }, [campaignToChange]);

  useEffect(() => {
    let active = true;
    verificarSesion().then((currentUser) => {
      if (active) setUser(currentUser);
    });
    const url = new URL(window.location.href);
    for (const key of ['meta_error', 'meta_pending', 'meta_success']) url.searchParams.delete(key);
    if (window.location.href !== url.href) rememberPendingOAuth(pendingOAuth.current, url);
    return () => {
      active = false;
      campaignRequest.current++;
      optionsRequest.current++;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadConnection = async () => {
      setLoadingFilters(true);
      try {
        if (pendingOAuth.current) {
          const pending = await api.get('/api/meta/pendiente');
          if (!active) return;
          pendingOAuth.current = false;
          if (pending.pendiente && pending.portafolios?.length) {
            setPortfolios(pending.portafolios);
            setBusinessId(pending.portafolios.length === 1 ? pending.portafolios[0].id : '');
            return;
          }
          rememberPendingOAuth(false);
          setConnectionError(pending.pendiente
            ? 'Meta no devolvió ningún portafolio. Revisá que tengas acceso al portafolio de la tienda.'
            : 'La autorización venció. Volvé a conectar Meta Ads.');
        }
        const data = await api.get('/api/meta/stores?ads=1');
        if (!active) return;
        const store = data.tiendas?.[0] || null;
        setSelectedStore(store);
        if (!store) return;

        const result = await api.post('/api/meta/filters', { store_id: store.id });
        if (!active) return;
        const accounts = (result.ad_accounts || []).filter(a => String(a.business?.id) === String(store.business_id));
        setAdAccounts(accounts);
        setSelectedAdAccount(accounts[0]?.id || '');
      } catch (err) {
        if (active) setConnectionError(err.message);
      } finally {
        if (active) setLoadingFilters(false);
      }
    };
    loadConnection();
    return () => { active = false; };
  }, [retryConnection]);

  const finishSelection = async (confirm) => {
    setBusySelection(true);
    setConnectionError(null);
    try {
      if (confirm) {
        await api.post('/api/meta/pendiente/confirmar', { business_ids: [businessId] });
      } else {
        await api.post('/api/meta/pendiente/cancelar', {});
      }
      rememberPendingOAuth(false);
      setPortfolios(null);
      setRetryConnection(value => value + 1);
    } catch (err) {
      if (err.status === 410) {
        rememberPendingOAuth(false);
        setPortfolios(null);
        setRetryConnection(value => value + 1);
      }
      setConnectionError(err.message);
    } finally {
      setBusySelection(false);
    }
  };

  const changeAccount = (id) => {
    optionsRequest.current++;
    campaignRequest.current++;
    setSelectedAdAccount(id);
    setSelectedCampaign(ALL_CAMPAIGNS);
    setCampaignOptions(null);
    setLoadingOptions(false);
    setOptionsError(false);
  };

  const loadOptions = async () => {
    if (!selectedAdAccount || campaignOptions || loadingOptions) return;
    const request = ++optionsRequest.current;
    setLoadingOptions(true);
    setOptionsError(false);
    try {
      const res = await api.post('/api/meta/campaign-list', { ad_account_id: selectedAdAccount, store_id: selectedStore.id });
      if (request === optionsRequest.current) {
        setCampaignOptions((res.campaigns || []).map(c => ({ value: c.id, label: c.name })));
      }
    } catch {
      if (request === optionsRequest.current) setOptionsError(true);
    } finally {
      if (request === optionsRequest.current) setLoadingOptions(false);
    }
  };

  const fetchCampaigns = useCallback(async (cursor = null) => {
    if (!selectedAdAccount || !selectedStore || loadingFilters) return;
    const request = ++campaignRequest.current;
    setCurrentCursor(cursor);
    setLoadingData(true);
    setDataError(null);
    try {
      const result = await api.post('/api/meta/campaigns', {
        store_id: selectedStore.id,
        ad_account_id: selectedAdAccount,
        campaign_id: selectedCampaign.value,
        status: selectedStatus,
        date_start: dates.start,
        date_end: dates.end,
        cursor,
      });
      if (request !== campaignRequest.current) return;
      setCampaigns(result.campaigns || []);
      setCurrency(result.currency || 'PYG');
      setPaging(result.paging || null);
    } catch (err) {
      if (request === campaignRequest.current) {
        setDataError(err.message || 'No se pudieron cargar las campañas de Meta.');
        setPaging(null);
      }
    } finally {
      if (request === campaignRequest.current) setLoadingData(false);
    }
  }, [selectedStore, selectedAdAccount, selectedCampaign, selectedStatus, dates, loadingFilters]);

  useEffect(() => {
    setCampaignToChange(null);
    setChangeMessage(null);
    setHistoryCursors([]);
    setCurrentCursor(null);
    fetchCampaigns();
    return () => { campaignRequest.current++; };
  }, [fetchCampaigns]);

  useEffect(() => { setDetailCampaignId(null); }, [selectedAdAccount, selectedStore]);

  const handleNextPage = () => {
    setHistoryCursors([...historyCursors, currentCursor]);
    fetchCampaigns(paging.cursors.after);
  };
  const handlePrevPage = () => {
    setHistoryCursors(historyCursors.slice(0, -1));
    fetchCampaigns(historyCursors.at(-1));
  };

  const changeCampaignStatus = async () => {
    if (!campaignToChange || !selectedStore || !selectedAdAccount) return;
    const campaign = campaignToChange;
    const nextStatus = campaign.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setChangingCampaignId(campaign.id);
    setChangeMessage(null);
    try {
      await api.post('/api/meta/campaign-status', {
        store_id: selectedStore.id,
        ad_account_id: selectedAdAccount,
        campaign_id: campaign.id,
        status: nextStatus,
      });
      setCampaigns(previous => previous
        .map(item => item.id === campaign.id ? { ...item, status: nextStatus } : item)
        .filter(item => selectedStatus === 'ALL' || item.status === selectedStatus));
      setChangeMessage({ type: 'success', text: `La campaña “${campaign.name}” quedó ${nextStatus === 'PAUSED' ? 'pausada' : 'activa'} en Meta.` });
    } catch (err) {
      setChangeMessage({ type: 'error', text: err.message || 'No se pudo cambiar la campaña en Meta.' });
    } finally {
      setChangingCampaignId(null);
      setCampaignToChange(null);
    }
  };

  const errorNotice = connectionError && <p className="ads-meta-feedback error" role="alert">{connectionError}</p>;
  if (loadingFilters) {
    return (
      <div className="ads-meta-loading" role="status">
        <div className="ads-meta-loading-indicator" aria-hidden="true" />
        <div><h2>Cargando la cuenta conectada</h2><p>Buscando las cuentas publicitarias de tu tienda.</p></div>
      </div>
    );
  }

  if (portfolios) {
    return (
      <div className="ads-meta-screen">
        <MetaHero title="Elegí el portafolio de tu tienda" compact>
          <p>Gesicom va a consultar las cuentas publicitarias del Business Manager que elijas.</p>
        </MetaHero>
        <form className="ads-meta-panel" onSubmit={event => { event.preventDefault(); if (businessId && canConnect && !busySelection) finishSelection(true); }}>
          {errorNotice}
          <fieldset className="ads-meta-portfolios" disabled={!canConnect || busySelection}>
            <legend>Portafolio empresarial</legend>
            {portfolios.map(portfolio => (
              <label key={portfolio.id}>
                <input type="radio" name="business" value={portfolio.id} checked={businessId === portfolio.id} onChange={() => setBusinessId(portfolio.id)} />
                <span><strong>{portfolio.nombre}</strong><small>ID {portfolio.id}</small></span>
              </label>
            ))}
          </fieldset>
          <div className="ads-meta-actions">
            <button className="btn-primary" type="submit" disabled={!businessId || !canConnect || busySelection}>{busySelection ? 'Procesando…' : 'Conectar portafolio'}</button>
            <button className="btn-secondary" type="button" onClick={() => finishSelection(false)} disabled={busySelection || !canConnect}>Cancelar</button>
          </div>
        </form>
      </div>
    );
  }

  if (!selectedStore) {
    return (
      <div className="ads-meta-screen">
        {errorNotice}
        <MetaHero title="Conectá Meta Ads">
          <p>Consultá inversión, resultados y compras atribuidas a tus anuncios. Al conectar, vas a elegir el portafolio empresarial de tu tienda.</p>
          <div className="ads-meta-actions">
            {canConnect && <a className="btn-primary" href={connectHref(connectionError ? 'renew' : 'connect')}>Conectar Meta Ads <ArrowUpRight size={17} aria-hidden="true" /></a>}
            {connectionError && <button className="btn-secondary" type="button" onClick={() => { setConnectionError(null); setRetryConnection(i => i + 1); }}>Reintentar</button>}
          </div>
          {user && !canConnect && <p className="ads-meta-note">Pedile a quien administra las integraciones que conecte Meta Ads.</p>}
        </MetaHero>
      </div>
    );
  }

  const storeName = selectedStore.business_name || selectedStore.nombre || 'Portafolio conectado';
  const blocked = Boolean(changingCampaignId);
  const dateChanged = draftDates.start !== dates.start || draftDates.end !== dates.end;
  return (
    <div className="ads-meta-screen">
      <MetaHero title="Métricas de Meta" compact>
        <div className="ads-meta-connection">
          <span role="status"><CircleCheck size={17} aria-hidden="true" /> <strong>{storeName}</strong></span>
          {canConnect && <a className="btn-secondary" href={connectHref(connectionError || dataError || changeMessage?.type === 'error' ? 'renew' : 'connect')}>
            {connectionError || dataError || changeMessage?.type === 'error' ? 'Renovar conexión' : 'Cambiar portafolio'}
          </a>}
        </div>
      </MetaHero>
      {errorNotice}
      {!selectedAdAccount ? (
        <section className="ads-meta-panel ads-meta-empty">
          <h2>{connectionError ? 'No pudimos cargar las cuentas de Meta' : 'Este portafolio no tiene cuentas publicitarias disponibles'}</h2>
          <p>Revisá en Meta Business que la cuenta publicitaria pertenezca a {storeName} y que tu usuario tenga acceso.</p>
          {connectionError && <button className="btn-secondary" type="button" onClick={() => { setConnectionError(null); setRetryConnection(i => i + 1); }}>Reintentar</button>}
        </section>
      ) : (
        <>
          <section className="ads-meta-panel" aria-labelledby="ads-meta-filters">
            <h2 id="ads-meta-filters">Filtros de campañas</h2>
            <div className="ads-meta-filter-grid">
              <div className="filter-group">
                <label htmlFor="meta-account">Cuenta publicitaria</label>
                <Select inputId="meta-account" styles={metaSelectStyles} isDisabled={blocked}
                  value={adAccounts.map(a => ({ value: a.id, label: a.name })).find(a => a.value === selectedAdAccount)}
                  onChange={option => changeAccount(option.value)}
                  options={adAccounts.map(a => ({ value: a.id, label: a.name }))} />
              </div>
              <div className="filter-group">
                <label htmlFor="meta-campaign">Campaña</label>
                <Select inputId="meta-campaign" styles={metaSelectStyles} value={selectedCampaign} isDisabled={blocked}
                  onChange={setSelectedCampaign} options={[ALL_CAMPAIGNS, ...(campaignOptions || [])]}
                  onMenuOpen={loadOptions} isLoading={loadingOptions}
                  loadingMessage={() => 'Buscando campañas…'} noOptionsMessage={() => 'No hay coincidencias'} />
                {optionsError && <button type="button" className="ads-meta-status-button" onClick={loadOptions}>Reintentar lista de campañas</button>}
              </div>
              <div className="filter-group">
                <label htmlFor="meta-campaign-status">Estado</label>
                <select id="meta-campaign-status" className="filter-input" value={selectedStatus} onChange={e => setSelectedStatus(e.target.value)} disabled={blocked}>
                  <option value="ALL">Todos los estados</option><option value="ACTIVE">Activas</option><option value="PAUSED">Pausadas</option><option value="ARCHIVED">Archivadas</option>
                </select>
              </div>
            </div>
            <details className="ads-meta-period">
              <summary>{dates.start ? 'Período personalizado' : 'Filtrar por fechas'}</summary>
              <form className="ads-meta-dates" onSubmit={event => { event.preventDefault(); if (dateChanged) setDates(draftDates); }}>
                <div className="filter-group"><label htmlFor="meta-since">Desde</label><input id="meta-since" className="filter-input" type="date" value={draftDates.start} max={draftDates.end || undefined} required disabled={blocked} onChange={e => setDraftDates({ ...draftDates, start: e.target.value })} /></div>
                <div className="filter-group"><label htmlFor="meta-until">Hasta</label><input id="meta-until" className="filter-input" type="date" value={draftDates.end} min={draftDates.start || undefined} required disabled={blocked} onChange={e => setDraftDates({ ...draftDates, end: e.target.value })} /></div>
                <button className="btn-secondary" type="submit" disabled={blocked || !dateChanged || !draftDates.start || !draftDates.end}>Aplicar fechas</button>
                {(draftDates.start || draftDates.end) && <button className="btn-secondary" type="button" disabled={blocked} onClick={() => { setDraftDates(ALL_DATES); setDates(ALL_DATES); }}>Limpiar fechas</button>}
              </form>
            </details>
          </section>
          {detailCampaignId ? (
            <CampanaDetalleMeta
              storeId={selectedStore.id}
              adAccountId={selectedAdAccount}
              campaignId={detailCampaignId}
              dates={dates}
              currency={currency}
              canManage={canManage}
              onBack={() => { setDetailCampaignId(null); requestAnimationFrame(() => window.scrollTo(0, listScroll.current)); }}
              onStatusChanged={(id, status) => setCampaigns(previous => previous.map(item => item.id === id ? { ...item, status } : item))}
            />
          ) : (<>
          {changeMessage && <p className={`ads-meta-feedback ${changeMessage.type}`} role={changeMessage.type === 'error' ? 'alert' : 'status'}>{changeMessage.text}</p>}
          {campaignToChange && (
            <div ref={confirmRef} tabIndex={-1} className="ads-meta-confirm" role="region" aria-labelledby="ads-meta-confirm-title" aria-describedby="ads-meta-confirm-detail">
              <h3 id="ads-meta-confirm-title">{campaignToChange.status === 'ACTIVE' ? 'Pausar' : 'Activar'} campaña en Meta</h3>
              <p id="ads-meta-confirm-detail">{campaignToChange.name}. {campaignToChange.status === 'ACTIVE' ? 'La campaña dejará de publicarse.' : 'Meta podrá volver a publicar sus anuncios según la configuración de la campaña.'}</p>
              <div className="ads-meta-confirm-actions">
                <button type="button" className="btn-secondary" onClick={() => setCampaignToChange(null)} disabled={Boolean(changingCampaignId)}>Cancelar</button>
                <button type="button" className="btn-primary" onClick={changeCampaignStatus} disabled={Boolean(changingCampaignId)}>{changingCampaignId ? 'Guardando…' : `Sí, ${campaignToChange.status === 'ACTIVE' ? 'pausar' : 'activar'}`}</button>
              </div>
            </div>
          )}
          <section className="ads-meta-results" aria-labelledby="ads-meta-results-title">
            <div className="ads-meta-results-heading">
              <h2 id="ads-meta-results-title">Campañas</h2>
              <button className="btn-secondary" type="button" onClick={() => fetchCampaigns(currentCursor)} disabled={loadingData || Boolean(changingCampaignId)}>
                <RefreshCw size={16} aria-hidden="true" /> Actualizar
              </button>
            </div>
            {dataError && <p className="ads-meta-feedback error" role="alert">{dataError}</p>}
            <div className="data-table-wrapper" aria-busy={loadingData}>
              <div className="table-scroll-container" role="region" aria-label="Métricas de las campañas" tabIndex={0}>
                <table className="escalafy-table">
                  <thead>
                    <tr>
                      <th>Campaña</th>
                      <th>Inicio</th>
                      <th className="text-right">Presupuesto</th>
                      <th className="text-right">Gasto</th>
                      <th className="text-right">Resultados</th>
                      <th className="text-right">Costo por resultado</th>
                      <th className="text-right">ROAS</th>
                      <th className="text-right">Valor de conversión</th>
                      <th className="text-right">Tasa de conversión</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingData ? (
                      Array.from({ length: 5 }).map((_, i) => (
                        <tr key={`skeleton-${i}`}>
                          <td colSpan="9" style={{ padding: '1rem' }}>
                            <div className="skeleton-row" style={{ width: '100%' }} />
                            <div className="skeleton-row" style={{ width: '60%', opacity: 0.5, height: '12px' }} />
                          </td>
                        </tr>
                      ))
                    ) : dataError ? null : campaigns.length === 0 ? (
                      <tr>
                        <td colSpan="9" style={{ textAlign: 'center', padding: '4rem', color: 'var(--color-fg-muted)' }}>
                          <Filter size={32} style={{ marginBottom: '1rem', opacity: 0.5 }} />
                          <p>No hay campañas que coincidan con estos filtros.</p>
                        </td>
                      </tr>
                    ) : (
                      campaigns.map(camp => {
                        const m = camp.metrics;
                        const isWs = camp.type === 'whatsapp';

                        let badgeClass = 'badge-archived';
                        if (camp.status === 'ACTIVE') badgeClass = 'badge-active';
                        if (camp.status === 'PAUSED') badgeClass = 'badge-paused';

                        let roasClass = 'text-neutral';
                        if (m.roas > 1) roasClass = 'text-success';
                        else if (m.roas > 0 && m.roas <= 1) roasClass = 'text-danger';

                        return (
                          <tr key={camp.id}>
                            <td><div className="ads-meta-campaign-name">
                              {isWs ? <MessageCircle size={18} color="var(--color-success)" /> : <Globe size={18} color="var(--color-primary-text)" />}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <span style={{ fontWeight: 600, color: 'var(--color-fg)', fontSize: '0.9rem' }}>{camp.name}</span>
                                <div><span className={`badge ${badgeClass}`}>{camp.status === 'ACTIVE' ? 'Activa' : camp.status === 'PAUSED' ? 'Pausada' : 'Archivada'}</span></div>
                                <button type="button" className="ads-meta-status-button" onClick={() => { listScroll.current = window.scrollY; setCampaignToChange(null); setDetailCampaignId(camp.id); }} disabled={Boolean(changingCampaignId)}>
                                  Ver conjuntos y anuncios
                                </button>
                                {canManage && ['ACTIVE', 'PAUSED'].includes(camp.status) && (
                                  <button type="button" className="ads-meta-status-button" onClick={() => { setChangeMessage(null); setCampaignToChange(camp); }} disabled={Boolean(changingCampaignId)}>
                                    {camp.status === 'ACTIVE' ? 'Pausar en Meta' : 'Activar en Meta'}
                                  </button>
                                )}
                              </div></div>
                            </td>
                            <td>{camp.start_time ? new Date(camp.start_time).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}</td>
                            <td className="text-right tabular-nums">{money.format(m.presupuesto)}</td>
                            <td className="text-right tabular-nums">{money.format(m.importe_gastado)}</td>
                            <td className="text-right tabular-nums">
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                                <span className="cell-highlight">{isWs ? m.conversaciones : m.compras}</span>
                                <span style={{ fontSize: '13px', color: 'var(--color-fg-muted)' }}>{isWs ? 'Mensajes' : 'Compras'}</span>
                              </div>
                            </td>
                            <td className="text-right tabular-nums">{money.format(isWs ? m.costo_por_conversacion : m.costo_por_compra)}</td>
                            <td className={`text-right tabular-nums ${roasClass}`}>{m.roas.toFixed(2)}x</td>
                            <td className="text-right tabular-nums">{money.format(m.valor_conversion)}</td>
                            <td className="text-right tabular-nums">{formatPct(isWs ? m.porcentaje_cierre : m.porcentaje_conversion, 2)}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="pagination-controls">
                <button onClick={handlePrevPage} disabled={historyCursors.length === 0 || loadingData || Boolean(changingCampaignId)}>
                  <ChevronLeft size={16} /> Anterior
                </button>
                <span role="status">
                  {loadingData ? 'Cargando...' : `Página ${historyCursors.length + 1}`}
                </span>
                <button onClick={handleNextPage} disabled={!paging?.next || !paging?.cursors?.after || loadingData || Boolean(changingCampaignId)}>
                  Siguiente <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>
          </>)}
        </>
      )}
    </div>
  );
}
