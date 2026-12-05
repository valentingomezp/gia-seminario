import { expect, it, vi } from 'vitest';
import api from './api';
import { ordenTrabajoService } from './ordenTrabajoService';
vi.mock('./api', () => ({ default: { post: vi.fn() } }));
it.each([['agregarServicio', 'servicios'], ['agregarRepuesto', 'repuestos']])('%s envía exactamente el cuerpo y UUID a su nuevo endpoint', async (metodo, tipo) => {
  const datos = { solicitud_id: 'b1b08ad2-45d7-4da2-bafd-87475d6c2177', cantidad: 2 };
  api.post.mockResolvedValue({ data: { success: true, repetido: false } });
  expect(await ordenTrabajoService[metodo](7, datos)).toEqual({ success: true, repetido: false });
  expect(api.post).toHaveBeenCalledWith(`/ordenes-trabajo/7/${tipo}-adicionales`, datos);
});
