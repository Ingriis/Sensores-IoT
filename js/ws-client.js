export class WsClient {
  constructor(url,{onState=()=>{},onMessage=()=>{}}={}){this.url=url;this.onState=onState;this.onMessage=onMessage;this.retry=0;this.stopped=true;}
  start(){this.stopped=false;this.open();}
  open(){if(this.stopped)return;this.onState(this.retry?'reconnecting':'connecting');try{this.socket=new WebSocket(this.url);this.socket.onopen=()=>{this.retry=0;this.onState('online');};this.socket.onmessage=(e)=>{try{this.onMessage(JSON.parse(e.data));}catch{this.onMessage({raw:e.data});}};this.socket.onerror=()=>this.onState('reconnecting');this.socket.onclose=()=>{if(this.stopped)return;this.onState('reconnecting');const delay=Math.min(1000*2**this.retry++,15000);this.timer=setTimeout(()=>this.open(),delay);};}catch{this.schedule();}}
  schedule(){if(this.stopped)return;this.timer=setTimeout(()=>this.open(),Math.min(1000*2**this.retry++,15000));}
  stop(){this.stopped=true;clearTimeout(this.timer);this.socket?.close(1000,'desconexión solicitada');this.socket=null;this.onState('disconnected');}
}
