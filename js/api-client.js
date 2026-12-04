export class ApiClient {
  constructor(config) { this.config=config; }
  errorMessage(detail,status) {
    if(typeof detail==='string')return detail;
    if(Array.isArray(detail))return detail.map(item=>{if(typeof item==='string')return item;const message=item?.msg??item?.message;return typeof message==='string'?message:JSON.stringify(message??item);}).join('; ');
    if(detail&&typeof detail==='object'){const message=detail.message??detail.msg;return typeof message==='string'?message:JSON.stringify(message??detail);}
    return `HTTP ${status}`;
  }
  async request(path, options={}) {
    const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),12000);
    try { const response=await fetch(`${this.config.apiBaseUrl}${path}`,{...options,signal:controller.signal,headers:{Accept:'application/json',...(options.body?{'Content-Type':'application/json'}:{})}});
      const text=await response.text(); let data=null; if(text){try{data=JSON.parse(text);}catch{throw new Error('Respuesta HTTP no contiene JSON válido.');}}
      if(!response.ok){const error=new Error(this.errorMessage(data?.detail,response.status));error.status=response.status;throw error;} return {data,status:response.status};
    } catch(error) { if(error.name==='AbortError') throw new Error('Timeout HTTP; abortar no confirma cancelación en el servidor.'); throw error; } finally { clearTimeout(timer); }
  }
  async catalog(vehicleId=this.config.vehicleId) { return (await this.request(`/vehicles/${encodeURIComponent(vehicleId)}/commands`)).data; }
  async vehicle(vehicleId=this.config.vehicleId) { return (await this.request(`/vehicles/${encodeURIComponent(vehicleId)}`)).data; }
  async databaseHealth() { return (await this.request('/health/database')).data; }
  sendCommand(vehicleId,commandId) { return this.request(`/vehicles/${encodeURIComponent(vehicleId)}/movements`,{method:'POST',body:JSON.stringify({command_id:commandId})}); }
}
