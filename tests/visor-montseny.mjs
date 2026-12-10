import assert from 'node:assert/strict';
import {cellIndex,centers,amount,regionalValue} from '../visor/montseny-grid.js';

const h='2026-12-10T12:00';
const row=(v,lat,lon)=>({latitude:lat,longitude:lon,hourly_units:{precipitation:'mm',snowfall:'cm'},
  hourly:{time:[h],precipitation:[v],snowfall:[null]}});
const cells=centers([row(4,41.84,2.6999998),row(0,41.61,2.3899994),row(6,42,3)]);
assert.equal(cells.size,2);
assert.equal(amount(cells.get(767),'precipitation',h),4);
assert.equal(amount(cells.get(0),'precipitation',h),0);
assert.ok(Number.isNaN(amount(cells.get(0),'snowfall',h)));
assert.ok(Number.isNaN(amount(cells.get(0),'precipitation','absent')));
assert.ok(Number.isNaN(amount(cells.get(1),'precipitation',h)));
assert.equal(cellIndex(41.60,2.39),-1);
const coarse=Array.from({length:9},(_,i)=>row(i));
assert.ok(Math.abs(regionalValue(coarse,41.5,2.1,'precipitation',h)-2)<1e-10);
coarse[0].hourly.precipitation[0]=null;
assert.ok(Number.isNaN(regionalValue(coarse,41.5,2.1,'precipitation',h)));
