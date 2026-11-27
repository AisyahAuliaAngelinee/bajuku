"use client";
import { notify, useFeedbackState } from "./toaster";
import PaginatedTable from "./paginated-table";
import { localToday } from "@/lib/local-time";
import { useLocalTime } from "./use-local-time";
import { Button, Modal, Dialog, Select, Fade, AlertDialog } from "./controls";
import { TableLoading, MetricsLoading } from "./table-loading";
import { addDemoHistory } from "@/lib/history";
import { SortHeading } from "./sort-heading";
import { sortRows, type SortState } from "@/lib/sorting";
import { invoicePrefix, formatInvoice } from "@/lib/invoice";
import { productKey, latestStockPrice } from "@/lib/inventory";
import { useState, useTransition, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
	Shirt,
	LayoutDashboard,
	ReceiptText,
	Plus,
	Search,
	ArrowUpRight,
	Package,
	Wallet,
	TrendingUp,
	Pencil,
	Trash2,
	X,
	ChevronRight,
	CalendarDays,
	Download,
	RefreshCw,
	Eye,
} from "lucide-react";
import {
	totals,
	paymentSummary,
	transactionSchema,
	type Transaction,
	type TransactionInput,
} from "@/lib/transactions";
import {
	mutateTransaction,
	removeTransaction,
	previewInvoice,
} from "../actions";
import { Alert, AlertTitle, AlertDescription } from "./alert";
import { CircleAlert } from "lucide-react";
import SalesChart from "./sales-chart";
import Inventory from "./inventory";
import {filterTransactions} from "@/lib/transaction-filters";
import PaymentSummaryCard from "./payment-summary-card";
import CashSummary from "./cash-summary";
import Outgoing from "./outgoing";
import Sidebar, { menus, type MenuId } from "./sidebar";
import type { StockMovement } from "@/lib/inventory";
const rupiah = (n: number) =>
	new Intl.NumberFormat("id-ID", {
		style: "currency",
		currency: "IDR",
		maximumFractionDigits: 0,
	}).format(n);
