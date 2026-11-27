import test from 'node:test';
import assert from 'node:assert/strict';
import {cashSummary} from '../lib/cash';
import {stockSchema,type StockMovement} from '../lib/inventory';
import {totals,type Transaction} from '../lib/transactions';
const sale:Transaction={id:'sale',date:'2026-11-27',invoice:'K001',product:'Kaos',variant:'M',quantity:10,price:100000,cost:50000,payment:'Tunai',amountReceived:800000,notes:'',imageId:''};
const stock:StockMovement={id:'stock',date:'2026-11-28',product:'Kaos',variant:'M',quantity:10,cost:50000,price:100000,direction:'in',fundingSource:'sales',notes:''};
test('partial receipts fund restock without reducing recorded revenue or profit',()=>{
 assert.deepEqual(cashSummary([sale],[stock]),{received:800000,restock:500000,capital:0,balance:300000,unassigned:0});
 assert.equal(totals([sale]).revenue,1000000);assert.equal(totals([sale]).profit,500000);
});
test('capital and legacy stock do not silently consume sales cash',()=>{
 assert.deepEqual(cashSummary([sale],[{...stock,fundingSource:'capital'},{...stock,id:'legacy',fundingSource:undefined}]),{received:800000,restock:0,capital:500000,balance:800000,unassigned:1});
});
test('unpaid orders add no cash; overpayments count; negative balances stay signed',()=>{
 assert.equal(cashSummary([{...sale,payment:'Utang',amountReceived:null}],[stock]).balance,-500000);
 assert.equal(cashSummary([{...sale,amountReceived:1100000}],[stock]).balance,600000);
 assert.equal(cashSummary([{...sale,amountReceived:0}],[]).received,0);
});
test('editing, removing, restoring and switching funding recalculate rather than duplicate expenses',()=>{
 assert.equal(cashSummary([sale],[{...stock,quantity:4}]).balance,600000);
 assert.equal(cashSummary([sale],[]).balance,800000);
 assert.equal(cashSummary([sale],[stock]).balance,300000);
 assert.equal(cashSummary([sale],[{...stock,fundingSource:'capital'}]).balance,800000);
 assert.equal(cashSummary([sale],[{...stock,direction:'out'}]).restock,0);
});
test('funding validation accepts legacy records and rejects unsupported sources',()=>{
 assert.equal(stockSchema.safeParse(stock).success,true);
 assert.equal(stockSchema.safeParse({...stock,fundingSource:null}).success,true);
 assert.equal(stockSchema.safeParse({...stock,fundingSource:'loan'}).success,false);
});
