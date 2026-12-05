import { fireEvent, render, screen } from '@testing-library/react';
import { ConexionCanalesMeta } from '../ConexionCanalesMeta';
import { abrirLoginPaginas } from '../../../lib/whatsappEmbeddedSignup';

vi.mock('../../../lib/whatsappEmbeddedSignup', () => ({ abrirLoginPaginas: vi.fn(async () => ({ code: 'codigo-meta' })) }));

const conectado = { disponible: true, facebook: { nombre: 'Tienda Luque' }, instagram: { usuario: 'tiendaluque', nombre: 'Tienda' }, instagram_estado: 'conectada', mensajes_facebook: false };

function servicio(inicial, respuestaConectar) {
  let estado = inicial;
  return {
    getCanales: vi.fn(async () => estado),
    prepararCanales: vi.fn(async () => ({ listo: true, app_id: '1', version: 'v23.0', scope: 'instagram_basic' })),
    conectarCanales: vi.fn(async (p) => {
      const r = typeof respuestaConectar === 'function' ? respuestaConectar(p) : respuestaConectar;
      if (!r.elegir) estado = conectado;
      return r;
    }),
    desconectarCanales: vi.fn(async () => { estado = { disponible: true, facebook: null, instagram: null }; return {}; }),
  };
}

test('conecta con Facebook: el code va al backend y queda Instagram conectado', async () => {
  const s = servicio({ disponible: true, facebook: null, instagram: null }, { pagina: 'Tienda Luque', instagram: 'tiendaluque', recepcion: { activa: true }, permisos_faltantes: [] });
  const onCambio = vi.fn();
  render(<ConexionCanalesMeta servicio={s} onCambio={onCambio} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Conectar con Facebook' }));
  expect(await screen.findByText('Instagram @tiendaluque')).toBeInTheDocument();
  expect(abrirLoginPaginas).toHaveBeenCalledWith(expect.objectContaining({ scope: 'instagram_basic' }));
  expect(s.conectarCanales).toHaveBeenCalledWith({ code: 'codigo-meta' });
  expect(onCambio).toHaveBeenCalled();
  expect(screen.getByText(/Messenger\) todavía no están disponibles/)).toBeInTheDocument();
});

test('con varias Páginas pide elegir y manda solo el id', async () => {
  const s = servicio({ disponible: true, facebook: null, instagram: null }, (p) => (p.code
    ? { elegir: [{ id: '300', nombre: 'Tienda Luque', instagram: true }, { id: '301', nombre: 'Otra', instagram: false }] }
    : { pagina: 'Tienda Luque', instagram: 'tiendaluque', recepcion: { activa: true } }));
  render(<ConexionCanalesMeta servicio={s} />);

  fireEvent.click(await screen.findByRole('button', { name: 'Conectar con Facebook' }));
  fireEvent.click(await screen.findByRole('button', { name: /Tienda Luque/ }));
  expect(await screen.findByText('Instagram @tiendaluque')).toBeInTheDocument();
  expect(s.conectarCanales).toHaveBeenLastCalledWith({ page_id: '300' });
});

test('avisa cuando la Página no tiene Instagram vinculado', async () => {
  const s = servicio({ disponible: true, facebook: null, instagram: null }, { pagina: 'Tienda', instagram: null, instagram_estado: 'no_vinculada', recepcion: { activa: true } });
  render(<ConexionCanalesMeta servicio={s} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Conectar con Facebook' }));
  expect(await screen.findByText(/no tiene una cuenta profesional de Instagram vinculada/)).toBeInTheDocument();
});

test('desconectar pide confirmación', async () => {
  const s = servicio(conectado, {});
  vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<ConexionCanalesMeta servicio={s} />);
  const boton = await screen.findByRole('button', { name: 'Desconectar' });
  fireEvent.click(boton);
  expect(s.desconectarCanales).not.toHaveBeenCalled();
  fireEvent.click(boton);
  expect(await screen.findByRole('button', { name: 'Conectar con Facebook' })).toBeInTheDocument();
});
