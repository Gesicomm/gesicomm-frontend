import React from 'react';
import API from '../../../services/api';
import Equipo from './Equipo.jsx';
const consultar=(args,signal)=>API.post('/mcp/team-ai',args,{signal}).then(r=>r.data);
export default function TeamAI(){
  return React.createElement(Equipo,{consultar});
}
