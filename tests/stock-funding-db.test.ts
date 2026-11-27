import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {saveStock,listStock,ensureStockPrices} from '../lib/db';
import {stockFundingSchemaSql} from '../lib/stock-funding-schema';
const calls:{sql:string;values?:unknown[]}[]=[];
let funding:unknown=null;
const client={release(){},async query(sql:string,values?:unknown[]){
 calls.push({sql,values});
 if(sql.startsWith('INSERT INTO stock_movements')||sql.startsWith('UPDATE stock_movements SET movement_date'))funding=values![9];
 if(sql.startsWith("SELECT id,to_char(movement_date"))return {rowCount:1,rows:[{id:'stock',fundingSource:funding}]};
 return {rowCount:1,rows:[]};
}};
process.env.DATABASE_URL='postgres://test-only';(globalThis as any).bajukuPool={connect:async()=>client,query:client.query};
const stock={date:'2026-11-27',product:'Kaos',variant:'M',quantity:10,cost:50000,price:100000,direction:'in' as const,fundingSource:'sales' as const,notes:''};
test('runtime and migration use the same nullable funding column',async()=>{
 assert.equal(readFileSync(new URL('../migrations/009_stock_funding.sql',import.meta.url),'utf8').trim(),stockFundingSchemaSql);
 await ensureStockPrices();assert.ok(calls.some(c=>c.sql===stockFundingSchemaSql));
});
test('stock funding persists through create and owner-scoped edit and list',async()=>{
 calls.length=0;await saveStock('owner-a',stock);
 const insert=calls.find(c=>c.sql.startsWith('INSERT INTO stock_movements'))!;
 assert.equal(insert.values?.[9],'sales');assert.equal(insert.values?.[10],'owner-a');
 assert.match(insert.sql,/image_id,funding_source,owner_id,id/);
 assert.equal((await listStock('owner-a'))[0].fundingSource,'sales');
 await saveStock('owner-a',{...stock,fundingSource:'capital'},'stock');
 const edit=calls.find(c=>c.sql.startsWith('UPDATE stock_movements SET movement_date'))!;
 assert.match(edit.sql,/funding_source=\$10 WHERE owner_id=\$11 AND id=\$12 AND deleted_at IS NULL/);
 assert.equal(edit.values?.[9],'capital');assert.equal(edit.values?.[10],'owner-a');assert.equal(edit.values?.[11],'stock');
 assert.equal((await listStock('owner-a'))[0].fundingSource,'capital');
});
