export const $=(id)=>document.getElementById(id);
export function log(message,type='info'){const row=document.createElement('li');row.textContent=`${new Date().toLocaleTimeString()} · ${message}`;row.dataset.type=type;$('console').prepend(row);while($('console').children.length>100)$('console').lastElementChild.remove();}
export function status(id,led,state){$(id).textContent=state;$(led).classList.toggle('good',/online|available|disponible|active|conectad/i.test(state));$(led).classList.toggle('bad',/error|offline|deneg|unavailable|no disponible|desconectado/i.test(state));}

