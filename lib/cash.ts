import {paymentSummary,type Transaction} from './transactions';
import type {StockMovement} from './inventory';
export const fundingLabel=(source?:string|null)=>source==='sales'?'Kas penjualan':source==='capital'?'Modal tambahan':'Belum ditentukan';
export const restockCost=(row:Pick<StockMovement,'quantity'|'cost'>)=>row.quantity*(row.cost??0);
/** Active records only; daily display filters must not restrict this ledger. */
export function cashSummary(sales:Transaction[],stock:StockMovement[]){
 const received=sales.reduce((n,r)=>n+paymentSummary(r).received,0);
 const incoming=stock.filter(r=>r.direction==='in');
 const restock=incoming.filter(r=>r.fundingSource==='sales').reduce((n,r)=>n+restockCost(r),0);
 const capital=incoming.filter(r=>r.fundingSource==='capital').reduce((n,r)=>n+restockCost(r),0);
 const unassigned=incoming.filter(r=>!r.fundingSource).length;
 return {received,restock,capital,balance:received-restock,unassigned};
}
