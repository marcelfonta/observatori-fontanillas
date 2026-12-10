import {interpolateCell} from './color-field.js';

export const bounds=[[41.605,2.385],[41.845,2.705]];
export const rows=24, columns=32;
export const regionalLats=[41.3,41.7,42.1], regionalLons=[1.8,2.4,3];
export function cellIndex(lat,lon){
  const y=Math.round(lat*100)-4161,x=Math.round(lon*100)-239;
  return y>=0 && y<rows && x>=0 && x<columns ? y*columns+x : -1;
}
export function centers(data){
  const cells=new Map();
  for(const row of data){
    const i=cellIndex(row.latitude,row.longitude);
    if(i>=0 && Math.abs(row.latitude*100-Math.round(row.latitude*100))<.02 &&
       Math.abs(row.longitude*100-Math.round(row.longitude*100))<.02)cells.set(i,row);
  }
  return cells;
}
export function amount(row,field,hour){
  const unit=field==='snowfall'?'cm':'mm';
  if(row?.hourly_units?.[field]!==unit || !Array.isArray(row.hourly?.time))return NaN;
  const i=row.hourly.time.indexOf(hour),v=row.hourly[field]?.[i];
  return Number.isFinite(v) && v>=0?v:NaN;
}
export function regionalValue(data,lat,lon,field,hour){
  if(!data || data.length!==9 || lat<regionalLats[0] || lat>regionalLats[2] ||
     lon<regionalLons[0] || lon>regionalLons[2])return NaN;
  const y=lat<regionalLats[1]?0:1,x=lon<regionalLons[1]?0:1,n=y*3+x;
  return interpolateCell(...[n,n+1,n+3,n+4].map(i=>amount(data[i],field,hour)),
    (lon-regionalLons[x])/(regionalLons[x+1]-regionalLons[x]),(lat-regionalLats[y])/(regionalLats[y+1]-regionalLats[y]));
}
