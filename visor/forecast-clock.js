// Distinguish both occurrences of a repeated local hour when clocks go back.
const zone='Europe/Madrid';
const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const offset=new Intl.DateTimeFormat('ca-ES',{timeZone:zone,timeZoneName:'shortOffset'});
export function clockLabel(value,formatter){
  const ms=Number(value),local=parts.format(ms);
  const repeated=parts.format(ms-3600000)===local||parts.format(ms+3600000)===local;
  return formatter.format(ms)+(repeated?' '+offset.formatToParts(ms).find(p=>p.type==='timeZoneName').value:'');
}
