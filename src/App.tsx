import { useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  Download,
  Layers3,
  LogIn,
  LogOut,
  Pencil,
  SlidersHorizontal,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { ActionUpdateModal } from './components/ActionUpdateModal';
import { AreaDetailModal } from './components/AreaDetailModal';
import { QuarterChart } from './components/Charts';
import { InfranexiaLogo } from './components/InfranexiaLogo';
import { RecordMap } from './components/RecordMap';
import {
  INITIAL_ROWS,
  IncidentRow,
  exportActionPlanToExcel,
  parseExcelBuffer,
} from './data/incidents';
import {
  ActionUpdatePayload,
  SavedActionUpdate,
  deleteUserActionUpdate,
  fetchUserActionUpdates,
  saveUserActionUpdate,
} from './lib/actionPlanStore';
import { auth, googleProvider } from './lib/firebase';

const SUBTITLE_TEXT =
  'Pantau pola gangguan berulang, progres solusi, dan kebutuhan eksekusi lintas area';

const AREA_FILTER_BUTTONS = [
  { value: 'AREA 1', label: 'Area 1', themeClass: 'area-btn-orange' },
  { value: 'AREA 2', label: 'Area 2', themeClass: 'area-btn-pink' },
  { value: 'AREA 3', label: 'Area 3', themeClass: 'area-btn-green' },
  { value: 'AREA 4', label: 'Area 4', themeClass: 'area-btn-navy' },
] as const;

function getAreaColorClass(area: string, bold = false): string | undefined {
  const upper = area.trim().toUpperCase();
  const suffix = bold ? '-bold' : '';
  if (upper === 'AREA 1') return `area-orange${suffix}`;
  if (upper === 'AREA 2') return `area-pink${suffix}`;
  if (upper === 'AREA 3') return `area-green${suffix}`;
  if (upper === 'AREA 4') return `area-navy${suffix}`;
  return undefined;
}

function countUniqueSegments(data: IncidentRow[]): number {
  const seen = new Set<string>();
  for (const r of data) {
    seen.add(
      `${r.area.trim().toUpperCase()}|${r.regional.trim().toUpperCase()}|${r.segment.trim().toUpperCase()}`
    );
  }
  return seen.size;
}

export default function App() {
  const [baseRows, setBaseRows] = useState<IncidentRow[]>(INITIAL_ROWS);
  const [savedUpdates, setSavedUpdates] = useState<Record<string, SavedActionUpdate>>({});
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [editingRow, setEditingRow] = useState<IncidentRow | null>(null);
  const [selectedAreaDetail, setSelectedAreaDetail] = useState<string | null>(null);
  const [isSavingUpdate, setIsSavingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState('');
  const [tableNotice, setTableNotice] = useState('');
  const [hasUploadedFile, setHasUploadedFile] = useState(false);

  const rows = useMemo(
    () =>
      baseRows.map((r) => {
        const saved = savedUpdates[r.rowKey];
        if (!saved) return r;
        return {
          ...r,
          action: saved.action,
          category: saved.category,
          po: saved.po,
          actionStatus: saved.actionStatus,
          problem: saved.problem,
        };
      }),
    [baseRows, savedUpdates]
  );

  const totalRecordDisplay = useMemo(() => countUniqueSegments(rows), [rows]);

  const filterExplanation = useMemo(() => {
    const topInc = rows.length ? Math.max(...rows.map((r) => r.inc)) : 0;
    const poRows = rows.filter((r) => r.po !== 'Belum tercatat');
    const pct = poRows.length
      ? Math.round((poRows.filter((r) => r.po === 'Need PO').length / poRows.length) * 100)
      : 0;
    return `Filter mengubah analisis baris terpetakan di bawah; KPI sumber ${totalRecordDisplay} segmen unik / ${topInc} / ${pct}% ${
      hasUploadedFile ? 'mengacu pada file terbaru.' : 'tetap sebagai acuan keseluruhan.'
    }`;
  }, [rows, totalRecordDisplay, hasUploadedFile]);

  // Filters & search/sort
  const [areaFilter, setAreaFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'high' | 'low' | 'name'>('high');

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadState, setUploadState] = useState<{
    text: string;
    type: '' | 'success' | 'error';
  }>({
    text: 'Data saat ini tetap tampil hingga file baru berhasil diproses. Gunakan sheet “List Segment_ALL” dengan kolom AREA, REGIONAL, SEGMENT A, # INC 2026, dan data kuartal.',
    type: '',
  });
  const [isProcessing, setIsProcessing] = useState(false);

  // Typing subtitle animation
  const [typedSubtitle, setTypedSubtitle] = useState(SUBTITLE_TEXT);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = () => {
      if (media.matches) {
        setTypedSubtitle(SUBTITLE_TEXT);
        return;
      }
      setTypedSubtitle(SUBTITLE_TEXT.slice(0, index));
      let delay = deleting ? 34 : 65;
      if (!deleting && index === SUBTITLE_TEXT.length) {
        deleting = true;
        delay = 1700;
      } else if (deleting && index === 0) {
        deleting = false;
        delay = 500;
      } else {
        index += deleting ? -1 : 1;
      }
      timer = setTimeout(tick, delay);
    };

    const handleChange = () => {
      if (timer) clearTimeout(timer);
      index = 0;
      deleting = false;
      tick();
    };

    if (!media.matches) {
      setTypedSubtitle('');
    }
    tick();

    media.addEventListener('change', handleChange);
    return () => {
      if (timer) clearTimeout(timer);
      media.removeEventListener('change', handleChange);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSavedUpdates({});
        return;
      }
      try {
        const loaded = await fetchUserActionUpdates(nextUser.uid);
        if (active) {
          setSavedUpdates(loaded);
        }
      } catch (err) {
        if (active) {
          console.error(err);
          setTableNotice('Gagal memuat perubahan tersimpan dari server.');
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Total incidents per Area 1..4 (deduplicating repeated segments)
  const areaIncidentStats = useMemo(() => {
    const areas = ['AREA 1', 'AREA 2', 'AREA 3', 'AREA 4'];
    return areas.map((area) => {
      const areaRows = rows.filter((r) => r.area.trim().toUpperCase() === area);

      const uniqueAreaMap = new Map<string, IncidentRow>();
      for (const r of areaRows) {
        const key = `${r.regional.trim().toUpperCase()}|${r.segment.trim().toUpperCase()}`;
        const existing = uniqueAreaMap.get(key);
        if (!existing || r.inc > existing.inc) {
          uniqueAreaMap.set(key, r);
        }
      }
      const uniqueAreaRows = [...uniqueAreaMap.values()];
      const totalInc = uniqueAreaRows.reduce((sum, r) => sum + r.inc, 0);
      const regionals = [...new Set(uniqueAreaRows.map((r) => r.regional))].sort((a, b) =>
        a.localeCompare(b, 'id')
      );

      return { area, totalInc, hasData: uniqueAreaRows.length > 0, regionals };
    });
  }, [rows]);

  // Filtered rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.toLocaleLowerCase('id');
    return rows.filter((r) => {
      if (areaFilter && r.area.trim().toUpperCase() !== areaFilter) return false;
      if (q && !(r.segment + ' ' + r.action).toLocaleLowerCase('id').includes(q)) return false;
      return true;
    });
  }, [rows, areaFilter, searchQuery]);

  // Unique segments from filtered rows
  const uniqueSegments = useMemo(() => {
    const map = new Map<string, IncidentRow>();
    for (const r of filteredRows) {
      const key = `${r.area}|${r.regional}|${r.segment}`;
      if (!map.has(key)) map.set(key, r);
    }
    return [...map.values()];
  }, [filteredRows]);

  // Ranking top 5
  const rankedSegments = useMemo(
    () => [...uniqueSegments].sort((a, b) => b.inc - a.inc).slice(0, 5),
    [uniqueSegments]
  );

  // Quarter counts
  const quarterCounts = useMemo(
    () => [0, 1, 2, 3].map((i) => uniqueSegments.filter((r) => r.quarters[i] === 'Y').length),
    [uniqueSegments]
  );

  // Grouped & sorted table rows (deduplicates Segmen/incident, Area, # INC per unique segment)
  const groupedPriorityRows = useMemo(() => {
    const groups = new Map<
      string,
      {
        key: string;
        area: string;
        regional: string;
        segment: string;
        inc: number;
        items: IncidentRow[];
      }
    >();

    for (const r of filteredRows) {
      const key = `${r.area.trim().toUpperCase()}|${r.regional.trim().toUpperCase()}|${r.segment.trim().toUpperCase()}`;
      const existing = groups.get(key);
      if (existing) {
        existing.inc = Math.max(existing.inc, r.inc);
        existing.items.push(r);
      } else {
        groups.set(key, {
          key,
          area: r.area,
          regional: r.regional,
          segment: r.segment,
          inc: r.inc,
          items: [r],
        });
      }
    }

    const list = [...groups.values()];
    list.sort((a, b) =>
      sortOrder === 'name'
        ? a.segment.localeCompare(b.segment, 'id')
        : sortOrder === 'low'
          ? a.inc - b.inc || a.segment.localeCompare(b.segment, 'id')
          : b.inc - a.inc || a.segment.localeCompare(b.segment, 'id')
    );
    return list;
  }, [filteredRows, sortOrder]);

  const isFileValid = !!selectedFile && /\.(xlsx|xls)$/i.test(selectedFile.name);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (!file) {
      setUploadState({
        text: 'Pilih file Excel untuk memperbarui dashboard.',
        type: '',
      });
      return;
    }
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      setUploadState({
        text: 'File siap diproses. Klik Proses & perbarui dashboard.',
        type: '',
      });
    } else {
      setUploadState({
        text: 'Format tidak valid. Pilih file .xlsx atau .xls.',
        type: 'error',
      });
    }
  };

  const handleProcessFile = async () => {
    if (!selectedFile || !/\.(xlsx|xls)$/i.test(selectedFile.name)) {
      setUploadState({
        text: 'Format tidak valid. Pilih file .xlsx atau .xls.',
        type: 'error',
      });
      return;
    }

    setIsProcessing(true);
    setUploadState({
      text: `Memproses ${selectedFile.name}…`,
      type: '',
    });

    try {
      const buffer = await selectedFile.arrayBuffer();
      const incoming = parseExcelBuffer(buffer);
      setBaseRows(incoming);
      setAreaFilter('');
      setSearchQuery('');
      setSortOrder('high');

      setHasUploadedFile(true);
      const uniqueCount = countUniqueSegments(incoming);
      setUploadState({
        text: `Berhasil memuat ${incoming.length} baris (${uniqueCount} segmen unik) dari ${selectedFile.name}. Dashboard telah diperbarui.`,
        type: 'success',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Terjadi kesalahan.';
      setUploadState({
        text: `File gagal diproses: ${message} Data dashboard sebelumnya tetap ditampilkan.`,
        type: 'error',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleResetFilters = () => {
    setAreaFilter('');
    setSearchQuery('');
    setSortOrder('high');
  };

  const handleGoogleSignIn = async () => {
    setTableNotice('');
    try {
      await signInWithPopup(auth, googleProvider);
      setTableNotice('Akun Google terhubung. Perubahan action plan tersimpan ke cloud.');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setTableNotice('Gagal masuk dengan akun Google. Periksa izin pop-up browser Anda.');
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await signOut(auth);
      setTableNotice('Berhasil keluar dari akun Google.');
    } catch {
      setTableNotice('Gagal keluar dari akun Google.');
    }
  };

  const handleSaveActionUpdate = async (payload: ActionUpdatePayload) => {
    if (!editingRow) return;
    setUpdateError('');
    setIsSavingUpdate(true);
    try {
      let currentUser = auth.currentUser;
      if (!currentUser) {
        const cred = await signInWithPopup(auth, googleProvider);
        currentUser = cred.user;
      }
      const saved = await saveUserActionUpdate(currentUser.uid, editingRow, payload);
      setSavedUpdates((prev) => ({
        ...prev,
        [saved.rowKey]: saved,
      }));
      setTableNotice(`Action plan untuk "${editingRow.segment}" berhasil disimpan.`);
      setEditingRow(null);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setUpdateError('Proses masuk Google dibatalkan. Silakan masuk untuk menyimpan perubahan.');
      } else if (err instanceof Error) {
        setUpdateError(
          err.message.startsWith('{')
            ? 'Gagal menyimpan perubahan ke database. Pastikan akun Anda terverifikasi.'
            : err.message
        );
      } else {
        setUpdateError('Gagal menyimpan perubahan action plan.');
      }
    } finally {
      setIsSavingUpdate(false);
    }
  };

  const handleResetActionUpdate = async () => {
    if (!editingRow || !auth.currentUser) return;
    setUpdateError('');
    setIsSavingUpdate(true);
    try {
      await deleteUserActionUpdate(auth.currentUser.uid, editingRow.rowKey);
      setSavedUpdates((prev) => {
        const next = { ...prev };
        delete next[editingRow.rowKey];
        return next;
      });
      setTableNotice(`Action plan untuk "${editingRow.segment}" dikembalikan ke data awal.`);
      setEditingRow(null);
    } catch {
      setUpdateError('Gagal menghapus pembaruan tersimpan.');
    } finally {
      setIsSavingUpdate(false);
    }
  };

  const savedOverrideCount = useMemo(
    () => baseRows.filter((r) => Boolean(savedUpdates[r.rowKey])).length,
    [baseRows, savedUpdates]
  );

  const handleDownloadExcel = () => {
    try {
      const filename = exportActionPlanToExcel(rows, savedUpdates);
      setTableNotice(`Berhasil mengunduh ${rows.length} baris data ke ${filename}.`);
    } catch {
      setTableNotice('Gagal membuat file Excel. Silakan coba kembali.');
    }
  };

  return (
    <main className="shell">
      <header className="top">
        <div className="eyebrow">• Periode 2026</div>
        <div className="top-title-row">
          <h1 id="page-title">
            <span>Repetitive Incident</span>
          </h1>
          <div className="header-right">
            <InfranexiaLogo />
          </div>
        </div>
        <p id="dashboard-subtitle" className="subtitle" aria-label={SUBTITLE_TEXT}>
          <span className="subtitle-measure" aria-hidden="true">
            {SUBTITLE_TEXT}
          </span>
          <span id="subtitle-typing" className="subtitle-typing" aria-hidden="true">
            {typedSubtitle}
          </span>
        </p>
      </header>

      <section className="kpis" aria-label="KPI utama">
        <article className="card" style={{ ['--accent' as string]: '#5495ff' }}>
          <RecordMap />
          <div className="kpi-label">
            TOTAL RECORD <Layers3 aria-hidden="true" />
          </div>
          <div className="kpi-value" id="total-record">
            {totalRecordDisplay}
          </div>
          <p className="kpi-note">
            Total record unik pada <b>List Segment_ALL</b> (tanpa pengulangan segmen)
          </p>
        </article>

        <article className="card" style={{ ['--accent' as string]: '#49d5d0' }}>
          <div className="kpi-label">
            TOTAL GANGGUAN <TrendingUp aria-hidden="true" />
          </div>
          <div
            id="top-area-list"
            className="top-area-list"
            aria-label="Total gangguan yang terjadi untuk Area 1 sampai Area 4"
          >
            {areaIncidentStats.map(({ area, totalInc, hasData, regionals }, i) => {
              const areaLabel = area.replace('AREA ', 'Area ');
              const areaUpper = area.trim().toUpperCase();
              const areaColorClass =
                areaUpper === 'AREA 1'
                  ? 'area-orange'
                  : areaUpper === 'AREA 2'
                    ? 'area-pink'
                    : areaUpper === 'AREA 3'
                      ? 'area-green'
                      : areaUpper === 'AREA 4'
                        ? 'area-navy'
                        : '';
              const regionalColorClass =
                areaUpper === 'AREA 1'
                  ? 'area-orange-bold'
                  : areaUpper === 'AREA 2'
                    ? 'area-pink-bold'
                    : areaUpper === 'AREA 3'
                      ? 'area-green-bold'
                      : areaUpper === 'AREA 4'
                        ? 'area-navy-bold'
                        : undefined;
              return (
                <button
                  key={area}
                  type="button"
                  className="top-area-item top-area-item-btn"
                  disabled={!hasData}
                  onClick={() => hasData && setSelectedAreaDetail(area)}
                  title={
                    hasData
                      ? `Klik untuk melihat detail area terganggu di ${areaLabel}`
                      : `Tidak ada data untuk ${areaLabel}`
                  }
                  aria-label={
                    hasData
                      ? `${areaLabel}: ${totalInc.toLocaleString('id-ID')} total gangguan. Klik untuk melihat rincian.`
                      : `${areaLabel}: tidak ada data`
                  }
                >
                  <div className="top-area-head">
                    <span className={`top-area-name${areaColorClass ? ` ${areaColorClass}` : ''}`}>
                      {areaLabel}
                    </span>
                    <strong
                      className="top-area-count"
                      id={i === 0 ? 'top-incident' : undefined}
                    >
                      {hasData ? totalInc.toLocaleString('id-ID') : '—'}
                    </strong>
                  </div>
                  <span className="top-detail" id={i === 0 ? 'top-detail' : undefined}>
                    {hasData ? (
                      <span className={regionalColorClass}>{regionals.join(' · ')}</span>
                    ) : (
                      `Tidak ada data untuk ${areaLabel}.`
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </article>
      </section>

      <section className="panel upload-panel" aria-labelledby="upload-title">
        <div className="panel-heading">
          <div className="heading-left">
            <Upload aria-hidden="true" />
            <h2 id="upload-title">Upload data Excel</h2>
          </div>
        </div>
        <div className="upload-row">
          <label htmlFor="excel-file" className="small">
            Pilih file .xlsx atau .xls
          </label>
          <input
            ref={fileInputRef}
            id="excel-file"
            type="file"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={handleFileChange}
          />
          <span id="upload-name" className="upload-name">
            {selectedFile ? selectedFile.name : 'Belum ada file dipilih'}
          </span>
          <button
            id="process-file"
            className="reset"
            type="button"
            disabled={!isFileValid || isProcessing}
            onClick={handleProcessFile}
          >
            Proses &amp; perbarui dashboard
          </button>
        </div>
        <p
          id="upload-message"
          className={`upload-message ${uploadState.type}`}
          role="status"
          aria-live="polite"
        >
          {uploadState.text}
        </p>
      </section>

      <section className="panel filters" aria-labelledby="filter-title">
        <div className="panel-heading">
          <div className="heading-left">
            <SlidersHorizontal aria-hidden="true" />
            <h2 id="filter-title">Filter monitoring</h2>
          </div>
          <button id="reset-filters" className="reset" type="button" onClick={handleResetFilters}>
            Reset filter
          </button>
        </div>
        <div className="area-filter-buttons" role="group" aria-label="Pilih Area 1 sampai Area 4">
          {AREA_FILTER_BUTTONS.map((btn) => {
            const isActive = areaFilter === btn.value;
            return (
              <button
                key={btn.value}
                type="button"
                className={`area-filter-btn ${btn.themeClass}${isActive ? ' active' : ''}`}
                aria-pressed={isActive}
                onClick={() => setAreaFilter((prev) => (prev === btn.value ? '' : btn.value))}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
        <div className="filter-foot">
          <span>
            <span id="filter-explanation">{filterExplanation}</span>
          </span>
          <span id="filter-summary">
            <strong>{filteredRows.length}</strong> baris ditampilkan
          </span>
        </div>
      </section>

      <section className="grid2" aria-label="Tren dan ranking">
        <article className="panel">
          <h2>Jejak repetitive per kuartal</h2>
          <p className="panel-sub">
            Jumlah segmen unik terpetakan dengan penanda YES pada setiap kuartal
          </p>
          <div className="chart-box">
            <QuarterChart counts={quarterCounts} />
          </div>
          <div className="legend-note">
            Q4 mengacu pada kolom Q4 dalam spreadsheet. Satu segmen dapat muncul di beberapa
            kuartal.
          </div>
        </article>

        <article className="panel">
          <h2>Ranking segmen</h2>
          <p className="panel-sub">Nilai # INC 2026 tertinggi · segmen unik</p>
          <div id="ranking" className="rank-list">
            {rankedSegments.length ? (
              rankedSegments.map((r, i) => {
                const maxInc = rankedSegments[0]?.inc || 0;
                const widthPct = maxInc ? (r.inc / maxInc) * 100 : 0;
                const segmentColorClass = getAreaColorClass(r.area, true);
                return (
                  <div key={`${r.area}|${r.regional}|${r.segment}`} className="rank-row">
                    <span className="rank-num">{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <div
                        className={`rank-name${segmentColorClass ? ` ${segmentColorClass}` : ''}`}
                        title={r.segment}
                      >
                        {r.segment}
                      </div>
                      <div className="rank-track">
                        <div className="rank-fill" style={{ width: `${widthPct}%` }} />
                      </div>
                    </div>
                    <span className="rank-count">{r.inc}</span>
                  </div>
                );
              })
            ) : (
              <p className="small">Tidak ada segmen yang cocok.</p>
            )}
          </div>
        </article>
      </section>

      <section className="panel table-panel" aria-labelledby="priority-title">
        <div className="table-head">
          <div>
            <h2 id="priority-title">Daftar prioritas incident</h2>
            <p className="panel-sub">
              Diurutkan menurut jumlah incident; beberapa action plan dapat merujuk ke segmen yang
              sama.
            </p>
          </div>
          <div className="right">
            <input
              id="search-input"
              type="search"
              aria-label="Cari segmen atau action plan"
              placeholder="Cari segmen / action plan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <select
              id="sort-select"
              aria-label="Urutkan daftar"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as 'high' | 'low' | 'name')}
            >
              <option value="high">Incident tertinggi</option>
              <option value="low">Incident terendah</option>
              <option value="name">Nama segmen A–Z</option>
            </select>
            <button
              type="button"
              id="download-excel-btn"
              className="download-btn"
              onClick={handleDownloadExcel}
            >
              <Download aria-hidden="true" />
              <span>Download Excel</span>
            </button>
            {authReady &&
              (user ? (
                <button
                  type="button"
                  className="auth-btn signed-in"
                  title={user.email || 'Akun Google'}
                  onClick={handleGoogleSignOut}
                >
                  <LogOut aria-hidden="true" />
                  <span>{user.email ? user.email.split('@')[0] : 'Keluar'}</span>
                </button>
              ) : (
                <button type="button" className="auth-btn" onClick={handleGoogleSignIn}>
                  <LogIn aria-hidden="true" />
                  <span>Masuk simpan</span>
                </button>
              ))}
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Prioritas</th>
                <th>Segmen / incident</th>
                <th>Area · regional</th>
                <th># INC</th>
                <th>Action plan</th>
                <th>Kategori</th>
                <th>PO</th>
                <th>Action</th>
                <th>Problem</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody id="incident-body">
              {groupedPriorityRows.length ? (
                groupedPriorityRows.flatMap((group, groupIndex) => {
                  const spanCount = group.items.length;
                  const areaUpper = group.area.trim().toUpperCase();
                  const areaClass =
                    areaUpper === 'AREA 1'
                      ? 'area-orange-bold'
                      : areaUpper === 'AREA 2'
                        ? 'area-pink-bold'
                        : areaUpper === 'AREA 3'
                          ? 'area-green-bold'
                          : areaUpper === 'AREA 4'
                            ? 'area-navy-bold'
                            : undefined;
                  const regionalClass =
                    areaUpper === 'AREA 1'
                      ? 'area-orange'
                      : areaUpper === 'AREA 2'
                        ? 'area-pink'
                        : areaUpper === 'AREA 3'
                          ? 'area-green'
                          : areaUpper === 'AREA 4'
                            ? 'area-navy'
                            : 'regional-muted';

                  return group.items.map((r, itemIndex) => {
                    const savedUpdate = savedUpdates[r.rowKey];
                    const isFirst = itemIndex === 0;
                    const rowClass = [
                      isFirst ? 'group-start' : 'group-sub',
                      savedUpdate ? 'row-updated' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    return (
                      <tr key={r.id} className={rowClass}>
                        {isFirst && (
                          <>
                            <td
                              rowSpan={spanCount}
                              className={spanCount > 1 ? 'group-span-cell' : undefined}
                              style={{ color: '#7d93af', fontWeight: 800 }}
                            >
                              {String(groupIndex + 1).padStart(2, '0')}
                            </td>
                            <td
                              rowSpan={spanCount}
                              className={`segment-cell${spanCount > 1 ? ' group-span-cell' : ''}`}
                            >
                              <span className={areaClass}>{group.segment}</span>
                            </td>
                            <td
                              rowSpan={spanCount}
                              className={spanCount > 1 ? 'group-span-cell' : undefined}
                            >
                              <span className={areaClass}>{group.area}</span>
                              <br />
                              <span className={regionalClass}>{group.regional}</span>
                            </td>
                            <td
                              rowSpan={spanCount}
                              className={`num-cell${spanCount > 1 ? ' group-span-cell group-span-inc' : ''}`}
                            >
                              {group.inc}
                            </td>
                          </>
                        )}
                        <td className="action-cell">
                          <div>{r.action || 'Belum tercatat'}</div>
                          {savedUpdate && (
                            <div className="action-updated-meta">
                              <span className="action-updated-tag">Diperbarui</span>
                              {savedUpdate.note && (
                                <span className="action-updated-note">{savedUpdate.note}</span>
                              )}
                            </div>
                          )}
                        </td>
                        <td>{r.category}</td>
                        <td>
                          <span
                            className={`badge ${
                              r.po === 'Need PO' ? 'po' : r.po === 'No Need PO' ? 'nopo' : 'na'
                            }`}
                          >
                            {r.po}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              r.actionStatus === 'Open'
                                ? 'open'
                                : r.actionStatus === 'Closed'
                                  ? 'closed'
                                  : 'na'
                            }`}
                          >
                            {r.actionStatus}
                          </span>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              r.problem === 'Open'
                                ? 'open'
                                : r.problem === 'Closed'
                                  ? 'closed'
                                  : 'na'
                            }`}
                          >
                            {r.problem}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="row-update-btn"
                            onClick={() => {
                              setUpdateError('');
                              setEditingRow(r);
                            }}
                          >
                            <Pencil aria-hidden="true" />
                            Update
                          </button>
                        </td>
                      </tr>
                    );
                  });
                })
              ) : (
                <tr>
                  <td colSpan={10} className="empty">
                    Tidak ada incident yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div id="table-bottom" className="table-bottom table-bottom-flex">
          <span>
            Menampilkan {filteredRows.length} baris action plan dari {rows.length} baris terpetakan ·{' '}
            {uniqueSegments.length} segmen unik sesuai filter
            {savedOverrideCount > 0 ? ` · ${savedOverrideCount} action plan diperbarui` : ''}.
          </span>
          {tableNotice && (
            <span className="table-notice" role="status" aria-live="polite">
              {tableNotice}
            </span>
          )}
        </div>
      </section>

      <footer id="source-footer">Created by Phone-Chowe 2026</footer>

      <ActionUpdateModal
        row={editingRow}
        savedUpdate={editingRow ? savedUpdates[editingRow.rowKey] : undefined}
        user={user}
        isSaving={isSavingUpdate}
        errorMessage={updateError}
        onClose={() => setEditingRow(null)}
        onSave={handleSaveActionUpdate}
        onResetOverride={
          editingRow && savedUpdates[editingRow.rowKey] ? handleResetActionUpdate : undefined
        }
      />

      <AreaDetailModal
        area={selectedAreaDetail}
        rows={rows}
        savedUpdates={savedUpdates}
        onClose={() => setSelectedAreaDetail(null)}
      />
    </main>
  );
}
