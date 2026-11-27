import {cashSummary} from '@/lib/cash';
import type {Transaction} from '@/lib/transactions';
import type {StockMovement} from '@/lib/inventory';
export const cashMoney=(n:number)=>Number.isFinite(n)?new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n):'—';
export default function CashSummary({sales,stock}:{sales:Transaction[];stock:StockMovement[]}){
 const cash=cashSummary(sales,stock);
 return <section className="cash-summary" aria-label="Kas penjualan">
 <h3>Kas penjualan · seluruh tanggal</h3>
 <div className="stock-metrics">
 {[["Uang penjualan diterima",cash.received],["Restock dari kas penjualan",cash.restock],["Restock dari modal tambahan",cash.capital],["Saldo kas tersedia",cash.balance]].map(([label,value])=><div key={label}><span>{label}</span><strong className={Number(value)<0?'negative':''}>{cashMoney(Number(value))}</strong></div>)}
 </div>
 <p className="stock-help">Uang diterima termasuk kelebihan tanpa kembalian. Piutang belum masuk kas. Modal tambahan langsung membiayai restock. Saldo ini belum memperhitungkan pengeluaran lain atau penarikan pemilik.</p>
 {cash.unassigned>0&&<p className="stock-warning">{cash.unassigned} catatan barang masuk belum memiliki sumber dana. Lengkapi melalui edit barang masuk agar saldo kas akurat.</p>}
 {cash.balance<0&&<p className="stock-warning">Restock melebihi uang penjualan yang diterima. Periksa penerimaan dan sumber dana barang masuk.</p>}
 </section>;
}
