import { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Download,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { Bill, Workspace } from '../types';
import {
  DriveSpreadsheetItem,
  TEMPLATE_HEADERS,
  WorkspaceAuthError,
  createCollectionTemplateSpreadsheet,
  downloadTemplateWorkbook,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  listAppSpreadsheets,
  parseSpreadsheetFile,
  readSheetRows,
  writeBillsToSheet,
} from '../lib/sheets';
import { formatDateTimeID } from '../lib/format';
import { ConfirmDialog } from './ConfirmDialog';

interface SpreadsheetViewProps {
  workspace: Workspace;
  bills: Bill[];
  accessToken: string | null;
  onReconnectGoogle: () => Promise<string | null>;
  onSaveSheetConfig: (config: {
    spreadsheetId: string;
    spreadsheetTitle: string;
    sheetName: string;
    spreadsheetUrl: string;
    lastSyncedAt: string;
  }) => Promise<void>;
  onImportRows: (rows: Awaited<ReturnType<typeof readSheetRows>>, source: 'sheet' | 'upload') => Promise<{
    created: number;
    updated: number;
  }>;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function SpreadsheetView({
  workspace,
  bills,
  accessToken,
  onReconnectGoogle,
  onSaveSheetConfig,
  onImportRows,
  onNotify,
}: SpreadsheetViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sheetUrlInput, setSheetUrlInput] = useState(workspace.spreadsheetUrl || '');
  const [newSheetTitle, setNewSheetTitle] = useState(`TagihLapang - ${workspace.name}`);
  const [availableTabs, setAvailableTabs] = useState<string[]>(
    workspace.sheetName ? [workspace.sheetName] : []
  );
  const [selectedTab, setSelectedTab] = useState(workspace.sheetName || '');
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetItem[]>([]);
  const [driveLoaded, setDriveLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);

  const ensureToken = async (): Promise<string | null> => {
    if (accessToken) return accessToken;
    const refreshed = await onReconnectGoogle();
    return refreshed;
  };

  const handleLoadDriveFiles = async () => {
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const files = await listAppSpreadsheets(token);
      setDriveFiles(files);
      setDriveLoaded(true);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        onNotify('error', err.message);
      } else {
        onNotify('error', err instanceof Error ? err.message : 'Gagal memuat daftar Google Sheets.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleConnectSheet = async (inputIdOrUrl?: string) => {
    const raw = inputIdOrUrl ?? sheetUrlInput;
    const id = extractSpreadsheetId(raw);
    if (!id) {
      onNotify('error', 'Masukkan URL atau ID Google Sheets yang valid.');
      return;
    }
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const meta = await fetchSpreadsheetMetadata(id, token);
      const firstTab = meta.sheets[0] || '';
      setAvailableTabs(meta.sheets);
      setSelectedTab(firstTab);
      setSheetUrlInput(meta.spreadsheetUrl);
      await onSaveSheetConfig({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        sheetName: firstTab,
        spreadsheetUrl: meta.spreadsheetUrl,
        lastSyncedAt: workspace.lastSyncedAt || '',
      });
      onNotify('success', `Spreadsheet "${meta.title}" berhasil dihubungkan.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menghubungkan spreadsheet.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTemplate = async () => {
    if (!newSheetTitle.trim()) return;
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const meta = await createCollectionTemplateSpreadsheet(newSheetTitle.trim(), token);
      setAvailableTabs(meta.sheets);
      setSelectedTab(meta.sheets[0] || 'Daftar Tagihan');
      setSheetUrlInput(meta.spreadsheetUrl);
      await onSaveSheetConfig({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        sheetName: meta.sheets[0] || 'Daftar Tagihan',
        spreadsheetUrl: meta.spreadsheetUrl,
        lastSyncedAt: new Date().toISOString(),
      });
      onNotify('success', `Template spreadsheet "${meta.title}" dibuat di Google Drive Anda.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membuat spreadsheet template.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshTabs = async () => {
    if (!workspace.spreadsheetId) return;
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const meta = await fetchSpreadsheetMetadata(workspace.spreadsheetId, token);
      setAvailableTabs(meta.sheets);
      if (meta.sheets.length > 0 && !meta.sheets.includes(selectedTab)) {
        setSelectedTab(meta.sheets[0]);
      }
      onNotify('success', `Ditemukan ${meta.sheets.length} tab di spreadsheet.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memuat daftar tab.');
    } finally {
      setBusy(false);
    }
  };

  const handleTabChange = async (tab: string) => {
    setSelectedTab(tab);
    if (!workspace.spreadsheetId) return;
    try {
      await onSaveSheetConfig({
        spreadsheetId: workspace.spreadsheetId,
        spreadsheetTitle: workspace.spreadsheetTitle,
        sheetName: tab,
        spreadsheetUrl: workspace.spreadsheetUrl,
        lastSyncedAt: workspace.lastSyncedAt,
      });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menyimpan pilihan tab.');
    }
  };

  const handlePullFromSheet = async () => {
    if (!workspace.spreadsheetId || !selectedTab) {
      onNotify('error', 'Hubungkan spreadsheet dan pilih nama tab terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const rows = await readSheetRows(workspace.spreadsheetId, selectedTab, token);
      if (rows.length === 0) {
        onNotify('error', `Tidak ada baris data tagihan pada tab "${selectedTab}".`);
        return;
      }
      const { created, updated } = await onImportRows(rows, 'sheet');
      await onSaveSheetConfig({
        spreadsheetId: workspace.spreadsheetId,
        spreadsheetTitle: workspace.spreadsheetTitle,
        sheetName: selectedTab,
        spreadsheetUrl: workspace.spreadsheetUrl,
        lastSyncedAt: new Date().toISOString(),
      });
      onNotify(
        'success',
        `Sinkronisasi selesai: ${created} tagihan baru ditambahkan, ${updated} diperbarui.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.');
    } finally {
      setBusy(false);
    }
  };

  const executePushToSheet = async () => {
    if (!workspace.spreadsheetId || !selectedTab) return;
    setBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      await writeBillsToSheet(workspace.spreadsheetId, selectedTab, bills, token);
      await onSaveSheetConfig({
        spreadsheetId: workspace.spreadsheetId,
        spreadsheetTitle: workspace.spreadsheetTitle,
        sheetName: selectedTab,
        spreadsheetUrl: workspace.spreadsheetUrl,
        lastSyncedAt: new Date().toISOString(),
      });
      setConfirmPushOpen(false);
      onNotify(
        'success',
        `${bills.length} baris tagihan berhasil diperbarui ke tab "${selectedTab}".`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim data ke Google Sheets.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const rows = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        onNotify('error', 'File spreadsheet kosong atau tidak memiliki baris tagihan yang valid.');
        return;
      }
      const { created, updated } = await onImportRows(rows, 'upload');
      onNotify(
        'success',
        `Impor "${file.name}" selesai: ${created} tagihan baru, ${updated} diperbarui.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal membaca file spreadsheet.');
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Reconnect Google token notice if session reloaded */}
      {!accessToken && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-amber-900">
              Izin Google Sheets perlu disambungkan ulang
            </h2>
            <p className="text-xs text-amber-800 mt-0.5">
              Demi keamanan, token akses Google tidak disimpan di browser setelah halaman dimuat
              ulang. Klik tombol di kanan untuk mengaktifkan sinkronisasi langsung.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onReconnectGoogle()}
            className="px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            Sambungkan Google Sheets
          </button>
        </div>
      )}

      {/* Active spreadsheet status */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {workspace.spreadsheetId
                  ? workspace.spreadsheetTitle
                  : 'Belum ada Google Sheet terhubung'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {workspace.spreadsheetId
                  ? `Tab aktif: ${selectedTab || '-'} · Terakhir sinkron: ${
                      workspace.lastSyncedAt ? formatDateTimeID(workspace.lastSyncedAt) : 'Belum pernah'
                    }`
                  : 'Hubungkan Google Sheet yang sudah ada atau buat template baru di Google Drive.'}
              </p>
            </div>
          </div>

          {workspace.spreadsheetUrl && (
            <a
              href={workspace.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <span>Buka di Google Sheets</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        {workspace.spreadsheetId && (
          <div className="mt-5 pt-5 border-t border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="sheet-tab-select"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Tab Spreadsheet
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="sheet-tab-select"
                    value={selectedTab}
                    onChange={(e) => void handleTabChange(e.target.value)}
                    className="px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 min-w-[180px]"
                  >
                    {availableTabs.map((tab) => (
                      <option key={tab} value={tab}>
                        {tab}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleRefreshTabs()}
                    disabled={busy}
                    title="Muat ulang daftar tab"
                    className="p-2 text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busy || !selectedTab}
                onClick={() => void handlePullFromSheet()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <ArrowDownToLine className="w-4 h-4" />
                <span>Tarik Data dari Sheet</span>
              </button>
              <button
                type="button"
                disabled={busy || !selectedTab || bills.length === 0}
                onClick={() => setConfirmPushOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <ArrowUpFromLine className="w-4 h-4" />
                <span>Perbarui ke Sheet</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Two-column setup: Link existing sheet OR create new template */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Hubungkan Google Sheet</h3>
            <p className="text-xs text-slate-600 mt-1">
              Tempel tautan atau ID spreadsheet yang Anda buat melalui aplikasi ini atau bagikan ke
              akun Google Anda.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={sheetUrlInput}
              onChange={(e) => setSheetUrlInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="flex-1 min-w-0 px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
            <button
              type="button"
              disabled={busy || !sheetUrlInput.trim()}
              onClick={() => void handleConnectSheet()}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              Hubungkan
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => void handleLoadDriveFiles()}
              disabled={busy}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer disabled:opacity-50"
            >
              {driveLoaded ? 'Muat ulang daftar spreadsheet dari Drive' : 'Pilih dari Google Drive'}
            </button>

            {driveLoaded && (
              <div className="mt-3 max-h-48 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {driveFiles.length === 0 ? (
                  <p className="p-3 text-xs text-slate-500">
                    Belum ada spreadsheet yang dibuka atau dibuat melalui TagihLapang.
                  </p>
                ) : (
                  driveFiles.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => void handleConnectSheet(f.id)}
                      className="w-full px-3 py-2.5 text-left hover:bg-slate-50 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <span className="text-xs font-medium text-slate-900 truncate">{f.name}</span>
                      <span className="text-xs text-teal-700 whitespace-nowrap shrink-0">Pilih</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Buat Template Spreadsheet Baru
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Otomatis membuat file Google Sheets dengan 24 kolom standar penagihan lapangan di
              Google Drive Anda.
            </p>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              maxLength={120}
              placeholder="Nama file spreadsheet baru"
              className="flex-1 min-w-0 px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
            <button
              type="button"
              disabled={busy || !newSheetTitle.trim()}
              onClick={() => void handleCreateTemplate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Buat Baru</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-600">Atau impor langsung file Excel / CSV:</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={downloadTemplateWorkbook}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Template .xlsx</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={(e) => void handleFileUpload(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Unggah File</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Column format guide */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-900">Format Kolom Spreadsheet</h3>
        <p className="text-xs text-slate-600 mt-1">
          Pastikan baris pertama (header) memuat nama kolom berikut agar pencocokan akun Collection
          dan pengingat berjalan otomatis. Kolom email Collection wajib sesuai dengan akun Google
          petugas.
        </p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-slate-600">
                {TEMPLATE_HEADERS.map((h) => (
                  <th key={h} className="py-2 px-3 font-medium whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          </table>
        </div>
      </section>

      <ConfirmDialog
        open={confirmPushOpen}
        title="Perbarui isi Google Sheets?"
        description={`Tindakan ini akan mengganti isi range A1:X pada tab "${selectedTab}" di spreadsheet "${workspace.spreadsheetTitle}" dengan ${bills.length} baris tagihan terbaru dari dashboard.`}
        details={[
          `Spreadsheet: ${workspace.spreadsheetTitle}`,
          `Tab yang diperbarui: ${selectedTab}`,
          `Jumlah baris data: ${bills.length} tagihan`,
        ]}
        confirmLabel="Ya, Perbarui Sheet"
        busy={busy}
        onConfirm={() => void executePushToSheet()}
        onCancel={() => setConfirmPushOpen(false)}
      />
    </div>
  );
}
