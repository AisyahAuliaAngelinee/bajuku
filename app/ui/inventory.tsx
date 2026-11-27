"use client";
import {cashMoney} from "./cash-summary";
import {cashSummary,restockCost,fundingLabel} from "@/lib/cash";
import { notify, useFeedbackState } from "./toaster";
import PaginatedTable from "./paginated-table";
import { localToday } from "@/lib/local-time";
import { useLocalTime } from "./use-local-time";
import { Button, Modal, Dialog, Select, Fade, AlertDialog } from "./controls";
import { TableLoading, MetricsLoading } from "./table-loading";
import { addDemoHistory } from "@/lib/history";
import { SortHeading } from "./sort-heading";
import { sortRows, type SortState } from "@/lib/sorting";
import { Fragment, useState, useTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
	Plus,
	Pencil,
	Trash2,
	X,
	Package,
	RefreshCw,
	ChevronDown,
	ChevronRight,
	TrendingUp,
	TrendingDown,
	Minus,
} from "lucide-react";
import {
	groupProducts,
	dailyInventory,
	totalStock,
	inventorySummary,
	inventoryHistory,
	stockSchema,
	productKey,
	type StockMovement,
	type StockInput,
} from "@/lib/inventory";
import { type Transaction } from "@/lib/transactions";
import { mutateStock, removeStock } from "../actions";
const fresh = (date = ""): StockInput => ({
	date,
	product: "",
	variant: "",
	quantity: 1,
	direction: "in",
	fundingSource: "sales",
	notes: "",
	price: 0,
	cost: 0,
	imageId: "",
});
export default function Inventory({
	movements,
	sales,
	demo = false,
	onEditSale,
	onDeleteSale,
	onStockChange,
	loading = false,
}: {
	loading?: boolean;
	movements: StockMovement[];
	sales: Transaction[];
	demo?: boolean;
	onStockChange?: (rows: StockMovement[]) => void;
	onEditSale: (id: string) => void;
	onDeleteSale: (id: string) => void;
}) {
	const { today } = useLocalTime();
 const [selectedDate,setSelectedDate]=useState("");const day=selectedDate||today||"0000-00-00";
	const [localMovements, setLocalMovements] = useState(movements);
	const stock = demo ? localMovements : movements;
	const [managing, setManaging] = useState<{
		product: string;
		variant?: string;
	} | null>(null);
	useEffect(() => {
		if (demo) setLocalMovements(movements);
	}, [demo, movements]);
	const router = useRouter(),
		[search, setSearch] = useState(""),
		[deleting, setDeleting] = useState<StockMovement | null>(null),
		[draft, setDraft] = useState(fresh()),
		[editing, setEditing] = useState<string>(),
		[open, setOpen] = useState(false),
		[error, setError] = useFeedbackState("error"),
		[message, setMessage] = useFeedbackState(),
		[pending, start] = useTransition();

	const [imageFile, setImageFile] = useState<File | null>(null),
		[imagePreview, setImagePreview] = useState(""),
		[imageInputKey, setImageInputKey] = useState(0);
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
			file.size > 3 * 1024 * 1024 ||
			!file.size
		) {
			setImageFile(null);
			setImageInputKey((k) => k + 1);
			setError("Gunakan JPG, PNG, atau WebP maksimal 3 MB.");
			return;
		}
		setImageFile(file);
	}
	const [productSort, setProductSort] = useState<SortState>({
		key: "createdAt",
		direction: "desc",
	});
	const products = dailyInventory(stock, sales, day),
		matches = (r: { product: string; variant: string }) =>
			`${r.product} ${r.variant}`.toLowerCase().includes(search.toLowerCase()),
		visible = sortRows(
			products.filter(matches),
			productSort,
			(r, k) => r[k as keyof typeof r],
		);
	const [expandedGroups, setExpandedGroups] = useState<string[]>([]);
	const matchesManaged = (r: { product: string; variant: string }) =>
		!!managing &&
		(managing.variant === undefined
			? productKey(r.product, "") === productKey(managing.product, "")
			: productKey(r.product, r.variant) ===
				productKey(managing.product, managing.variant));
	const grouped = groupProducts(visible);
	const allTimeStock=totalStock(stock,sales);
 const availableCash=cashSummary(sales,stock.filter(r=>r.id!==editing)).balance;
 const projectedCash=availableCash-(draft.fundingSource==="sales"?restockCost(draft):0);
	const incoming = products.reduce((n, p) => n + p.incoming, 0),
		outgoing = products.reduce((n, p) => n + p.outgoing, 0),
		negative = products.some((p) => p.balance < 0);
	function begin(row?: StockMovement) {
		setImageFile(null);
		setImageInputKey((k) => k + 1);
		setManaging(null);
		setDraft(
			row
				? {
						...row,
						price: row.price ?? 0,
						cost: row.cost ?? 0,
						direction: "in",
					}
				: fresh(day),
		);
		setEditing(row?.id);
		setError("");
		setOpen(true);
	}
	function save(e: React.FormEvent) {
		e.preventDefault();
		if (!draft.fundingSource || draft.cost == null || draft.price == null || !stockSchema.safeParse(draft).success) {
			setError("Lengkapi produk, tanggal, jumlah, harga, modal, dan sumber dana.");
			return;
		}
		start(async () => {
			notify("Menyimpan data...", "info");
			try {
				if (demo) {
					const next = editing
						? stock.map((r) =>
								r.id === editing
									? { ...draft, id: editing, createdAt: r.createdAt }
									: r,
							)
						: [
								{
									...draft,
									id: crypto.randomUUID(),
									createdAt: new Date().toISOString(),
								},
								...stock,
							];
					addDemoHistory(
						"stock",
						editing ? "updated" : "created",
						next.find((r) => r.id === (editing || next[0].id))!,
					);
					setLocalMovements(next);
					onStockChange?.(next);
					setOpen(false);
					setMessage("Pergerakan demo tersimpan.");
					return;
				}
				let imageId = draft.imageId || "";
				if (imageFile) {
					const form = new FormData();
					form.append("image", imageFile);
					const response = await fetch("/api/images", {
						method: "POST",
						body: form,
					});
					const result = await response.json();
					if (!response.ok) {
						setError(result.error || "Gambar gagal diunggah.");
						return;
					}
					imageId = result.id;
					setDraft((d) => ({ ...d, imageId }));
					setImageFile(null);
				}
				const result = await mutateStock({ ...draft, imageId }, editing);
				if (result.error) {
					setError(result.error);
					return;
				}
				setOpen(false);
				setMessage("Pergerakan barang tersimpan.");
				router.refresh();
			} catch {
				setError("Gagal menyimpan. Coba lagi.");
			}
		});
	}
	function remove() {
		if (!deleting) return;
		const id = deleting.id;
		start(async () => {
			try {
				if (demo) {
					addDemoHistory("stock", "deleted", deleting);
					const next = stock.filter((r) => r.id !== id);
					setLocalMovements(next);
					onStockChange?.(next);
				} else {
					const result = await removeStock(id);
					if (result.error) {
						setError(result.error);
						setDeleting(null);
						return;
					}
					router.refresh();
				}
				setDeleting(null);
				setMessage("Barang masuk dihapus. Total stock dihitung ulang.");
			} catch {
				setDeleting(null);
				setError("Gagal menghapus barang masuk. Coba lagi.");
			}
		});
	}
	return (
		<section className="inventory-card" id="inventory">
			<div className="section-heading">
				<div>
					<span className="eyebrow">PERSEDIAAN</span>
					<h2>Barang masuk</h2>
					<p>Stok bawaan ditambah barang masuk pada tanggal terpilih.</p>
				</div>
				<Button className="primary" onClick={() => begin()}>
					<Plus size={17} />
					Catat barang masuk
				</Button>
			</div>
			{pending || loading ? (
				<MetricsLoading stock />
			) : (
				<div className="stock-metrics">
					<div>
						<span>Tersedia hari terpilih</span>
						<strong>
							{incoming} <small>pcs</small>
						</strong>
					</div>
					<div>
						<span>Barang keluar</span>
						<strong className="stock-red">
							{outgoing} <small>pcs</small>
						</strong>
					</div>
					<div>
						<span>Total stock · seluruh hari</span>
						<strong
							className={`stock-status ${allTimeStock > 0 ? "stock-up" : allTimeStock < 0 ? "stock-down" : "stock-flat"}`}
							aria-label={`Total stock ${allTimeStock} pcs`}
							title={
								allTimeStock > 0
									? "Stock positif"
									: allTimeStock < 0
										? "Stock kurang"
										: "Stock seimbang"
							}>
							{allTimeStock > 0 ? (
								<TrendingUp aria-hidden="true" size={23} />
							) : allTimeStock < 0 ? (
								<TrendingDown aria-hidden="true" size={23} />
							) : (
								<Minus aria-hidden="true" size={23} />
							)}{" "}
							{Math.abs(allTimeStock)} <small>pcs</small>
						</strong>
					</div>
					<div>
						<span>Produk / varian</span>
						<strong>{products.length}</strong>
					</div>
				</div>
			)}
			<p className="stock-help">Tersedia = sisa stock sebelum tanggal terpilih + barang masuk baru. Kolom Sisa akhir hari adalah sisa setelah penjualan hari tersebut. Kartu Total stock menghitung seluruh hari, tanpa mengikuti filter tanggal. Checkbox hanya memilih barang masuk baru pada tanggal terpilih. Untuk mengoreksi stok bawaan, buka kelola catatan sumber.</p>
			{negative && (
				<p className="stock-warning">
					Ada total stock negatif. Lengkapi catatan stok awal/barang masuk atau
					koreksi pergerakan. Penjualan lama tetap ikut dihitung.
				</p>
			)}
			<div className="period"><label>Tanggal barang masuk <input type="date" aria-label="Tanggal barang masuk" value={selectedDate||today} onChange={e=>setSelectedDate(e.target.value)}/></label><Button onClick={()=>setSelectedDate(localToday())}>Hari ini</Button></div><div className="stock-filters">
				<input
					aria-label="Cari persediaan"
					placeholder="Cari produk atau varian..."
					value={search}
					onChange={(e) => setSearch(e.target.value)}
				/>
			</div>
			<div className="table-scroll" aria-busy={pending || loading}>
				{(pending || loading) && <TableLoading />}
				<PaginatedTable
					demo={demo}
					label="Persediaan"
					unit="produk"
					resetKey={JSON.stringify([day, search, productSort])}>
					<thead>
						<tr>
							<SortHeading
								label="PRODUK"
								column="product"
								sort={productSort}
								onSort={setProductSort}
							/>
							<SortHeading
								label="VARIAN"
								column="variant"
								sort={productSort}
								onSort={setProductSort}
							/>
							<th>STOK AWAL</th><th>MASUK HARI INI</th><SortHeading label="TERSEDIA"
								column="incoming"
								sort={productSort}
								onSort={setProductSort}
							/>
							<SortHeading
								label="KELUAR"
								column="outgoing"
								sort={productSort}
								onSort={setProductSort}
							/>
							<SortHeading
								label="SISA AKHIR HARI (PCS)"
								column="balance"
								sort={productSort}
								onSort={setProductSort}
							/>
							<th>AKSI</th>
						</tr>
					</thead>
					<tbody>
						{grouped.map((group) => (
							<Fragment key={group.key}>
								<tr
									className="product-group"
									data-record-label={group.product}
									data-records={stock
										.filter(
											(r) =>
												r.direction === "in" && r.date === day &&
												group.variants.some(
													(p) =>
														productKey(p.product, p.variant) ===
														productKey(r.product, r.variant),
												),
										)
										.map((r) => `stock:${r.id}`)
										.join(" ")}>
									<td>
										<Button
											className="group-toggle"
											aria-expanded={expandedGroups.includes(group.key)}
											aria-label={`${expandedGroups.includes(group.key) ? "Lipat" : "Buka"} grup ${group.product}`}
											onClick={() =>
												setExpandedGroups((prev) =>
													prev.includes(group.key)
														? prev.filter((k) => k !== group.key)
														: [...prev, group.key],
												)
											}>
											{expandedGroups.includes(group.key) ? (
												<ChevronDown size={18} />
											) : (
												<ChevronRight size={18} />
											)}
											<strong>{group.product}</strong>
										</Button>
									</td>
									<td>{group.variants.length} varian</td>
									<td>{group.variants.reduce((n,p)=>n+(products.find(r=>productKey(r.product,r.variant)===productKey(p.product,p.variant))?.opening||0),0)}</td><td>{group.variants.reduce((n,p)=>n+(products.find(r=>productKey(r.product,r.variant)===productKey(p.product,p.variant))?.received||0),0)}</td><td>{group.incoming}</td>
									<td className="stock-outgoing">{group.outgoing}</td>
									<td>
										<strong>{group.balance}</strong>
									</td>
									<td>
										<div className="row-actions">
											<Button
												aria-label={`Edit grup ${group.product}`}
												disabled={pending || loading}
												onClick={() => setManaging({ product: group.product })}>
												<Pencil size={16} />
											</Button>
										</div>
									</td>
								</tr>
								{expandedGroups.includes(group.key) &&
									group.variants.map((p) => (
										<tr
											key={productKey(p.product, p.variant)}
											data-record-label={`${p.product} ${p.variant}`}
											data-records={stock
												.filter(
													(r) =>
														r.direction === "in" && r.date === day &&
														productKey(r.product, r.variant) ===
															productKey(p.product, p.variant),
												)
												.map((r) => `stock:${r.id}`)
												.join(" ")}>
											<td>
												<div className="stock-product">
													{stock.find(
														(r) =>
															productKey(r.product, r.variant) ===
																productKey(p.product, p.variant) && r.imageId,
													)?.imageId && (
														<a
															href={`/api/images/${stock.find((r) => productKey(r.product, r.variant) === productKey(p.product, p.variant) && r.imageId)!.imageId}`}
															target="_blank"
															rel="noreferrer"
															aria-label={`Lihat gambar ${p.product}`}>
															<img
																className="stock-image"
																src={`/api/images/${stock.find((r) => productKey(r.product, r.variant) === productKey(p.product, p.variant) && r.imageId)!.imageId}`}
																alt={p.product}
															/>
														</a>
													)}
													<span className="variant-indent">↳</span>
												</div>
											</td>
											<td>{p.variant || "Tanpa varian"}</td>
											<td>{products.find(r=>productKey(r.product,r.variant)===productKey(p.product,p.variant))?.opening||0}</td><td>{products.find(r=>productKey(r.product,r.variant)===productKey(p.product,p.variant))?.received||0}</td><td>{p.incoming}</td>
											<td className="stock-outgoing">{p.outgoing}</td>
											<td className={p.balance < 0 ? "negative" : "positive"}>
												<strong>{p.balance}</strong>
											</td>
											<td>
												<div className="row-actions">
													<Button
														aria-label={`Edit stok ${p.product}`}
														disabled={pending || loading}
														onClick={() => setManaging(p)}>
														<Pencil size={16} />
													</Button>
													<Button
														aria-label={`Hapus stok ${p.product}`}
														disabled={pending || loading}
														onClick={() => setManaging(p)}>
														<Trash2 size={16} />
													</Button>
												</div>
											</td>
										</tr>
									))}
							</Fragment>
						))}
					</tbody>
				</PaginatedTable>
				{!visible.length && (
					<div className="empty">
						<Package size={28} />
						<p>Belum ada produk yang sesuai.</p>
					</div>
				)}
			</div>
			{message && (
				<p role="status" className="stock-help">
					{message}
				</p>
			)}
			<Modal
				open={!!managing}
				onOpenChange={(value) => {
					if (!value) setManaging(null);
				}}
				busy={pending}>
				<div className="modal-head">
					<Dialog.Title>Kelola catatan {managing?.product}</Dialog.Title>
					<Button
						className="icon-button"
						aria-label="Tutup kelola stok"
						onClick={() => setManaging(null)}>
						<X />
					</Button>
				</div>
				<p className="stock-help">
					Total stock merupakan gabungan catatan berikut. Pilih catatan yang
					ingin diedit atau dihapus; jumlah keluar mengikuti transaksi
					penjualan.
				</p>
				<div className="table-scroll">
					<PaginatedTable
						demo={demo}
						label="Catatan stok"
						resetKey={JSON.stringify(managing)}>
						<thead>
							<tr>
								<th>TANGGAL</th>
								<th>VARIAN</th>
								<th>SUMBER</th>
								<th>JUMLAH</th>
								<th>AKSI</th>
							</tr>
						</thead>
						<tbody>
							{managing &&
								[
									...stock
										.filter(r=>r.date<=day&&matchesManaged(r))
										.map((r) => ({ ...r, source: "stock" as const })),
									...sales
										.filter(r=>r.date<=day&&matchesManaged(r))
										.map((r) => ({ ...r, source: "sale" as const })),
								]
									.sort((a, b) =>
										(b.createdAt || "").localeCompare(a.createdAt || ""),
									)
									.map((r) => (
										<tr
											key={`${r.source}-${r.id}`}
											data-record-label={`${r.product} ${r.date}`}
											data-records={`${r.source}:${r.id}`}>
											<td>{r.date}</td>
											<td>{r.variant || "Tanpa varian"}</td>
											<td>
												{r.source === "stock"
													? `Barang masuk · ${fundingLabel(r.fundingSource)}`
													: "Transaksi penjualan"}
											</td>
											<td>{r.quantity} pcs</td>
											<td>
												<div className="row-actions">
													<Button
														aria-label={`Edit catatan ${r.product} ${r.date}`}
														onClick={() => {
															setManaging(null);
															if (r.source === "stock") begin(r);
															else onEditSale(r.id);
														}}>
														<Pencil size={16} />
													</Button>
													<Button
														aria-label={`Hapus catatan ${r.product} ${r.date}`}
														onClick={() => {
															setManaging(null);
															if (r.source === "stock") setDeleting(r);
															else onDeleteSale(r.id);
														}}>
														<Trash2 size={16} />
													</Button>
												</div>
											</td>
										</tr>
									))}
						</tbody>
					</PaginatedTable>
				</div>
			</Modal>
			<Modal open={open} onOpenChange={setOpen} busy={pending}>
				<form onSubmit={save}>
					<div className="modal-head">
						<Dialog.Title>
							{editing ? "Edit barang masuk" : "Catat barang masuk"}
						</Dialog.Title>
						<Button
							type="button"
							className="icon-button"
							disabled={pending}
							aria-label="Tutup pergerakan"
							onClick={() => setOpen(false)}>
							<X />
						</Button>
					</div>
					<div className="form-grid">
						<label>
							Tanggal
							<input
								type="date"
								required
								value={draft.date}
								onChange={(e) => setDraft({ ...draft, date: e.target.value })}
							/>
						</label>
						<label className="full">
							Produk
							<input
								required
								list="stock-products"
								maxLength={120}
								value={draft.product}
								onChange={(e) =>
									setDraft({ ...draft, product: e.target.value })
								}
							/>
							<datalist id="stock-products">
								{[...new Set(products.map((p) => p.product))].map((p) => (
									<option key={p} value={p} />
								))}
							</datalist>
						</label>
						<label>
							<span>
								Ukuran / warna <small>(opsional)</small>
							</span>
							<input
								list="stock-variants"
								maxLength={80}
								value={draft.variant}
								onChange={(e) =>
									setDraft({ ...draft, variant: e.target.value })
								}
							/>
							<datalist id="stock-variants">
								{[
									...new Set(
										products
											.filter(
												(p) =>
													p.product.toLowerCase() ===
													draft.product.toLowerCase(),
											)
											.map((p) => p.variant),
									),
								]
									.filter(Boolean)
									.map((p) => (
										<option key={p} value={p} />
									))}
							</datalist>
						</label>
						<label>
							Jumlah (pcs)
							<input
								required
								type="number"
								min={1}
								max={10000}
								step={1}
								value={Number.isNaN(draft.quantity) ? "" : draft.quantity}
								onChange={(e) =>
									setDraft({
										...draft,
										quantity:
											e.target.value === "" ? NaN : Number(e.target.value),
									})
								}
							/>
						</label>
						{(["price", "cost"] as const).map((key) => (
							<label key={key}>
								{key === "price" ? "Harga / pcs (Rp)" : "Modal / pcs (Rp)"}
								<input
									required
									type="number"
									min="0"
									max="1000000000"
									step="1"
									value={Number.isNaN(draft[key]) ? "" : (draft[key] ?? "")}
									onChange={(e) =>
										setDraft({
											...draft,
											[key]:
												e.target.value === "" ? NaN : Number(e.target.value),
										})
									}
								/>
							</label>
						))}
                        <label className="full">Sumber dana
 <select required value={draft.fundingSource||""} onChange={e=>setDraft({...draft,fundingSource:e.target.value as "sales"|"capital"})}>
 <option value="" disabled>Pilih sumber dana</option><option value="sales">Kas penjualan</option><option value="capital">Modal tambahan</option>
 </select></label>
 <section className="payment-summary full" aria-label="Rincian restock" aria-live="polite">
 <h3>Rincian restock</h3><dl>
 <div><dt>Biaya restock · jumlah × modal/pcs</dt><dd>{cashMoney(restockCost(draft))}</dd></div>
 <div><dt>Sumber dana</dt><dd>{fundingLabel(draft.fundingSource)}</dd></div>
 <div><dt>Kas tersedia sebelum catatan ini</dt><dd>{cashMoney(availableCash)}</dd></div>
 <div><dt>Kas setelah disimpan</dt><dd>{cashMoney(projectedCash)}</dd></div>
 </dl><small>{draft.fundingSource==='capital'?'Modal tambahan membiayai pembelian ini tanpa mengurangi kas penjualan.':'Biaya restock mengurangi kas penjualan. Nilai penjualan tetap utuh.'}</small>
 {projectedCash<0&&<p className="stock-warning">Saldo kas menjadi negatif. Periksa nominal atau pilih Modal tambahan jika pembelian menggunakan uang pribadi.</p>}
 </section>
						<label className="full">
							<span>
								Catatan <small>(opsional)</small>
							</span>
							<textarea
								rows={3}
								maxLength={500}
								placeholder="Stok awal atau pembelian..."
								value={draft.notes}
								onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
							/>
						</label>
						<div className="full image-field">
							<label>
								<span>
									Gambar barang <small>(opsional)</small>
								</span>
								<input
									key={imageInputKey}
									disabled={pending || demo}
									type="file"
									accept="image/jpeg,image/png,image/webp"
									onChange={(e) => chooseImage(e.target.files?.[0])}
								/>
								<small>
									JPG, PNG, atau WebP · maksimal 3 MB
									{demo ? " · Upload tersedia setelah login" : ""}
								</small>
							</label>
							{(imagePreview || draft.imageId) && (
								<div className="image-preview">
									<img
										src={imagePreview || `/api/images/${draft.imageId}`}
										alt="Pratinjau gambar barang"
									/>
									<Button
										type="button"
										className="secondary"
										disabled={pending}
										onClick={() => {
											setImageFile(null);
											setDraft((d) => ({ ...d, imageId: "" }));
											setImageInputKey((k) => k + 1);
										}}>
										Lepas gambar
									</Button>
								</div>
							)}
						</div>
					</div>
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
						<Button className="primary" disabled={pending}>
							{pending ? "Menyimpan..." : "Simpan pergerakan"}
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
						<AlertDialog.Title>Hapus barang masuk?</AlertDialog.Title>
						<AlertDialog.Description>
							Catatan {deleting?.product} akan dipindahkan ke History selama 30
							hari dan dapat dipulihkan. Total stock akan dihitung ulang.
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
								onClick={remove}>
								{pending ? "Menghapus..." : "Hapus barang masuk"}
							</Button>
						</div>
					</AlertDialog.Content>
				</AlertDialog.Portal>
			</AlertDialog.Root>
		</section>
	);
}
