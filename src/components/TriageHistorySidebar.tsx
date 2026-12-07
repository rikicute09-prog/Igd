import React, { useMemo, useState } from 'react';
import {
  Eye,
  FilePlus2,
  ListChecks,
  Lock,
  LogOut,
  MessageCircle,
  Pencil,
  Search,
} from 'lucide-react';
import { AGE_GROUPS, TRIAGE_LEVELS } from '../data/triageConfig';
import {
  AppUser,
  SavedTriageRecord,
  TriageFormData,
  TriageLevel,
} from '../types/triage';

interface TriageHistorySidebarProps {
  user: AppUser;
  records: SavedTriageRecord[];
  loading: boolean;
  activeRecordId: string;
  onLockSession: () => void;
  onSignOut: () => void;
  onNewForm: () => void;
  onOpenAllRecordsMenu: () => void;
  onViewRecord: (record: SavedTriageRecord) => void;
  onSelectRecord: (record: SavedTriageRecord) => void;
  onShareRecord: (record: TriageFormData, tab: 'whatsapp' | 'pdf') => void;
}

export const TriageHistorySidebar: React.FC<TriageHistorySidebarProps> = ({
  user,
  records,
  loading,
  activeRecordId,
  onLockSession,
  onSignOut,
  onNewForm,
  onOpenAllRecordsMenu,
  onViewRecord,
  onSelectRecord,
  onShareRecord,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | TriageLevel>('all');

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((rec) => {
      const matchesLevel =
        levelFilter === 'all' || rec.triageLevel === levelFilter;
      if (!matchesLevel) return false;
      if (!q) return true;
      return (
        rec.patientName.toLowerCase().includes(q) ||
        rec.mrn.toLowerCase().includes(q) ||
        rec.chiefComplaint.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, levelFilter]);

  return (
    <aside className="w-full lg:w-80 shrink-0 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)]">
      {/* Account & Vault Controls */}
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Data Real-Time ({records.length})
          </h2>
          <button
            type="button"
            onClick={onNewForm}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Pasien Baru</span>
          </button>
        </div>

        <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-900 truncate">
                {user.fullName}
              </p>
              <p className="text-[11px] font-mono text-slate-500 truncate">
                {user.username ? `@${user.username}` : user.email} ·{' '}
                {user.role === 'super_admin' ? 'Super Admin' : user.role}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-md transition-colors shrink-0"
              title="Keluar & kunci"
              aria-label="Keluar & kunci"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/70">
            <button
              type="button"
              onClick={onOpenAllRecordsMenu}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
            >
              <ListChecks className="w-3 h-3 text-teal-700" />
              <span>Menu Data</span>
            </button>
            <button
              type="button"
              onClick={onLockSession}
              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-800 bg-white border border-slate-200 rounded-md hover:bg-slate-100 transition-colors"
            >
              <Lock className="w-3 h-3 text-amber-700" />
              <span>Kunci Sesi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="p-3 border-b border-slate-200 space-y-2 bg-slate-50/50">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, No. RM, keluhan..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setLevelFilter('all')}
            className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              levelFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua
          </button>
          {TRIAGE_LEVELS.map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setLevelFilter(lvl.id)}
              className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                levelFilter === lvl.id
                  ? `${lvl.badgeBg} ${lvl.badgeText}`
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              P{lvl.priorityNumber}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Real-Time Records List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
        {loading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-16 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <p className="text-xs font-medium text-slate-700">
              {records.length === 0
                ? 'Belum ada data tersimpan'
                : 'Tidak ada hasil yang cocok'}
            </p>
            <p className="text-[11px] text-slate-500">
              Data baru yang disimpan muncul otomatis secara real-time di sini.
            </p>
          </div>
        ) : (
          filteredRecords.map((rec) => {
            const lvlSpec =
              TRIAGE_LEVELS.find((l) => l.id === rec.triageLevel) ||
              TRIAGE_LEVELS[3];
            const ageSpec =
              AGE_GROUPS.find((a) => a.id === rec.ageGroup) || AGE_GROUPS[3];
            const isSelected = activeRecordId === rec.id;
            const isLocked = rec.recordState === 'locked';

            return (
              <div
                key={rec.id}
                className={`p-3 transition-colors ${
                  isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onViewRecord(rec)}
                  className="text-left w-full space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded ${lvlSpec.badgeBg} ${lvlSpec.badgeText} shrink-0`}
                    >
                      P{lvlSpec.priorityNumber} · {lvlSpec.categoryName}
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                      {rec.mrn || 'Tanpa RM'}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    {rec.patientName}
                  </p>
                  <p className="text-[11px] text-slate-600 line-clamp-1">
                    {rec.chiefComplaint}
                  </p>
                </button>

                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-mono tabular-nums truncate">
                    {ageSpec.label} ·{' '}
                    {new Date(rec.updatedAtMs).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onViewRecord(rec)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-slate-700 hover:text-teal-800 hover:bg-slate-100 rounded"
                      title="Lihat hasil lengkap"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Lihat</span>
                    </button>
                    {!rec.decryptionError && !isLocked && (
                      <button
                        type="button"
                        onClick={() => onSelectRecord(rec)}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-slate-700 hover:text-teal-800 hover:bg-slate-100 rounded"
                        title="Edit pasien"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit</span>
                      </button>
                    )}
                    {!rec.decryptionError && (
                      <button
                        type="button"
                        onClick={() => onShareRecord(rec, 'whatsapp')}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-emerald-800 hover:bg-emerald-50 rounded"
                        title="Share via WhatsApp"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WA</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
