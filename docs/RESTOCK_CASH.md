# Restock dan kas penjualan

Barang masuk memiliki sumber dana Kas penjualan (`sales`) atau Modal tambahan (`capital`). Biaya restock adalah jumlah × modal/pcs. Seluruh nominal pembelian diasumsikan sudah dibayar. Modal tambahan langsung membiayai pembelian tersebut, bukan setoran kas bebas.

Saldo kas tersedia = uang penjualan diterima − biaya barang masuk aktif bersumber Kas penjualan, untuk seluruh tanggal. Nilai penjualan dan profit tidak berubah karena restock. Piutang belum masuk kas; kelebihan tanpa kembalian termasuk uang diterima. Saldo belum memperhitungkan pengeluaran lain atau penarikan pemilik.

Catatan lama memiliki sumber dana NULL dan ditampilkan sebagai Belum ditentukan; tidak otomatis dianggap memakai kas atau modal tambahan. Ringkasan memperingatkan jumlah catatan tersebut. Sumber dana wajib dipilih pada pembuatan/edit melalui aplikasi.

Edit, soft delete, dan restore menghitung ulang saldo dari catatan aktif tanpa menggandakan biaya. Penghapusan adalah koreksi catatan, bukan transaksi pengembalian uang. Saldo negatif tetap ditampilkan dengan peringatan dan tidak memblokir pencatatan; ini memungkinkan koreksi data historis. Filter tanggal stok/transaksi tidak membatasi kartu kas.

Migrasi 009_stock_funding.sql menambahkan kolom nullable funding_source dengan CHECK. Inisialisasi database runtime menjalankan DDL idempoten yang sama. Migrasi 001–009 diperlukan untuk database baru.

Validasi: unit perhitungan kas, pembayaran parsial/utang/kelebihan, modal tambahan, legacy, edit/hapus/restore; mock query persistensi owner-scoped; TypeScript dan build produksi. Pengujian query bukan pengujian PostgreSQL live.
