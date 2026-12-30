import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  BILL_STATUS_LABEL,
  Bill,
  BillStatus,
  Invitation,
  WorkspaceMember,
} from '../types';
import { CreateBillInput } from '../lib/store';
import { todayISO } from '../lib/format';

interface BillModalProps {
  open: boolean;
  editingBill: Bill | null;
  members: WorkspaceMember[];
  invitations: Invitation[];
  busy: boolean;
  onClose: () => void;
  onSave: (input: CreateBillInput, editingId: string | null) => Promise<void>;
}

export function BillModal({
  open,
  editingBill,
  members,
  invitations,
  busy,
  onClose,
  onSave,
}: BillModalProps) {
  const [rowNumber, setRowNumber] = useState('');
  const [salesName, setSalesName] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [salesOrder, setSalesOrder] = useState('');
  const [salesOrderDate, setSalesOrderDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [totalSales, setTotalSales] = useState('');
  const [totalInvoice, setTotalInvoice] = useState('');
  const [supplier, setSupplier] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [amountDue, setAmountDue] = useState('');
  const [amountPaid, setAmountPaid] = useState('0');
  const [dueDate, setDueDate] = useState(todayISO());
  const [status, setStatus] = useState<BillStatus>('pending');
  const [assignedToEmail, setAssignedToEmail] = useState('');
  const [assignedToName, setAssignedToName] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [reminderTime, setReminderTime] = useState('09:00');
  const [reminderNote, setReminderNote] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingBill) {
      setRowNumber(editingBill.rowNumber || '');
      setSalesName(editingBill.salesName || '');
      setMerchantName(editingBill.merchantName || '');
      setSalesOrder(editingBill.salesOrder || '');
      setSalesOrderDate(editingBill.salesOrderDate || '');
      setDeliveryDate(editingBill.deliveryDate || '');
      setTotalSales(editingBill.totalSales !== undefined ? String(editingBill.totalSales) : '');
      setTotalInvoice(editingBill.totalInvoice !== undefined ? String(editingBill.totalInvoice) : '');
      setSupplier(editingBill.supplier || '');
      setInvoiceNo(editingBill.invoiceNo);
      setCustomerName(editingBill.customerName);
      setCustomerPhone(editingBill.customerPhone);
      setAddress(editingBill.address);
      setArea(editingBill.area);
      setAmountDue(String(editingBill.amountDue));
      setAmountPaid(String(editingBill.amountPaid));
      setDueDate(editingBill.dueDate || todayISO());
      setStatus(editingBill.status);
      setAssignedToEmail(editingBill.assignedToEmail);
      setAssignedToName(editingBill.assignedToName);
      setReminderDate(editingBill.reminderDate);
      setReminderTime(editingBill.reminderTime || '09:00');
      setReminderNote(editingBill.reminderNote);
    } else {
      setRowNumber('');
      setSalesName('');
      setMerchantName('');
      setSalesOrder('');
      setSalesOrderDate('');
      setDeliveryDate('');
      setTotalSales('');
      setTotalInvoice('');
      setSupplier('');
      setInvoiceNo('');
      setCustomerName('');
      setCustomerPhone('');
      setAddress('');
      setArea('');
      setAmountDue('');
      setAmountPaid('0');
      setDueDate(todayISO());
      setStatus('pending');
      setAssignedToEmail('');
      setAssignedToName('');
      setReminderDate(todayISO());
      setReminderTime('09:00');
      setReminderNote('');
    }
  }, [open, editingBill]);

  if (!open) return null;

  const collectorOptions: { email: string; name: string; uid: string }[] = [];
  const seen = new Set<string>();
  for (const m of members) {
    if (!m.active) continue;
    const e = m.email.toLowerCase();
    if (!seen.has(e)) {
      seen.add(e);
      collectorOptions.push({ email: e, name: m.displayName, uid: m.uid });
    }
  }
  for (const inv of invitations) {
    const e = inv.email.toLowerCase();
    if (!seen.has(e)) {
      seen.add(e);
      collectorOptions.push({ email: e, name: `${inv.displayName} (diundang)`, uid: '' });
    }
  }

  const handleCollectorSelect = (email: string) => {
    setAssignedToEmail(email);
    const match = collectorOptions.find((c) => c.email === email);
    setAssignedToName(match ? match.name.replace(' (diundang)', '') : '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const match = collectorOptions.find((c) => c.email === assignedToEmail.toLowerCase());
    const resolvedCustomer = customerName.trim() || merchantName.trim();
    const resolvedDue = Number(amountDue) || Number(totalInvoice) || Number(totalSales) || 0;
    const resolvedTotalInvoice = totalInvoice === '' ? resolvedDue : Number(totalInvoice) || 0;
    void onSave(
      {
        rowNumber: rowNumber.trim(),
        salesName: salesName.trim(),
        merchantName: merchantName.trim(),
        salesOrder: salesOrder.trim(),
        salesOrderDate,
        deliveryDate,
        totalSales: Number(totalSales) || 0,
        totalInvoice: resolvedTotalInvoice,
        supplier: supplier.trim(),
        invoiceNo: invoiceNo.trim() || salesOrder.trim() || `INV-${Date.now().toString().slice(-6)}`,
        customerName: resolvedCustomer,
        customerPhone: customerPhone.trim(),
        address: address.trim(),
        area: area.trim(),
        amountDue: resolvedDue,
        amountPaid: Number(amountPaid) || 0,
        dueDate,
        status,
        assignedToEmail: assignedToEmail.trim().toLowerCase(),
        assignedToName: assignedToName.trim(),
        assignedToUid: match?.uid || '',
        reminderDate,
        reminderTime,
        reminderNote: reminderNote.trim(),
        source: editingBill?.source || 'manual',
        sheetRowIndex: editingBill?.sheetRowIndex || 0,
      },
      editingBill?.id || null
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white">
          <h2 className="text-base font-semibold text-slate-900">
            {editingBill ? 'Edit Data Tagihan' : 'Tambah Tagihan Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="text-slate-400 hover:text-slate-700 p-1 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Sales & shipping fields matching Excel header order */}
          <div className="space-y-3 pb-4 border-b border-slate-200">
            <h3 className="text-xs font-semibold text-slate-900">
              Data Sales, Merchant &amp; Pengiriman
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">No.</label>
                <input
                  type="text"
                  maxLength={40}
                  value={rowNumber}
                  onChange={(e) => setRowNumber(e.target.value)}
                  placeholder="1"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Sales</label>
                <input
                  type="text"
                  maxLength={120}
                  value={salesName}
                  onChange={(e) => setSalesName(e.target.value)}
                  placeholder="Nama sales"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sales Order</label>
                <input
                  type="text"
                  maxLength={80}
                  value={salesOrder}
                  onChange={(e) => setSalesOrder(e.target.value)}
                  placeholder="SO-2026-001"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Merchant
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={merchantName}
                  onChange={(e) => setMerchantName(e.target.value)}
                  placeholder="Nama toko / merchant"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
                <input
                  type="text"
                  maxLength={160}
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="Nama supplier"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tanggal Sales Order
                </label>
                <input
                  type="date"
                  value={salesOrderDate}
                  onChange={(e) => setSalesOrderDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tanggal Pengiriman
                </label>
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Sales (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={totalSales}
                  onChange={(e) => setTotalSales(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Invoice (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  value={totalInvoice}
                  onChange={(e) => setTotalInvoice(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">No Invoice *</label>
              <input
                type="text"
                required
                maxLength={80}
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="INV-2026-001"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nama Pelanggan *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Toko / Nama Debitur"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                No HP / WhatsApp
              </label>
              <input
                type="text"
                maxLength={40}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="081234567890"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Area / Wilayah</label>
              <input
                type="text"
                maxLength={80}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Jakarta Selatan"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Alamat Lengkap</label>
            <input
              type="text"
              maxLength={300}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Alamat kunjungan lapangan"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Total Tagihan (Rp) *
              </label>
              <input
                type="number"
                required
                min={0}
                value={amountDue}
                onChange={(e) => setAmountDue(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Sudah Dibayar (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={amountPaid}
                onChange={(e) => setAmountPaid(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jatuh Tempo</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Petugas Collection
              </label>
              <select
                value={assignedToEmail}
                onChange={(e) => handleCollectorSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="">-- Belum Ditugaskan --</option>
                {collectorOptions.map((opt) => (
                  <option key={opt.email} value={opt.email}>
                    {opt.name} ({opt.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BillStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {(Object.keys(BILL_STATUS_LABEL) as BillStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {BILL_STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tanggal Pengingat
              </label>
              <input
                type="date"
                value={reminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Jam Pengingat</label>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full px-3 py-2 text-sm tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Catatan Pengingat
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={reminderNote}
              onChange={(e) => setReminderNote(e.target.value)}
              placeholder="Arahan singkat atau catatan tindak lanjut untuk tim lapangan"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Menyimpan...' : editingBill ? 'Simpan Perubahan' : 'Simpan Tagihan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
