import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { RotateCcw, Save, X } from 'lucide-react';
import { IncidentRow } from '../data/incidents';
import {
  ActionUpdatePayload,
  PO_STATUSES,
  PoStatus,
  SOLUTION_CATEGORIES,
  SavedActionUpdate,
  SolutionCategory,
  WORKFLOW_STATUSES,
  WorkflowStatus,
} from '../lib/actionPlanStore';

interface ActionUpdateModalProps {
  row: IncidentRow | null;
  savedUpdate?: SavedActionUpdate;
  user: User | null;
  isSaving: boolean;
  errorMessage: string;
  onClose: () => void;
  onSave: (payload: ActionUpdatePayload) => Promise<void>;
  onResetOverride?: () => Promise<void>;
}

export function ActionUpdateModal({
  row,
  savedUpdate,
  user,
  isSaving,
  errorMessage,
  onClose,
  onSave,
  onResetOverride,
}: ActionUpdateModalProps) {
  const [action, setAction] = useState('');
  const [category, setCategory] = useState<SolutionCategory>('Belum tercatat');
  const [po, setPo] = useState<PoStatus>('Belum tercatat');
  const [actionStatus, setActionStatus] = useState<WorkflowStatus>('Belum tercatat');
  const [problem, setProblem] = useState<WorkflowStatus>('Belum tercatat');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!row) return;
    setAction(row.action);
    setCategory(
      (SOLUTION_CATEGORIES as readonly string[]).includes(row.category)
        ? (row.category as SolutionCategory)
        : 'Belum tercatat'
    );
    setPo(
      (PO_STATUSES as readonly string[]).includes(row.po)
        ? (row.po as PoStatus)
        : 'Belum tercatat'
    );
    setActionStatus(
      (WORKFLOW_STATUSES as readonly string[]).includes(row.actionStatus)
        ? (row.actionStatus as WorkflowStatus)
        : 'Belum tercatat'
    );
    setProblem(
      (WORKFLOW_STATUSES as readonly string[]).includes(row.problem)
        ? (row.problem as WorkflowStatus)
        : 'Belum tercatat'
    );
    setNote(savedUpdate?.note || '');
  }, [row, savedUpdate]);

  useEffect(() => {
    if (!row) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [row, isSaving, onClose]);

  if (!row) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSave({
      action,
      category,
      po,
      actionStatus,
      problem,
      note,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h3 id="update-modal-title">Update Action Plan</h3>
            <p className="modal-sub">
              {row.area} · {row.regional} · <strong>{row.inc} INC</strong>
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            aria-label="Tutup"
            disabled={isSaving}
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <div className="modal-segment-box">
          <span className="modal-segment-label">Segmen / Incident</span>
          <div className="modal-segment-value">{row.segment}</div>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <div className="modal-field">
            <div className="modal-label-row">
              <label htmlFor="update-action-input">Action plan</label>
              <span className="char-counter">{action.length}/500</span>
            </div>
            <textarea
              id="update-action-input"
              rows={3}
              maxLength={500}
              placeholder="Tuliskan pembaruan action plan..."
              value={action}
              onChange={(e) => setAction(e.target.value)}
              disabled={isSaving}
            />
          </div>

          <div className="modal-grid">
            <div className="field">
              <label htmlFor="update-category-select">Kategori</label>
              <select
                id="update-category-select"
                value={category}
                onChange={(e) => setCategory(e.target.value as SolutionCategory)}
                disabled={isSaving}
              >
                {SOLUTION_CATEGORIES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="update-po-select">Kebutuhan PO</label>
              <select
                id="update-po-select"
                value={po}
                onChange={(e) => setPo(e.target.value as PoStatus)}
                disabled={isSaving}
              >
                {PO_STATUSES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="update-action-status-select">Status Action</label>
              <select
                id="update-action-status-select"
                value={actionStatus}
                onChange={(e) => setActionStatus(e.target.value as WorkflowStatus)}
                disabled={isSaving}
              >
                {WORKFLOW_STATUSES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="update-problem-status-select">Status Problem</label>
              <select
                id="update-problem-status-select"
                value={problem}
                onChange={(e) => setProblem(e.target.value as WorkflowStatus)}
                disabled={isSaving}
              >
                {WORKFLOW_STATUSES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="modal-field">
            <div className="modal-label-row">
              <label htmlFor="update-note-input">Catatan perubahan (opsional)</label>
              <span className="char-counter">{note.length}/300</span>
            </div>
            <input
              id="update-note-input"
              type="text"
              maxLength={300}
              placeholder="Contoh: Penyesuaian target eksekusi / status progres lapangan"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={isSaving}
            />
          </div>

          {!user && (
            <p className="modal-hint">
              Saat menekan tombol simpan, Anda akan diminta masuk dengan akun Google agar perubahan
              action plan tersimpan permanen.
            </p>
          )}

          {errorMessage && (
            <p className="modal-error" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="modal-actions">
            {savedUpdate && onResetOverride ? (
              <button
                type="button"
                className="btn-danger-ghost"
                disabled={isSaving}
                onClick={() => void onResetOverride()}
              >
                <RotateCcw aria-hidden="true" />
                Reset ke data awal
              </button>
            ) : (
              <span />
            )}

            <div className="modal-actions-right">
              <button
                type="button"
                className="btn-ghost"
                disabled={isSaving}
                onClick={onClose}
              >
                Batal
              </button>
              <button type="submit" className="btn-primary" disabled={isSaving}>
                <Save aria-hidden="true" />
                {isSaving
                  ? 'Menyimpan...'
                  : user
                    ? 'Simpan perubahan'
                    : 'Masuk Google & simpan'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
