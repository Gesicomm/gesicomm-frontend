import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, Truck } from 'lucide-react';
import { vitrinaService } from '../../services/vitrinaService';

const gs = new Intl.NumberFormat('es-PY', { style: 'currency', currency: 'PYG', maximumFractionDigits: 0 });
const PAGO = { 'Contra entrega': 'solo contra entrega', Anticipado: 'solo pagados por adelantado' };

/**
 * Mi catálogo, al filtrar por un proveedor: a dónde llega su delivery y
 * cuánto cobra. Cada proveedor entrega lo suyo, así que el cliente solo
 * puede elegir esas ciudades para sus productos.
 */
export default function CoberturaProveedor({ proveedor }) {
  const [datos, setDatos] = useState(null);

  useEffect(() => {
    let vigente = true;
    setDatos(null);
    if (!proveedor) return undefined;
    // Si falla, el catálogo sigue igual: el recuadro es informativo.
    Promise.resolve().then(() => vitrinaService.coberturaProveedor(proveedor))
      .then(respuesta => { if (vigente) setDatos(respuesta); })
      .catch(() => { if (vigente) setDatos(null); });
    return () => { vigente = false; };
  }, [proveedor]);

  if (!proveedor || !datos || datos.portal === false) return null;
  return (
    <section className="vit-cobertura" aria-labelledby="vit-cobertura-titulo">
      <h3 id="vit-cobertura-titulo"><Truck size={18} aria-hidden="true" />A dónde entrega {datos.proveedor}</h3>
      {datos.conectado === false && (
        <p className="vit-cobertura-conexion">
          <CircleAlert size={16} aria-hidden="true" />
          <span>Para publicar sus productos en tu e-commerce, primero conectá tu tienda con {datos.proveedor}. <Link to="/mi-tienda?tab=raha">Conectar en Mi negocio → Proveedor</Link></span>
        </p>
      )}
      {!datos.zonas.length ? (
        <p>Todavía no cargó a dónde llega su delivery. Sus productos no se pueden vender hasta que lo haga.</p>
      ) : (
        <>
          <p>Entrega sus productos con su delivery. Tus clientes solo pueden elegir estas zonas para sus productos; el envío te lo cobra en la liquidación.</p>
          <ul>
            {datos.zonas.map(zona => (
              <li key={[zona.tipo_cobertura, zona.zona, zona.tipo_pago].join('|')}>
                <span>{zona.zona}{PAGO[zona.tipo_pago] ? ` (${PAGO[zona.tipo_pago]})` : ''}</span>
                <strong>{gs.format(zona.costo)}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
