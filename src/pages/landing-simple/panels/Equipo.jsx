import React,{useState,useRef,useEffect} from 'react';
import {ArrowRight, PackageOpen, Container, MessageCircle, Video, CalendarDays, Check, Clipboard, RotateCcw, ChevronLeft, Store, Lightbulb} from 'lucide-react';
import './Equipo.css';

const opciones=[
  ['catalogo','Catálogo de Gesicom','Revisá un producto, calculá el margen y prepará la oferta.',PackageOpen],
  ['alibaba','Importar de China','Compará proveedores y calculá el costo por unidad.',Container],
  ['organico','Contenido orgánico','Convertí una pregunta en una publicación medible.',MessageCircle],
  ['vsl','Video de ventas','Ordená tu demostración y medí el camino hasta el pago.',Video],
  ['profesionales','Servicios profesionales','Prepará tu presentación y calculá cuántos turnos podés cubrir.',CalendarDays],
];
export default function Equipo({consultar,ejemplos}) {
  const [d,ver]=useState(null),[ocupado,esperar]=useState(false),[valores,cambiar]=useState({}),[mensaje,avisar]=useState('');
  const [copiado,copiar]=useState(''),actual=useRef(null),cabecera=useRef(),resultado=useRef();
  const evaluacion=d?.evaluacion;
  useEffect(()=>{
    function salir(){actual.current?.abort();actual.current=null;ver(null);cambiar({});avisar('');esperar(false);}
    window.addEventListener('pagehide',salir);
    return ()=>{window.removeEventListener('pagehide',salir);actual.current?.abort();actual.current=null;};
  },[]);
  useEffect(()=>{
    if(d) (evaluacion?resultado:cabecera).current?.focus();
  },[d,evaluacion]);
  function volver(){
    actual.current?.abort();actual.current=null;ver(null);cambiar({});avisar('');copiar('');esperar(false);
  }
  async function abrir(args,datos) {
    actual.current?.abort();
    const c=actual.current=new AbortController();
    esperar(true);avisar('');copiar('');
    try{
      const r=await consultar(datos?{...args,respuestas:datos}:args,c.signal);
      if(actual.current!==c)return;
      if(!r.ok){volver();avisar(r.mensaje||'Revisá el acceso a tu cuenta.');return;}
      if(!datos)cambiar({});
      ver({...r,args:{...args,mision:r.mision}});
    }catch(e){
      if(actual.current!==c)return;
      if([401,403].includes(e.response?.status))volver();
      avisar(e.response?.data?.mensaje||'No pudimos consultar tu cuenta. Revisá la conexión y volvé a intentar.');
    }finally{if(actual.current===c)esperar(false);}
  }
  function editar(v){cambiar(v);copiar('');if(evaluacion)ver({...d,evaluacion:null,resultado:null});}
  async function alPortapapeles(){
    try{await navigator.clipboard.writeText([d.resultado.titulo,d.resultado.texto,evaluacion.mensaje,d.resultado.siguiente].join('\n\n'));copiar('Copiado');}
    catch{copiar('Seleccioná el resultado y copialo con el teclado.');}
  }
  const seleccion=d && (d.tiendas|| (d.paginas?.length?d.paginas:null));
  const r=d?.revision;
  const ruta=opciones.find(o=>o[0]===d?.ruta);
  const ejemplo=ejemplos?.[d?.ruta]?.[d?.mision-1];
  const args=d?.args||{};
  const {mision:ignorada,...contexto}=args;
  return <section className="gta" aria-label="Gesicom Team AI" aria-busy={ocupado}>
    <div className="gta-head">
      <h2 ref={cabecera} tabIndex={-1}>Gesicom <span>Team AI</span></h2>
      {d?<button type="button" className="gta-back" onClick={volver}><ChevronLeft size={17}/>Cambiar objetivo</button>:<span className="gta-mode">{ejemplos?'Práctica privada':'Mi equipo'}</span>}
    </div>
    {mensaje&&<p role="alert" className="gta-error">{mensaje}</p>}
    {!d?<div className="gta-start">
      <h3>¿Qué querés lograr hoy?</h3>
      <p>Elegí una ruta. Si ya empezaste, vas a retomar donde quedaste.</p>
      <div className="gta-options">{opciones.map(([id,titulo,detalle,Icono])=>
        <button key={id} type="button" disabled={ocupado} onClick={()=>abrir({ruta:id})}>
          <span className="gta-icon"><Icono size={23}/></span><strong>{titulo}</strong>
          <span>{detalle}</span><ArrowRight size={19} aria-hidden="true"/>
        </button>)}</div></div>:seleccion?
      <div className="gta-start"><h3>{ruta[1]}</h3><p>{d.siguiente}</p>
        <div className="gta-options">{seleccion.map(item=>
          <button key={item.id} type="button" disabled={ocupado} onClick={()=>abrir({...contexto,[d.tiendas?'tienda_id':'landing_id']:item.id})}>
            <Store size={22}/><strong>{item.nombre||item.titulo}</strong><ArrowRight size={18}/></button>)}</div>
      </div>:
      <div className="gta-work">
        <div className="gta-line"><strong>{ruta[1]}{d.tienda?' · '+d.tienda:''}</strong><span>{d.completadas} de 3 completadas</span></div>
        <div className="gta-progress">{[1,2,3].map(n=><button key={n} type="button" aria-label={'Misión '+n} aria-current={n===d.mision?'step':undefined} disabled={ocupado||n>d.completadas+1||n===d.mision} onClick={()=>abrir({...contexto,mision:n})} data-done={n<=d.completadas}/>)}</div>
        <div className="gta-cols">
          <div><p className="gta-small">Misión {d.mision} · {d.profesor}</p>
            <h3>{d.objetivo}</h3><p>{d.guia}</p>
            <div className="gta-note"><strong><Lightbulb size={18}/> {d.apoyo}</strong>
              {r&&<p>{r.referencias_leidas} referencias revisadas · {r.sin_precio} sin precio · {r.sin_imagen} sin imagen. {r.alcance}</p>}
              {d.siguiente&&<p>{d.siguiente}</p>}
              {!d.siguiente&&<p>Al revisar vas a recibir una devolución y un próximo paso.</p>}
            </div>
            <p className="gta-small">Solo se guarda tu avance. No ingreses datos personales ni credenciales. No se publica ni se modifica tu tienda.</p>
          </div>
          <form onSubmit={e=>{e.preventDefault();abrir(args,valores)}}>
            {ejemplo&&<button className="gta-soft" type="button" disabled={ocupado} onClick={()=>editar(ejemplo)}>Cargar ejemplo ficticio</button>}
            {d.campos.some(c=>c.tipo==='number')&&<p className="gta-small">Escribí las cifras sin separadores de miles.</p>}
            {d.campos.map(c=><label key={c.id}>{c.label}
              {c.tipo==='number'?<input inputMode="decimal" autoComplete="off" required disabled={ocupado} maxLength={28} value={valores[c.id]??''} placeholder="0" onChange={e=>editar({...valores,[c.id]:e.target.value})}/>:
              <textarea rows={2} autoComplete="off" required disabled={ocupado} maxLength={1500} value={valores[c.id]??''} onChange={e=>editar({...valores,[c.id]:e.target.value})}/>}
            </label>)}
            {!evaluacion?.ok&&<button className="gta-primary" disabled={ocupado} type="submit">Revisar mi tarea <ArrowRight size={18}/></button>}
          </form>
        </div>
        {evaluacion&&<div tabIndex={-1} ref={resultado} className={evaluacion.ok?'gta-result':'gta-error'} role="status">
          <strong>{evaluacion.ok?<><Check size={19}/> Revisión completada</>:<><RotateCcw size={17}/> Corregí este punto</>}</strong><p>{evaluacion.mensaje}</p>
          {d.resultado&&<><h4>{d.resultado.titulo}</h4><p>{d.resultado.texto}</p><p><b>Próximo paso · </b>{d.resultado.siguiente}</p>
            <div className="gta-line"><button type="button" className="gta-soft" onClick={alPortapapeles}><Clipboard size={16}/>{copiado||'Copiar resultado'}</button>
              {d.mision===3?<button type="button" className="gta-primary" onClick={volver}>Terminar ruta <Check size={17}/></button>:<button type="button" className="gta-primary" disabled={ocupado} onClick={()=>abrir({...contexto,mision:d.mision+1})}>Siguiente misión <ArrowRight size={17}/></button>}
            </div></>}
        </div>}
      </div>}
    {ocupado&&<p className="gta-small" role="status">Consultando tu equipo…</p>}
  </section>;
}
