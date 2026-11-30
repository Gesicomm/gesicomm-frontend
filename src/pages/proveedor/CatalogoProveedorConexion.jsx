import { useEffect, useState } from 'react';
import API from '../../services/api';
import InstruccionesCatalogo from '../../components/integraciones/InstruccionesCatalogo';

const ruta = '/proveedor/catalogo/credencial';

export default function CatalogoProveedorConexion() {
  const [credencial, setCredencial] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let vigente = true;
    API.get(ruta).then(({ data }) => { if (vigente) setCredencial(data.credencial); })
      .catch(() => { if (vigente) setError('No pudimos consultar la conexión.'); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [revision]);

  async function cambiarClave(accion) {
    setOcupado(true);
    setError('');
    try {
      const { data } = await (accion === 'revocar' ? API.delete(ruta) : API.post(ruta));
      setCredencial(data.credencial);
      setConfirmacion('');
    } catch (err) {
      setError(err.response?.data?.message || 'No pudimos cambiar la clave.');
    } finally {
      setOcupado(false);
    }
  }

  return <section className="provider-panel__card catalogo-conexion catalogo-conexion--proveedor" aria-labelledby="portal-catalogo-titulo">
    <h2 id="portal-catalogo-titulo">Conectá tu catálogo</h2>
    <p>Enviá los productos de tu sistema a Gesicom. Los productos nuevos aparecen en Mi catálogo después de que el equipo los apruebe.</p>
    {!credencial && !cargando && <p>Si ya recibiste una API Key de catálogo de Gesicom, usala para seguir enviando tus productos.</p>}
    {cargando && <p role="status">Consultando conexión…</p>}
    {error && <p role="alert">{error}</p>}
    {error && !credencial && !cargando
      ? <div><button type="button" onClick={() => { setError(''); setCargando(true); setRevision(n => n + 1); }}>Reintentar consulta</button></div>
      : !cargando && <div className="catalogo-conexion__url">
        <button type="button" disabled={ocupado || Boolean(confirmacion)} onClick={() => credencial?.activo ? setConfirmacion('emitir') : cambiarClave('emitir')}>
          {credencial?.activo ? 'Reemplazar API Key' : 'Generar API Key'}
        </button>
        {credencial?.activo && <button type="button" disabled={ocupado || Boolean(confirmacion)} onClick={() => setConfirmacion('revocar')}>Revocar clave</button>}
        {credencial && <span>{credencial.activo ? 'Activa' : 'Revocada'} · {credencial.api_key_prefix}…</span>}
      </div>}
    {confirmacion && <div className="catalogo-conexion">
      <p>La clave actual dejará de funcionar de inmediato. Tus productos seguirán en Gesicom.</p>
      <div className="catalogo-conexion__url">
        <button type="button" disabled={ocupado} onClick={() => cambiarClave(confirmacion)}>Confirmar {confirmacion === 'revocar' ? 'revocación' : 'reemplazo'}</button>
        <button type="button" disabled={ocupado} onClick={() => setConfirmacion('')}>Cancelar</button>
      </div>
    </div>}
    {credencial?.api_key && <label>
      Copiá esta clave ahora. Solo se muestra una vez.
      <input className="catalogo-conexion__clave" readOnly value={credencial.api_key} onFocus={event => event.target.select()} />
    </label>}
    <InstruccionesCatalogo />
  </section>;
}
