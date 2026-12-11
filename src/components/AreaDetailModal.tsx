import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Wrench, X } from 'lucide-react';
import { IncidentRow } from '../data/incidents';
import { SavedActionUpdate } from '../lib/actionPlanStore';

interface AreaDetailModalProps {
  area: string | null;
  rows: IncidentRow[];
  savedUpdates: Record<string, SavedActionUpdate>;
  onClose: () => void;
}

interface SegmentGroup {
  key: string;
  regional: string;
  segment: string;
  inc: number;
  items: IncidentRow[];
}

function getAreaColorClass(area: string): string {
  const upper = area.trim().toUpperCase();
  if (upper === 'AREA 1') return 'area-orange';
  if (upper === 'AREA 2') return 'area-pink';
  if (upper === 'AREA 3') return 'area-green';
  if (upper === 'AREA 4') return 'area-navy';
  return '';
}

function getTargetSummary(row: IncidentRow, saved?: SavedActionUpdate): {
  label: string;
  tone: 'closed' | 'po' | 'open' | 'na';
} {
  if (row.target) {
    return {
      label: row.target,
      tone: row.problem === 'Closed' && row.actionStatus === 'Closed' ? 'closed' : 'open',
    };
  }
  if (saved?.note) {
    return {
      label: saved.note,
      tone: row.problem === 'Closed' && row.actionStatus === 'Closed' ? 'closed' : 'open',
    };
  }
  if (row.problem === 'Closed' && row.actionStatus === 'Closed') {
    return { label: 'Selesai (Problem & Action Closed)', tone: 'closed' };
  }
  if (row.problem === 'Closed') {
    return { label: 'Problem Closed · Penyelesaian action plan', tone: 'open' };
  }
  if (row.actionStatus === 'Closed' && row.problem === 'Open') {
    return { label: 'Action selesai · Pantau stabilitas problem', tone: 'open' };
  }
  if (row.po === 'Need PO') {
    const cat = row.category !== 'Belum tercatat' ? ` (${row.category})` : '';
    return { label: `Menunggu PO · Eksekusi solusi${cat}`, tone: 'po' };
  }
  if (row.action) {
    const cat = row.category !== 'Belum tercatat' ? ` · ${row.category}` : '';
    return { label: `Dalam tindak lanjut (${row.actionStatus})${cat}`, tone: 'open' };
  }
  return { label: 'Belum tercatat', tone: 'na' };
}

export function AreaDetailModal({
  area,
  rows,
  savedUpdates,
  onClose,
}: AreaDetailModalProps) {
  const [regionalFilter, setRegionalFilter] = useState('');

  useEffect(() => {
    setRegionalFilter('');
  }, [area]);

  useEffect(() => {
    if (!area) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [area, onClose]);

  const areaRows = useMemo(() => {
    if (!area) return [];
    const targetUpper = area.trim().toUpperCase();
    return rows.filter((r) => r.area.trim().toUpperCase() === targetUpper);
  }, [area, rows]);

  const regionalOptions = useMemo(
    () => [...new Set(areaRows.map((r) => r.regional))].sort((a, b) => a.localeCompare(b, 'id')),
    [areaRows]
  );

  const segmentGroups = useMemo(() => {
    const map = new Map<string, SegmentGroup>();
    for (const r of areaRows) {
      if (regionalFilter && r.regional !== regionalFilter) continue;
      const key = `${r.regional.trim().toUpperCase()}|${r.segment.trim().toUpperCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.inc = Math.max(existing.inc, r.inc);
        existing.items.push(r);
      } else {
        map.set(key, {
          key,
          regional: r.regional,
          segment: r.segment,
          inc: r.inc,
          items: [r],
        });
      }
    }
    return [...map.values()].sort((a, b) => b.inc - a.inc || a.segment.localeCompare(b.segment, 'id'));
  }, [areaRows, regionalFilter]);

  const totalIncidents = useMemo(
    () => segmentGroups.reduce((sum, g) => sum + g.inc, 0),
    [segmentGroups]
  );

  if (!area) return null;

  const areaLabel = area.replace('AREA ', 'Area ');
  const areaColorClass = getAreaColorClass(area);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="area-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card area-detail-modal">
        <div className="modal-header">
          <div>
            <h3 id="area-detail-title" className={areaColorClass}>
              Detail Gangguan · {areaLabel}
            </h3>
            <p className="modal-sub">
              <strong>{totalIncidents.toLocaleString('id-ID')} kejadian</strong> pada{' '}
              {segmentGroups.length} segmen terganggu
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label="Tutup"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        {regionalOptions.length > 1 && (
          <div className="area-detail-toolbar">
            <label htmlFor="area-detail-regional">Filter Regional</label>
            <select
              id="area-detail-regional"
              value={regionalFilter}
              onChange={(e) => setRegionalFilter(e.target.value)}
            >
              <option value="">Semua regional ({regionalOptions.length})</option>
              {regionalOptions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="area-detail-list">
          {segmentGroups.map((group, idx) => (
            <div key={group.key} className="area-detail-card">
              <div className="area-detail-card-head">
                <div className="area-detail-card-title">
                  <span className="area-detail-rank">#{String(idx + 1).padStart(2, '0')}</span>
                  <div>
                    <span className={`area-detail-regional ${areaColorClass}`}>
                      {group.regional}
                    </span>
                    <h4 className="area-detail-segment">
                      <span className={areaColorClass}>{group.segment}</span>
                    </h4>
                  </div>
                </div>
                <div className="area-detail-inc" aria-label={`${group.inc} kejadian`}>
                  <strong>{group.inc.toLocaleString('id-ID')}</strong>
                  <span>kejadian</span>
                </div>
              </div>

              <div className="area-detail-actions">
                {group.items.map((item) => {
                  const saved = savedUpdates[item.rowKey];
                  const target = getTargetSummary(item, saved);
                  return (
                    <div key={item.id} className="area-detail-action-row">
                      <div className="area-detail-action-col">
                        <span className="area-detail-col-label">
                          <Wrench aria-hidden="true" /> Action plan
                        </span>
                        <p className="area-detail-col-value">
                          {item.action || 'Belum tercatat'}
                        </p>
                      </div>

                      <div className="area-detail-target-col">
                        <span className="area-detail-col-label">
                          {target.tone === 'closed' ? (
                            <CheckCircle2 aria-hidden="true" />
                          ) : target.tone === 'po' ? (
                            <AlertTriangle aria-hidden="true" />
                          ) : (
                            <Clock aria-hidden="true" />
                          )}{' '}
                          Target penyelesaian
                        </span>
                        <p className={`area-detail-target-value ${target.tone}`}>
                          {target.label}
                        </p>
                        <div className="area-detail-badges">
                          <span
                            className={`badge ${
                              item.actionStatus === 'Open'
                                ? 'open'
                                : item.actionStatus === 'Closed'
                                  ? 'closed'
                                  : 'na'
                            }`}
                          >
                            Action: {item.actionStatus}
                          </span>
                          <span
                            className={`badge ${
                              item.problem === 'Open'
                                ? 'open'
                                : item.problem === 'Closed'
                                  ? 'closed'
                                  : 'na'
                            }`}
                          >
                            Problem: {item.problem}
                          </span>
                          {item.po !== 'Belum tercatat' && (
                            <span className={`badge ${item.po === 'Need PO' ? 'po' : 'nopo'}`}>
                              {item.po}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
