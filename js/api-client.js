export class ApiClient {
  constructor(config) { this.config=config; this.token=null; }
  async request(path, options={}) {
    const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),12000);
    try { const response=await fetch(`${this.config.apiBaseUrl}${path}`,{...options,signal:controller.signal,headers:{Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{}),...(this.token?{Authorization:`Bearer ${this.token}`}:{})}});
      const text=await response.text(); let data=null; if(text){try{data=JSON.parse(text);}catch{throw new Error('Respuesta HTTP no contiene JSON válido.');}}
      if(!response.ok) throw new Error(data?.detail||`HTTP ${response.status}`); return {data,status:response.status};
    } catch(error) { if(error.name==='AbortError') throw new Error('Timeout HTTP; abortar no confirma cancelación en el servidor.'); throw error; } finally { clearTimeout(timer); }
  }
  async login(username,password) { const {data}=await this.request('/auth/login',{method:'POST',body:JSON.stringify({username,password})}); if(!data?.access_token) throw new Error('La respuesta no incluyó access_token.'); this.token=data.access_token; return data; }
  async catalog(vehicleId=this.config.vehicleId) { return (await this.request(`/vehicles/${encodeURIComponent(vehicleId)}/commands`)).data; }
  sendCommand(vehicleId,commandId) { return this.request(`/vehicles/${encodeURIComponent(vehicleId)}/movements`,{method:'POST',body:JSON.stringify({command_id:commandId})}); }
  health() { return this.request('/health'); }
}
