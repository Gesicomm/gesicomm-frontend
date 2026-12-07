import React, { useState, useEffect } from "react";
import { Plus, Trash2, Edit2, Loader2, Tag, AlertCircle, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { seguimientoService } from "../../services/seguimiento.service";
import { ConstructorFlujos } from "./constructorFlujos/ConstructorFlujos";
import { EnvioAutomaticoWhatsapp } from "./EnvioAutomaticoWhatsapp";
import "./flujos-whatsapp.css";

/**
 * Flujos de WhatsApp: una sola lista y un solo editor de nodos para todos
 * (los de cada etapa del pedido y los que arrancan por otro disparador),
 * más cómo se mandan los mensajes y las etiquetas de la cuenta.
 */
export function SeguimientoConfig() {
  const [etiquetas, setEtiquetas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [editandoEtiqueta, setEditandoEtiqueta] = useState(null);
  const [editandoFlujo, setEditandoFlujo] = useState(false);

  const cargarDatos = async () => {
    setLoading(true);
    setError(null);
    try {
      const resE = await seguimientoService.getEtiquetas();
      setEtiquetas(resE || []);
    } catch (e) {
      console.error(e);
      setError("Error al cargar la configuración");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  const saveEtiqueta = async (e) => {
    if (!e.nombre?.trim()) {
      alert("Atención: El nombre de la etiqueta es obligatorio.");
      return;
    }
    try {
      if (e.id) {
        await seguimientoService.updateEtiqueta(e.id, e);
      } else {
        await seguimientoService.createEtiqueta(e);
      }
      setEditandoEtiqueta(null);
      cargarDatos();
    } catch (err) {
      console.error(err);
      const errMsg = err.response?.data?.error || "Error al guardar etiqueta";
      alert(`Error del servidor: ${errMsg}`);
    }
  };

  const deleteEtiqueta = async (id) => {
    if (!window.confirm("¿Seguro que deseas eliminar esta etiqueta?")) return;
    try {
      await seguimientoService.deleteEtiqueta(id);
      cargarDatos();
    } catch (err) {
      alert("Error al eliminar la etiqueta");
    }
  };

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem", color: "var(--color-fg-muted)" }}>
        <Loader2 size={32} className="animate-spin" />
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "1200px", margin: "0 auto", padding: "2rem 1.5rem", color: "var(--color-fg)" }}>
      {!editandoFlujo && (
        <header style={{ marginBottom: "2rem" }}>
          <Link to="/mis-pedidos" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--color-primary-text)', fontSize: '0.85rem', marginBottom: '1rem', textDecoration: 'none' }}>
            <ArrowLeft size={15} /> Volver a Gestión Comercial
          </Link>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 800, margin: "0 0 0.5rem 0" }}>Flujos de WhatsApp</h1>
          <p style={{ color: "var(--color-fg-muted)", margin: 0 }}>
            Armá los mensajes de cada etapa del pedido y los flujos que arrancan solos, y administrá las etiquetas.
          </p>
        </header>
      )}

      {error && (
        <div style={{ background: "color-mix(in srgb, var(--color-danger) 10%, transparent)", color: "var(--color-danger)", padding: "1rem", borderRadius: "8px", marginBottom: "2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <AlertCircle size={20} />
          {error}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "2rem" }}>

        {!editandoFlujo && <EnvioAutomaticoWhatsapp servicio={seguimientoService} />}

        <ConstructorFlujos onModoEdicion={setEditandoFlujo} />

        {!editandoFlujo && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(400px, 100%), 1fr))", gap: "2rem" }}>

          {/* ETIQUETAS */}
          <section style={{ background: "var(--color-surface-2)", border: "1px solid var(--color-border)", borderRadius: "12px", overflow: "hidden" }}>
            <div style={{ padding: "1.5rem", borderBottom: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Tag size={18} color="var(--color-success)" /> Etiquetas
                </h2>
                <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.875rem", color: "var(--color-fg-muted)" }}>Las que le ponés a los pedidos y que los mensajes de un flujo pueden agregar.</p>
              </div>
              <button className="btn-secondary" onClick={() => setEditandoEtiqueta({ nombre: "", color: "#3b82f6", activo: true })}>
                <Plus size={14} /> Agregar etiqueta
              </button>
            </div>

            <div style={{ padding: "1.5rem" }}>
              {editandoEtiqueta && (
                <div style={{ background: "var(--color-canvas)", border: "1px solid var(--color-success)", borderRadius: "8px", padding: "1.25rem", marginBottom: "1.5rem" }}>
                  <div style={{ display: "flex", gap: "1rem", alignItems: "flex-end", flexWrap: "wrap" }}>
                    <label style={{ flex: 1, minWidth: "200px" }}>
                      <span style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.25rem" }}>Nombre</span>
                      <input type="text" className="form-input" style={{ width: "100%" }} value={editandoEtiqueta.nombre} onChange={e => setEditandoEtiqueta({...editandoEtiqueta, nombre: e.target.value})} />
                    </label>
                    <label>
                      <span style={{ display: "block", fontSize: "0.8rem", fontWeight: 600, marginBottom: "0.25rem" }}>Color</span>
                      <input type="color" value={editandoEtiqueta.color} onChange={e => setEditandoEtiqueta({...editandoEtiqueta, color: e.target.value})} style={{ height: "38px", width: "60px", padding: "2px", cursor: "pointer", borderRadius: "4px", border: "1px solid var(--color-border)" }} />
                    </label>
                    <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer", height: "38px" }}>
                      <input type="checkbox" checked={editandoEtiqueta.activo} onChange={e => setEditandoEtiqueta({...editandoEtiqueta, activo: e.target.checked})} />
                      <span style={{ fontSize: "0.9rem" }}>Activo</span>
                    </label>
                  </div>
                  <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
                    <button className="btn-primary" style={{ padding: "0.4rem 1rem" }} onClick={() => saveEtiqueta(editandoEtiqueta)}>Guardar</button>
                    <button className="btn-secondary" style={{ padding: "0.4rem 1rem" }} onClick={() => setEditandoEtiqueta(null)}>Cancelar</button>
                  </div>
                </div>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                {etiquetas.map(e => (
                  <div key={e.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.75rem 1rem", background: "var(--color-canvas)", borderRadius: "6px", border: "1px solid var(--color-border)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <div style={{ width: 14, height: 14, borderRadius: "4px", background: e.color }} />
                      <span style={{ fontWeight: 600, color: e.activo ? "var(--color-fg)" : "var(--color-fg-muted)" }}>{e.nombre} {!e.activo && "(Inactivo)"}</span>
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button className="icon-button" onClick={() => setEditandoEtiqueta(e)}><Edit2 size={14}/></button>
                      <button className="icon-button" style={{ color: "var(--color-danger)" }} onClick={() => deleteEtiqueta(e.id)}><Trash2 size={14}/></button>
                    </div>
                  </div>
                ))}
                {etiquetas.length === 0 && !editandoEtiqueta && (
                  <div style={{ padding: "1.5rem", textAlign: "center", color: "var(--color-fg-muted)", fontStyle: "italic" }}>
                    Sin etiquetas configuradas
                  </div>
                )}
              </div>
            </div>
          </section>

        </div>
        )}
      </div>
    </div>
  );
}
