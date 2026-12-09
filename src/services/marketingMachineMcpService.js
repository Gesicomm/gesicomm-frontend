import API from './api';

const BASE = '/auth/marketing-machine-mcp';

export const marketingMachineMcpService = {
  async estado() {
    const { data } = await API.get(`${BASE}/estado`);
    return data;
  },
  async conectar() {
    const { data } = await API.post(BASE);
    return data;
  },
  async desconectar() {
    const { data } = await API.post(`${BASE}/desconectar`);
    return data;
  },
};

export default marketingMachineMcpService;
