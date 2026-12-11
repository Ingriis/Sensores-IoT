export const $=(id)=>document.getElementById(id);
export function log(message,type='info'){const row=document.createElement('li');row.textContent=`${new Date().toLocaleTimeString()} · ${message}`;row.dataset.type=type;$('console').prepend(row);while($('console').children.length>100)$('console').lastElementChild.remove();}
export function status(id,led,state){const failed=/error|offline|deneg|unavailable|no disponible|desconectad|fallid/i.test(state);$(id).textContent=state;$(led).classList.toggle('good',!failed&&/\bonline\b|\bavailable\b|\bdisponible\b|\bactive\b|\bconectad[ao]\b/i.test(state));$(led).classList.toggle('bad',failed);}

