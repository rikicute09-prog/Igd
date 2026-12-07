import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  MessageCircle,
  Shield,
  X,
} from 'lucide-react';
import { TriageFormData } from '../types/triage';
import {
  buildWhatsAppUrl,
  exportEditableWordDoc,
  exportTriagePdf,
  formatMedicalDocumentText,
  formatWhatsAppMessage,
  LETTERHEAD_IMAGE_PATH,
} from '../utils/exportAndShare';

interface ShareAndDocModalProps {
  isOpen: boolean;
  initialTab: 'whatsapp' | 'pdf';
  record: TriageFormData;
  onClose: () => void;
}

function maskPatientName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '-';
  return trimmed
    .split(/\s+/)
    .map((part) => {
      if (part.length <= 2) return `${part[0]}*`;
      return `${part.slice(0, 2)}${'*'.repeat(Math.min(4, part.length - 2))}`;
    })
    .join(' ');
}

function maskMrn(mrn: string): string {
  const trimmed = mrn.trim();
  if (!trimmed) return '-';
  if (trimmed.length <= 4) return '****';
  return `${trimmed.slice(0, 2)}****${trimmed.slice(-2)}`;
}

export const ShareAndDocModal: React.FC<ShareAndDocModalProps> = ({
  isOpen,
  initialTab,
  record,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'whatsapp' | 'pdf'>(initialTab);
  const [maskPii, setMaskPii] = useState(false);
  const [waPhone, setWaPhone] = useState('');
  const [waText, setWaText] = useState('');
  const [docText, setDocText] = useState('');
  const [pdfAddendum, setPdfAddendum] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<'pdf' | 'doc' | null>(null);

  const effectiveRecord = useMemo<TriageFormData>(() => {
    if (!maskPii) return record;
    return {
      ...record,
      patientName: maskPatientName(record.patientName),
      mrn: maskMrn(record.mrn),
    };
  }, [record, maskPii]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setWaText(formatWhatsAppMessage(effectiveRecord));
      setDocText(formatMedicalDocumentText(effectiveRecord));
      setPdfAddendum('');
      setCopiedKey(null);
    }
  }, [isOpen, initialTab, effectiveRecord]);

  if (!isOpen) return null;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Ignore if clipboard permission denied
    }
  };

  const rawWaUrl = buildWhatsAppUrl(waPhone, waText);
  const safeWaUrl = rawWaUrl.startsWith('https://wa.me/')
    ? rawWaUrl
    : 'https://wa.me/';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-doc-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2
              id="share-doc-modal-title"
              className="text-base font-semibold text-slate-900"
            >
              Bagikan WhatsApp & Dokumentasi Medis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {effectiveRecord.patientName || 'Pasien Tanpa Nama'} ·{' '}
              {effectiveRecord.mrn || 'Tanpa No. RM'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Tutup jendela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Privacy Masking Guard + Segmented Tabs */}
        <div className="px-6 pt-4 space-y-3">
          <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <Shield className="w-4 h-4 text-teal-700 shrink-0" />
              <span>
                <strong className="text-slate-900">
                  Mode Privasi (Samarkan Nama & No. RM)
                </strong>{' '}
                — cegah kebocoran identitas saat kirim ke grup WhatsApp
              </span>
            </div>
            <input
              type="checkbox"
              checked={maskPii}
              onChange={(e) => setMaskPii(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
          </label>

          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('whatsapp')}
              className={`flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'whatsapp'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageCircle className="w-4 h-4 text-emerald-700" />
              <span>Kirim via WhatsApp</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pdf')}
              className={`flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'pdf'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-4 h-4 text-teal-700" />
              <span>Unduh PDF & Dokumentasi Editable</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {activeTab === 'whatsapp' ? (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nomor WhatsApp Tujuan (Opsional — Dokter Jaga / Konsulen /
                  Ruangan)
                </label>
                <input
                  type="tel"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Contoh: 081234567890 (kosongkan untuk pilih kontak di WhatsApp)"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Pratinjau Pesan Handover (Dapat Diedit Sebelum Dikirim)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setWaText(formatWhatsAppMessage(effectiveRecord))
                    }
                    className="text-xs text-teal-700 hover:underline"
                  >
                    Muat Ulang Format
                  </button>
                </div>
                <textarea
                  rows={11}
                  value={waText}
                  onChange={(e) => setWaText(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
            </>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-semibold text-teal-800">
                  <span>Kop Hasil Cetak Aktif (PDF & Word)</span>
                  <span className="text-slate-500 font-normal">
                    Terpasang otomatis di bagian atas dokumen
                  </span>
                </div>
                <div className="border border-slate-200 rounded overflow-hidden bg-white p-1.5">
                  <img
                    src={LETTERHEAD_IMAGE_PATH}
                    alt="Kop Resmi Kemenkes RSP Goenawan Partowidigdo"
                    className="w-full h-auto max-h-24 object-contain mx-auto"
                  />
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700 leading-relaxed">
                PDF menggunakan teks vektor terstruktur sehingga dapat disalin
                atau diedit di editor PDF maupun SIMRS. Anda juga dapat
                menyunting naskah di bawah atau mengunduh versi Word (.doc).
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Catatan Tambahan / Resume Akhir untuk PDF (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={pdfAddendum}
                  onChange={(e) => setPdfAddendum(e.target.value)}
                  placeholder="Tambahkan ringkasan konsul atau instruksi serah terima..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Naskah Rekam Medis SOAP/SBAR (Siap Edit & Salin)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDocText(formatMedicalDocumentText(effectiveRecord))
                    }
                    className="text-xs text-teal-700 hover:underline"
                  >
                    Sinkronkan Ulang
                  </button>
                </div>
                <textarea
                  rows={10}
                  value={docText}
                  onChange={(e) => setDocText(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-3">
          {activeTab === 'whatsapp' ? (
            <>
              <button
                type="button"
                onClick={() => handleCopy(waText, 'wa')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                {copiedKey === 'wa' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Teks WA</span>
                  </>
                )}
              </button>
              <a
                href={safeWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Buka & Kirim via WhatsApp</span>
              </a>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleCopy(docText, 'doc')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                {copiedKey === 'doc' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Teks Medis</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={async () => {
                  setExportingType('doc');
                  try {
                    await exportEditableWordDoc(effectiveRecord, docText);
                  } finally {
                    setExportingType(null);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>
                  {exportingType === 'doc'
                    ? 'Menyiapkan Word...'
                    : 'Unduh Word (.doc)'}
                </span>
              </button>
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={async () => {
                  setExportingType('pdf');
                  try {
                    await exportTriagePdf(effectiveRecord, pdfAddendum);
                  } finally {
                    setExportingType(null);
                  }
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {exportingType === 'pdf'
                    ? 'Menyiapkan PDF...'
                    : 'Unduh PDF Resmi'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
