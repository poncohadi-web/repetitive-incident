import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { IncidentRow } from '../data/incidents';

interface TotalRecordModalProps {
  open: boolean;
  rows: IncidentRow[];
  onClose: () => void;
}

interface UniqueSegmentEntry {
  key: string;
  area: string;
  regional: string;
  segment: string;
  inc: number;
}

function getAreaMeta(area: string): {
  textClass: string;
  boldClass: string;
  cardClass: string;
} {
  const upper = area.trim().toUpperCase();
  if (upper === 'AREA 1') {
    return { textClass: 'area-orange', boldClass: 'area-orange-bold', cardClass: 'tone-orange' };
  }
  if (upper === 'AREA 2') {
    return { textClass: 'area-pink', boldClass: 'area-pink-bold', cardClass: 'tone-pink' };
  }
  if (upper === 'AREA 3') {
    return { textClass: 'area-green', boldClass: 'area-green-bold', cardClass: 'tone-green' };
  }
  if (upper === 'AREA 4') {
    return { textClass: 'area-navy', boldClass: 'area-navy-bold', cardClass: 'tone-navy' };
  }
  return { textClass: '', boldClass: '', cardClass: '' };
}

export function TotalRecordModal({ open, rows, onClose }: TotalRecordModalProps) {
  const [areaFilter, setAreaFilter] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setAreaFilter('');
    setQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const allUniqueSegments = useMemo(() => {
    const map = new Map<string, UniqueSegmentEntry>();
    for (const r of rows) {
      const key = `${r.area.trim().toUpperCase()}|${r.regional.trim().toUpperCase()}|${r.segment.trim().toUpperCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.inc = Math.max(existing.inc, r.inc);
      } else {
        map.set(key, {
          key,
          area: r.area,
          regional: r.regional,
          segment: r.segment,
          inc: r.inc,
        });
      }
    }
    return [...map.values()].sort(
      (a, b) =>
        a.area.localeCompare(b.area, 'id') ||
        b.inc - a.inc ||
        a.segment.localeCompare(b.segment, 'id')
    );
  }, [rows]);

  const areaCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of allUniqueSegments) {
      const upper = s.area.trim().toUpperCase();
      counts[upper] = (counts[upper] || 0) + 1;
    }
    return counts;
  }, [allUniqueSegments]);

  const visibleSegments = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('id');
    return allUniqueSegments.filter((item) => {
      if (areaFilter && item.area.trim().toUpperCase() !== areaFilter) return false;
      if (
        q &&
        !`${item.segment} ${item.area} ${item.regional}`.toLocaleLowerCase('id').includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allUniqueSegments, areaFilter, query]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="total-record-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card area-detail-modal">
        <div className="modal-header">
          <div>
            <h3 id="total-record-modal-title">Daftar Semua Segmen · Total Record</h3>
          </div>
          <button type="button" className="modal-close" aria-label="Tutup" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="total-record-controls">
          <div className="total-record-area-tabs" role="group" aria-label="Filter berdasarkan area">
            <button
              type="button"
              className={`total-record-tab${areaFilter === '' ? ' active' : ''}`}
              onClick={() => setAreaFilter('')}
            >
              Semua ({allUniqueSegments.length})
            </button>
            {(
              [
                ['AREA 1', 'Area 1', 'area-orange-bold'],
                ['AREA 2', 'Area 2', 'area-pink-bold'],
                ['AREA 3', 'Area 3', 'area-green-bold'],
                ['AREA 4', 'Area 4', 'area-navy-bold'],
              ] as const
            ).map(([value, label, colorClass]) => (
              <button
                key={value}
                type="button"
                className={`total-record-tab ${colorClass}${areaFilter === value ? ' active' : ''}`}
                onClick={() => setAreaFilter((prev) => (prev === value ? '' : value))}
              >
                {label} ({areaCounts[value] || 0})
              </button>
            ))}
          </div>
          <input
            type="search"
            className="total-record-search"
            placeholder="Cari segmen / regional..."
            aria-label="Cari segmen atau regional"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="total-record-list">
          {visibleSegments.length ? (
            visibleSegments.map((item, idx) => {
              const meta = getAreaMeta(item.area);
              return (
                <div key={item.key} className={`total-record-item ${meta.cardClass}`}>
                  <div className="total-record-item-left">
                    <span className="area-detail-rank">#{String(idx + 1).padStart(2, '0')}</span>
                    <div className="total-record-item-text">
                      <div className={`total-record-segment ${meta.boldClass}`}>{item.segment}</div>
                      <div className="total-record-meta">
                        <span className={meta.boldClass}>{item.area}</span>
                        <span className="total-record-sep">·</span>
                        <span className={meta.textClass}>{item.regional}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty">Tidak ada segmen yang cocok dengan pencarian.</div>
          )}
        </div>
      </div>
    </div>
  );
}