const fresh = (date = ""): TransactionInput => ({
	date,
	invoice: "",
	product: "",
	variant: "",
	quantity: 1,
	price: 0,
	cost: 0,
	payment: "Tunai",
	notes: "",
	imageId: "",
});
export default function Dashboard({
	initialRows,
	initialStock = [],
	name,
	image,
	demo = false,
	logout,
}: {
	initialRows: Transaction[];
	initialStock?: StockMovement[];
	name: string;
	image?: string;
	demo?: boolean;
	logout?: React.ReactNode;
}) {
	const { today, timeZone, greeting } = useLocalTime();
	const [demoStock, setDemoStock] = useState(initialStock);
	const stock = demo ? demoStock : initialStock;
	const [sort, setSort] = useState<SortState>({
		key: "createdAt",
		direction: "desc",
	});
	const [reservation, setReservation] = useState({
			invoice: "",
			proof: "",
			key: "",
		}),
		[invoiceBusy, setInvoiceBusy] = useState(false);
	const demoCounters = useRef<Record<string, number>>({});
	const [demoReady, setDemoReady] = useState(false);
	const [collapsed, setCollapsed] = useState(false),
		[activeMenu, setActiveMenu] = useState<MenuId>("overview");
	useEffect(() => {
		const sync = () => {
			const id = window.location.hash.slice(1);
			setActiveMenu(
				menus.some((m) => m.id === id) ? (id as MenuId) : "overview",
			);
		};
		sync();
		window.addEventListener("hashchange", sync);
		return () => window.removeEventListener("hashchange", sync);
	}, []);
	const router = useRouter(),
		[localRows, setLocalRows] = useState(initialRows),
		[dateFrom,setDateFrom]=useState(""),
		[dateTo,setDateTo]=useState(""),
		[search, setSearch] = useState(""),
		[open, setOpen] = useState(false),
		[editing, setEditing] = useState<string>(),
		[draft, setDraft] = useState(fresh()),
		[receivedInput,setReceivedInput]=useState<number|null>(null),
		[error, setError] = useFeedbackState("error"),
		[toast, setToast] = useFeedbackState(),
		[pending, start] = useTransition();
	useEffect(() => {
		if (!demo) return;
		try {
			const saved = sessionStorage.getItem("bajuku-demo-data");
			if (saved) {
				const data = JSON.parse(saved);
				setLocalRows(data.rows);
				setDemoStock(data.stock);
			} else {
				setLocalRows(initialRows.map((r) => ({ ...r, date: localToday() })));
			}
		} catch {}
		setDemoReady(true);
	}, [demo]);
	useEffect(() => {
		if (demo && demoReady)
			sessionStorage.setItem(
				"bajuku-demo-data",
				JSON.stringify({ rows: localRows, stock: demoStock }),
			);
	}, [demo, demoReady, localRows, demoStock]);
	useEffect(() => {
		if (!demo) return;
		const sync = () => {
			const saved = JSON.parse(
				sessionStorage.getItem("bajuku-demo-data") || "null",
			);
			if (saved) {
				setLocalRows(saved.rows);
				setDemoStock(saved.stock);
			}
		};
		window.addEventListener("baju-data-changed", sync);
		return () => window.removeEventListener("baju-data-changed", sync);
	}, [demo]);
	const [imageFile, setImageFile] = useState<File | null>(null),
		[imagePreview, setImagePreview] = useState("");
	useEffect(() => {
		if (!imageFile) {
			setImagePreview("");
			return;
		}
		const url = URL.createObjectURL(imageFile);
		setImagePreview(url);
		return () => URL.revokeObjectURL(url);
	}, [imageFile]);
	function chooseImage(file?: File) {
		setError("");
		if (!file) {
			setImageFile(null);
			return;
		}
		if (
			!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
			file.size > 3 * 1024 * 1024
		) {
			setImageFile(null);
			setError("Gunakan JPG, PNG, atau WebP maksimal 3 MB.");
			return;
		}
		setImageFile(file);
	}
	const [deleting, setDeleting] = useState<Transaction | null>(null);
	const [detail, setDetail] = useState<Transaction | null>(null);
	const [exporting, setExporting] = useState<"xlsx" | "pdf" | null>(null);
	async function exportFile(format: "xlsx" | "pdf") {
		setExporting(format);
		notify("Menyiapkan file " + format.toUpperCase() + "...", "info");
		try {
			const { downloadBookkeeping } = await import("@/lib/export-bookkeeping");
			await downloadBookkeeping(
				format,
				filtered,
				{ name, date:"", dateFrom, dateTo, search, timeZone },
				demo,
				sort,
			);
			setToast(`File ${format.toUpperCase()} siap diunduh.`);
		} catch {
			setError("Unduhan gagal. Silakan coba lagi.");
		} finally {
			setExporting(null);
		}
	}
	const invalidRange=!!dateFrom&&!!dateTo&&dateFrom>dateTo;
	const rows = demo ? localRows : initialRows;
	const filtered = sortRows(
		filterTransactions(rows,{dateFrom,dateTo,search}),
		sort,
		(r, k) =>
			k === "product"
				? `${r.product} ${r.invoice}`
				: k === "revenue"
					? r.price * r.quantity
					: k === "profit"
						? (r.price - r.cost) * r.quantity
						: (r[
								k as
									| "createdAt"
									| "invoice"
									| "date"
									| "quantity"
									| "price"
									| "cost"
									| "payment"
							] ?? ""),
	);
	const total = draft.price * draft.quantity,
		entry: TransactionInput = {
			...draft,
			amountReceived: receivedInput ?? (draft.payment === "Utang" ? 0 : total),
		},
		summary = totals(filtered),
		receipt = paymentSummary(entry);
	const catalog = stock.filter((r) => r.direction === "in");
	const modelOptions = [...new Set(catalog.map((r) => r.product))];
	const variantOptions = [
		...new Set(
			catalog.filter((r) => r.product === draft.product).map((r) => r.variant),
		),
	];
	const selectedKey = productKey(draft.product, draft.variant);
	const catalogValid = catalog.some(
		(r) => productKey(r.product, r.variant) === selectedKey,
	);
	const selectedStock = latestStockPrice(catalog, draft.product, draft.variant);
	const priceReady = editing
		? true
		: selectedStock?.price != null && selectedStock?.cost != null;
	useEffect(() => {
		if (open && !editing)
			setDraft((d) => ({
				...d,
				price: selectedStock?.price ?? 0,
				cost: selectedStock?.cost ?? 0,
			}));
	}, [open, editing, selectedStock?.price, selectedStock?.cost]);
	useEffect(() => {
		if (!open || editing || !catalogValid) {
			setReservation({ invoice: "", proof: "", key: "" });
			setInvoiceBusy(false);
			return;
		}
		let active = true;
		setInvoiceBusy(true);
		setReservation({ invoice: "", proof: "", key: "" });
		if (demo) {
			const prefix = invoicePrefix(draft.product, draft.variant);
			const max = Math.max(
				demoCounters.current[prefix] || 0,
				...rows
					.filter((r) => r.invoice.startsWith(prefix + "-"))
					.map((r) => Number(r.invoice.split("-").pop()) || 0),
			);
			try {
				const invoice = formatInvoice(prefix, max + 1);
				demoCounters.current[prefix] = max + 1;
				setReservation({ invoice, proof: "demo", key: selectedKey });
			} catch {
				setError("Nomor model dan varian sudah mencapai 999.");
			}
			setInvoiceBusy(false);
			return;
		}
		previewInvoice(draft.product, draft.variant)
			.then((result) => {
				if (!active) return;
				if (result.invoice)
					setReservation({
						invoice: result.invoice,
						proof: result.proof,
						key: selectedKey,
					});
				else setError(result.error || "Preview nota gagal.");
				setInvoiceBusy(false);
			})
			.catch(() => {
				if (active) {
					setError("Preview nota gagal. Coba pilih ulang model.");
					setInvoiceBusy(false);
				}
			});
		return () => {
			active = false;
		};
		// Reserve only when opening a new form or changing its product/variant.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, editing, draft.product, draft.variant, catalogValid, demo]);
	useEffect(() => {
		if (toast) {
			const timer = setTimeout(() => setToast(""), 3500);
			return () => clearTimeout(timer);
		}
	}, [toast]);
	function begin(row?: Transaction) {
		setImageFile(null);
		setReceivedInput(row?paymentSummary(row).received:null);
		setDraft(row ? { ...row } : fresh(localToday()));
		setEditing(row?.id);
		setError("");
		setOpen(true);
	}
	function change(key: keyof TransactionInput, value: string | number) {
		setDraft((d) => ({ ...d, [key]: value }));
	}
	function save(e: React.FormEvent) {
		e.preventDefault();
		if (
			!editing &&
			(!priceReady ||
				!catalogValid ||
				invoiceBusy ||
				reservation.key !== selectedKey ||
				!reservation.invoice)
		) {
			setError(
				"Pilih model dan varian barang masuk, lalu tunggu preview nota.",
			);
			return;
		}
		if (!transactionSchema.safeParse(entry).success) {
			setError(
				"Periksa tanggal, jumlah, nama baju, harga, dan uang diterima.",
			);
			return;
		}
		start(async () => {
			notify("Menyimpan data...", "info");
			try {
				if (demo) {
					const data = {
						...entry,
						createdAt: editing
							? rows.find((r) => r.id === editing)?.createdAt
							: new Date().toISOString(),
						invoice: editing ? draft.invoice : reservation.invoice,
					};
					const rowId = editing || crypto.randomUUID();
					addDemoHistory("sale", editing ? "updated" : "created", {
						...data,
						id: rowId,
					});
					setLocalRows((prev) =>
						editing
							? prev.map((r) =>
									r.id === editing ? { ...data, id: editing } : r,
								)
							: [{ ...data, id: rowId }, ...prev],
					);
					setDateFrom("");setDateTo("");setSort({key:"createdAt",direction:"desc"});
					setOpen(false);
					setToast("Transaksi demo tersimpan.");
					return;
				}
				let imageId = draft.imageId;
				if (imageFile) {
					const data = new FormData();
					data.append("image", imageFile);
					const response = await fetch("/api/images", {
						method: "POST",
						body: data,
					});
					const result = (await response.json()) as {
						id: string;
						error?: string;
					};
					if (!response.ok) {
						setError(result.error || "Gambar gagal diunggah.");
						return;
					}
					imageId = result.id;
				}
				const result = await mutateTransaction(
					{
						...entry,
						imageId,
						invoice: editing ? draft.invoice : reservation.invoice,
					},
					editing,
					reservation.proof,
				);
				if (result.error) {
					setError(result.error);
					return;
				}
				router.refresh();
				setDateFrom("");setDateTo("");setSort({key:"createdAt",direction:"desc"});
				setOpen(false);
				setImageFile(null);
				setToast(
					editing ? "Transaksi diperbarui." : "Transaksi berhasil dicatat.",
				);
			} catch {
				setError("Transaksi gagal disimpan. Silakan coba lagi.");
			}
		});
	}
	function remove(row: Transaction) {
		start(async () => {
			try {
				if (demo) {
					addDemoHistory("sale", "deleted", row);
					setLocalRows((prev) => prev.filter((r) => r.id !== row.id));
				} else {
					const result = await removeTransaction(row.id);
					if (result.error) {
						setError(result.error);
						return;
					}
					router.refresh();
				}
				setDeleting(null);
				setToast("Transaksi dipindahkan ke History.");
			} catch {
				setError("Transaksi gagal dihapus. Silakan coba lagi.");
			}
		});
	}
	const [refreshRequested, setRefreshRequested] = useState(false);
	useEffect(() => {
		if (refreshRequested && !pending) {
			if (!error) notify("Pemuatan ulang selesai.");
			setRefreshRequested(false);
		}
	}, [refreshRequested, pending, error]);
	return (
		<div className="page-shell">
			<div className="page-workspace">
				<header className="topbar">
					<span>
						Pembukuan <ChevronRight size={14} />{" "}
						<b>{menus.find((m) => m.id === activeMenu)?.label}</b>
					</span>
					<span className="top-status">
						<i /> {demo ? "Mode demo" : "Workspace pribadi"}
					</span>
				</header>
				<main className="content" id="overview">
					{demo && (
						<div className="demo-banner">
							Data contoh · Perubahan demo tersimpan selama sesi browser ini.
							<a href="/login">
								Ke halaman login <ArrowUpRight size={14} />
							</a>
						</div>
					)}
					<div className="heading">
						<div>
							<span className="eyebrow">BAJU THIEO</span>
							<h1>
								{greeting}, {name} <span className="greeting-emoji">🫰🏻</span>
							</h1>
							<p className="heading-subtitle">Penjualan, lebih tertata.</p>
						</div>
						<div className="heading-actions">
							<Button
								className="secondary"
								disabled={pending}
								onClick={() => {
									notify("Memuat ulang data...", "info");
									setRefreshRequested(true);
									start(() => router.refresh());
								}}>
								<RefreshCw size={16} />
								Muat ulang
							</Button>
						</div>
					</div>
					{pending ? <MetricsLoading stock/> : <CashSummary sales={rows} stock={stock}/>}
					<SalesChart rows={rows} loading={pending} />
					<Inventory
						movements={stock}
						onStockChange={setDemoStock}
						loading={pending}
						sales={rows}
						demo={demo}
						onEditSale={(id) => {
							const row = rows.find((r) => r.id === id);
							if (row) begin(row);
						}}
						onDeleteSale={(id) => {
							const row = rows.find((r) => r.id === id);
							if (row) setDeleting(row);
						}}
					/>
					<Outgoing sales={rows} demo={demo} loading={pending} onEdit={id=>{const row=rows.find(r=>r.id===id);if(row)begin(row)}} onDelete={id=>{const row=rows.find(r=>r.id===id);if(row)setDeleting(row)}}/>{pending ? (
						<MetricsLoading />
					) : (
						<section className="metrics">
							<article>
								<div className="metric-label">
									Total penjualan <Wallet size={18} />
								</div>
								<h2>{rupiah(summary.revenue)}</h2>
								<span>{filtered.length} baris transaksi tercatat</span>
							</article>
							<article>
								<div className="metric-label">
									Baju terjual <Shirt size={18} />
								</div>
								<h2>
									{summary.pieces}
									<small>pcs</small>
								</h2>
								<span>Jumlah barang yang terjual</span>
							</article>
							<article>
								<div className="metric-label">
									Total modal <Package size={18} />
								</div>
								<h2>{rupiah(summary.cost)}</h2>
								<span>Modal barang yang terjual</span>
							</article>
							<article className="profit-card">
								<div className="metric-label">
									Profit <TrendingUp size={18} />
								</div>
								<h2>{rupiah(summary.profit)}</h2>
								<span>
									Penjualan − modal barang terjual · sebelum biaya operasional
								</span>
							</article>
						</section>
					)}
					<section
						className="transactions daily-transactions"
						id="transactions">
						<div className="table-heading">
							<div>
								<h2>
									Transaksi harian <span>{filtered.length}</span>
								</h2>
								<p>Setiap penjualan, lengkap dengan harga dan modalnya.</p>
							</div>
						</div>
						<div className="period transaction-date-filter">
						<div>
							<CalendarDays size={17} />
<span>{dateFrom||dateTo?"Rentang tanggal transaksi":"Semua tanggal"}</span>
 <label>Dari <input aria-label="Tanggal awal transaksi" type="date" value={dateFrom} max={dateTo||undefined} onChange={e=>setDateFrom(e.target.value)}/></label>
 <label>Sampai <input aria-label="Tanggal akhir transaksi" type="date" value={dateTo} min={dateFrom||undefined} onChange={e=>setDateTo(e.target.value)}/></label>
 <Button onClick={()=>{const day=localToday();setDateFrom(day);setDateTo(day)}}>Hari ini</Button>
 <Button onClick={()=>{setDateFrom("");setDateTo("")}}>Semua tanggal</Button>
						</div>
						<small>Zona waktu {timeZone || "perangkat"} · IDR</small>
					</div>
					{invalidRange&&<p className="error" role="alert">Tanggal akhir harus sama atau setelah tanggal awal.</p>}
<div className="transaction-toolbar">
							<div className="download-actions">
								<Button className="primary" onClick={() => begin()}>
									<Plus size={18} />
									Catat transaksi
								</Button>
								<Button
									className="secondary"
									disabled={exporting !== null||invalidRange}
									onClick={() => exportFile("xlsx")}>
									<Download size={15} />
									{exporting === "xlsx" ? "Menyiapkan..." : "Excel (.xlsx)"}
								</Button>
								<Button
									className="secondary"
									disabled={exporting !== null||invalidRange}
									onClick={() => exportFile("pdf")}>
									<Download size={15} />
									{exporting === "pdf" ? "Menyiapkan..." : "PDF"}
								</Button>
							</div>
							<label className="search">
								<Search size={17} />
								<input
									aria-label="Cari transaksi"
									placeholder="Cari baju, nota, atau ukuran..."
									value={search}
									onChange={(e) => setSearch(e.target.value)}
								/>
							</label>
						</div>
						<div className="table-scroll" aria-busy={pending}>
							{pending && <TableLoading />}
							<PaginatedTable
								demo={demo}
								label="Transaksi harian"
								resetKey={JSON.stringify([dateFrom,dateTo, search, sort])}>
								<thead>
									<tr>
										<SortHeading
											label="KODE NOTA"
											column="invoice"
											sort={sort}
											onSort={setSort}
										/>
										<SortHeading
											label="PRODUK"
											column="product"
											sort={sort}
											onSort={setSort}
										/>
										<SortHeading
											label="TANGGAL"
											column="date"
											sort={sort}
											onSort={setSort}
										/>
										<SortHeading
											label="QTY"
											column="quantity"
											sort={sort}
											onSort={setSort}
										/>
										<SortHeading
											label="HARGA / PCS"
											column="price"
											sort={sort}
											onSort={setSort}
										/>
										<SortHeading
											label="HARGA TOTAL"
											column="revenue"
											sort={sort}
											onSort={setSort}
										/>
										<SortHeading
											label="PEMBAYARAN"
											column="payment"
											sort={sort}
											onSort={setSort}
										/>
										<th>AKSI</th>
									</tr>
								</thead>
								<tbody>
									{filtered.map((r) => (
										<tr
											key={r.id}
											data-record-label={`${r.product} ${r.invoice}`}
											data-records={`sale:${r.id}`}>
											<td className="invoice-cell">{r.invoice || "—"}</td>
											<td>
												<div className="product">
													<span>
														{r.imageId ? (
															<a
																href={`/api/images/${r.imageId}`}
																target="_blank"
																rel="noreferrer"
																aria-label={`Lihat gambar ${r.product}`}>
																<img
																	className="product-image"
																	src={`/api/images/${r.imageId}`}
																	alt={r.product}
																/>
															</a>
														) : (
															<Shirt size={20} />
														)}
													</span>
													<div>
														<strong>{r.product}</strong>
														<span className="variant-badge">
															{r.variant || "Tanpa varian"}
														</span>
													</div>
												</div>
											</td>
											<td className="date-cell">
												{r.date.split("-").reverse().join("/")}
											</td>
											<td>
												{r.quantity}
												<small className="unit"> pcs</small>
											</td>
											<td>{rupiah(r.price)}</td>
											<td>
												<strong>{rupiah(r.price * r.quantity)}</strong>
											</td>
											<td>
												<span className="payment">{r.payment}</span>
											</td>
											<td>
												<div className="row-actions">
													<Button
														aria-label={`Detail ${r.product}`}
														title="Lihat detail"
														onClick={() => setDetail(r)}>
														<Eye size={16} />
													</Button>
													<Button
														aria-label={`Edit ${r.product}`}
														title="Edit"
														onClick={() => begin(r)}
														disabled={pending}>
														<Pencil size={15} />
													</Button>
													<Button
														aria-label={`Hapus ${r.product}`}
														title="Hapus"
														onClick={() => setDeleting(r)}
														disabled={pending}>
														<Trash2 size={15} />
													</Button>
												</div>
											</td>
										</tr>
									))}
								</tbody>
							</PaginatedTable>
							{!filtered.length && (
								<div className="empty">
									<ReceiptText size={32} />
									<h3>
										{search
											? "Tidak ada hasil pencarian"
											: "Belum ada transaksi"}
									</h3>
									<p>
										{search
											? "Coba nama produk atau nomor nota lainnya."
											: "Mulai dari penjualan pertamamu hari ini."}
									</p>
								</div>
							)}
						</div>
						{filtered.length > 0 && (
							<div className="table-footer">
								<span>
									{filtered.length} transaksi sesuai filter
									{search ? " · hasil pencarian" : ""}
								</span>
								<span>Harga & modal dalam rupiah per pcs</span>
							</div>
						)}
					</section>
					<div className="footnote">
						<span>
							<i /> Catatan yang rapi dimulai dari satu transaksi.
						</span>
						<span>
							Profit belum termasuk ongkir, biaya admin, dan operasional.
						</span>
					</div>
				</main>
			</div>
			<Modal
				open={!!detail}
				onOpenChange={(value) => {
					if (!value) setDetail(null);
				}}>
				<div className="modal-head">
					<div>
						<span className="eyebrow">BUKU PENJUALAN</span>
						<Dialog.Title>Detail transaksi</Dialog.Title>
					</div>
					<Button
						className="icon-button"
						aria-label="Tutup detail"
						onClick={() => setDetail(null)}>
						<X size={22} />
					</Button>
				</div>
				{detail && (
					<>
						<dl className="transaction-detail">
							{[
								["Kode nota", detail.invoice || "—"],
								["Produk", detail.product],
								["Ukuran / warna", detail.variant || "Tanpa varian"],
								["Tanggal", detail.date.split("-").reverse().join("/")],
								["Qty", `${detail.quantity} pcs`],
								["Harga / pcs", rupiah(detail.price)],
								["Modal / pcs", rupiah(detail.cost)],
								["Harga total", rupiah(detail.price * detail.quantity)],
								["Total modal", rupiah(detail.cost * detail.quantity)],
								["Pembayaran", detail.payment],
 ["Uang diterima",rupiah(paymentSummary(detail).received)],
 ["Sisa utang",rupiah(paymentSummary(detail).debt)],
 ["Kelebihan tanpa kembalian",rupiah(paymentSummary(detail).extra)],
 ["Status pembayaran",paymentSummary(detail).status],
								["Catatan", detail.notes || "—"],
							].map(([label, value]) => (
								<div key={label}>
									<dt>{label}</dt>
									<dd>
										{label === "Ukuran / warna" ? (
											<span className="variant-badge">{value}</span>
										) : (
											value
										)}
									</dd>
								</div>
							))}
						</dl>
						{detail.imageId && (
							<a
								href={`/api/images/${detail.imageId}`}
								target="_blank"
								rel="noreferrer">
								<img
									className="detail-image"
									src={`/api/images/${detail.imageId}`}
									alt={`Gambar ${detail.product}`}
								/>
							</a>
						)}
						<div className="modal-footer">
							<Button className="secondary" onClick={() => setDetail(null)}>
								Tutup
							</Button>
						</div>
					</>
				)}
			</Modal>
			<Modal open={open} onOpenChange={setOpen} busy={pending}>
				<form onSubmit={save}>
					<div className="modal-head">
						<div>
							<span className="eyebrow">BUKU PENJUALAN</span>
							<Dialog.Title>
								{editing ? "Edit transaksi" : "Catat transaksi baru"}
							</Dialog.Title>
						</div>
						<Button
							type="button"
							className="icon-button"
							aria-label="Tutup"
							disabled={pending}
							onClick={() => setOpen(false)}>
							<X size={22} />
						</Button>
					</div>
					<div className="form-grid">
						<label>
							Tanggal
							<input
								required
								type="date"
								value={draft.date}
								onChange={(e) => change("date", e.target.value)}
							/>
						</label>
						<label>
							<span>
								No. nota <small>(otomatis)</small>
							</span>
							<input
								readOnly
								value={
									editing
										? draft.invoice || "Nota lama tanpa nomor"
										: reservation.key === selectedKey
											? reservation.invoice
											: invoiceBusy
												? "Menyiapkan nota..."
												: "Pilih model dan varian"
								}
							/>
						</label>
						<label className="full">
							Nama / model baju
							<Select
								label="Nama / model baju"
								disabled={!modelOptions.length && !editing}
								value={draft.product}
								onValueChange={(value) => {
									setError("");
									setDraft((d) => ({
										...d,
										product: value,
										variant:
											catalog.find((r) => r.product === value)?.variant || "",
									}));
								}}
								options={[
									...new Set([
										...modelOptions,
										...(editing ? [draft.product] : []),
									]),
								]
									.filter(Boolean)
									.map((value) => ({ value, label: value }))}
							/>
							{!modelOptions.length && (
								<small>Catat barang masuk terlebih dahulu.</small>
							)}
						</label>
						<label>
							Ukuran / warna
							<Select
								label="Ukuran / warna"
								disabled={!draft.product}
								value={draft.variant || "__none__"}
								onValueChange={(value) => {
									change("variant", value === "__none__" ? "" : value);
								}}
								options={[
									...new Set([
										...variantOptions,
										...(editing ? [draft.variant] : []),
									]),
								].map((value) => ({
									value: value || "__none__",
									label: value || "Tanpa varian",
								}))}
							/>
						</label>
						<label>
							Jumlah (pcs)
							<input
								required
								type="number"
								min="1"
								max="10000"
								step="1"
								value={Number.isNaN(draft.quantity) ? "" : draft.quantity}
								onChange={(e) =>
									change(
										"quantity",
										e.target.value === "" ? NaN : Number(e.target.value),
									)
								}
							/>
						</label>
						<label>
							Harga jual total (Rp)
<input disabled readOnly aria-label="Harga jual total (Rp)" value={Number.isFinite(total)?rupiah(total):"—"}/>
							<small>
								{editing
									? "Total harga barang untuk semua pcs. Uang dari pembeli dicatat pada Uang diterima."
									: `Otomatis ${rupiah(selectedStock?.price ?? 0)} × jumlah pcs. Uang dari pembeli dicatat pada Uang diterima.`}
							</small>
						</label>
						<label>
							Pembayaran
							<Select
								label="Pembayaran"
								value={draft.payment}
								onValueChange={(value) => change("payment", value)}
								options={[
									"Tunai",
									"Transfer bank",
									"QRIS",
									"E-wallet",
									"Kartu",
									"Utang",
								].map((value) => ({ value, label: value }))}
							/>
						</label>
<label className="full">Uang diterima (Rp)
 <input required type="number" min="0" max="100000000000000" step="1" inputMode="numeric" value={Number.isFinite(receipt.received)?receipt.received:""} onChange={e=>setReceivedInput(e.target.value===""?NaN:Number(e.target.value))}/>
 <small>Masukkan uang yang disimpan dari pembeli setelah kembalian, jika ada. Isi 0 jika belum dibayar; kelebihan yang disimpan dicatat sebagai tambahan tanpa kembalian.</small>
 </label>
 {receipt.debt>0&&<p className="full stock-help">Masih ada sisa utang. Tulis nama pembeli dan jatuh tempo di catatan agar mudah ditagih. Saat dilunasi, edit Uang diterima menjadi total pembayaran yang sudah diterima.</p>}
						{!priceReady && (
							<Alert className="full" variant="destructive">
								<CircleAlert size={18} />
								<AlertTitle>Harga barang belum lengkap</AlertTitle>
								<AlertDescription>
									Lengkapi harga dan modal pada barang masuk terlebih dahulu.
								</AlertDescription>
							</Alert>
						)}
						<label className="full">
							<span>
								Catatan <small>(opsional)</small>
							</span>
							<textarea
								rows={3}
								maxLength={500}
								value={draft.notes}
								onChange={(e) => change("notes", e.target.value)}
								placeholder="Catatan penjualan"
							/>
						</label>
						<div className="full image-field">
							<label>
								<span>
									Gambar transaksi <small>(opsional)</small>
								</span>
								<input
									key={`${editing}-${open}-${draft.imageId}`}
									disabled={pending || demo}
									type="file"
									accept="image/jpeg,image/png,image/webp"
									onChange={(e) => chooseImage(e.target.files?.[0])}
								/>
								<small>JPG, PNG, atau WebP · maksimal 3 MB</small>
							</label>
							{(imagePreview || draft.imageId) && (
								<div className="image-preview">
									<img
										src={imagePreview || `/api/images/${draft.imageId}`}
										alt="Pratinjau gambar transaksi"
									/>
									<Button
										type="button"
										className="secondary"
										disabled={pending}
										onClick={() => {
											setImageFile(null);
											change("imageId", "");
										}}>
										Lepas gambar
									</Button>
								</div>
							)}
						</div>
					</div>
					<PaymentSummaryCard row={entry}/>
					{error && (
						<p className="error" role="alert">
							{error}
						</p>
					)}
					<div className="modal-footer">
						<Button
							type="button"
							className="secondary"
							disabled={pending}
							onClick={() => setOpen(false)}>
							Batal
						</Button>
						<Button
							className="primary"
							disabled={
								pending ||
								(!editing &&
									(invoiceBusy ||
										!priceReady ||
										!catalogValid ||
										reservation.key !== selectedKey ||
										!reservation.invoice))
							}>
							{pending
								? "Menyimpan..."
								: editing
									? "Simpan perubahan"
									: "Simpan transaksi"}
						</Button>
					</div>
				</form>
			</Modal>
			<AlertDialog.Root
				open={!!deleting}
				onOpenChange={(value) => {
					if (!pending && !value) setDeleting(null);
				}}>
				<AlertDialog.Portal>
					<AlertDialog.Overlay className="modal-overlay" />
					<AlertDialog.Content className="modal-content confirm-modal">
						<AlertDialog.Title>Hapus transaksi?</AlertDialog.Title>
						<AlertDialog.Description>
							Transaksi {deleting?.product} akan dipindahkan ke History selama
							30 hari dan dapat dipulihkan. Total stock akan dihitung ulang.
						</AlertDialog.Description>
						<div className="modal-footer">
							<AlertDialog.Cancel asChild>
								<Button className="secondary" disabled={pending}>
									Batal
								</Button>
							</AlertDialog.Cancel>
							<Button
								className="primary danger"
								disabled={pending}
								onClick={() => deleting && remove(deleting)}>
								{pending ? "Menghapus..." : "Hapus transaksi"}
							</Button>
						</div>
					</AlertDialog.Content>
				</AlertDialog.Portal>
			</AlertDialog.Root>
		</div>
	);
}
