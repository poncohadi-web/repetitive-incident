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
import { AreaDoughnutChart, QuarterChart } from './components/Charts';
import { FilterSelect } from './components/FilterSelect';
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

function countBy(data: IncidentRow[], key: keyof IncidentRow): Record<string, number> {
  return data.reduce<Record<string, number>>((acc, row) => {
    const val = String(row[key]);
    acc[val] = (acc[val] || 0) + 1;
    return acc;
  }, {});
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
  const [regionalFilter, setRegionalFilter] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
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

  // Dropdown options
  const areaOptions = useMemo(
    () => [...new Set(rows.map((r) => r.area))].sort((a, b) => a.localeCompare(b, 'id')),
    [rows]
  );
  const regionalOptions = useMemo(
    () => [...new Set(rows.map((r) => r.regional))].sort((a, b) => a.localeCompare(b, 'id')),
    [rows]
  );
  const segmentOptions = useMemo(
    () => [...new Set(rows.map((r) => r.segment))].sort((a, b) => a.localeCompare(b, 'id')),
    [rows]
  );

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
      if (areaFilter && r.area !== areaFilter) return false;
      if (regionalFilter && r.regional !== regionalFilter) return false;
      if (segmentFilter && r.segment !== segmentFilter) return false;
      if (statusFilter && r.problem !== statusFilter) return false;
      if (categoryFilter && r.category !== categoryFilter) return false;
      if (q && !(r.segment + ' ' + r.action).toLocaleLowerCase('id').includes(q)) return false;
      return true;
    });
  }, [rows, areaFilter, regionalFilter, segmentFilter, statusFilter, categoryFilter, searchQuery]);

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

  // Area distribution
  const areaDistribution = useMemo(() => {
    const counts = countBy(uniqueSegments, 'area');
    const labels = Object.keys(counts).sort();
    const values = labels.map((l) => counts[l]);
    return { labels, values };
  }, [uniqueSegments]);

  // Top 4 regionals
  const topRegionals = useMemo(() => {
    const counts = countBy(uniqueSegments, 'regional');
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
  }, [uniqueSegments]);

  // Status monitoring bars
  const statusBars = useMemo(() => {
    const items: Array<{ label: string; count: number; color: string }> = [];
    const groups: Array<[string, keyof IncidentRow]> = [
      ['Problem', 'problem'],
      ['Action plan', 'actionStatus'],
    ];
    const states: Array<[string, string]> = [
      ['Open', '#ff7785'],
      ['Closed', '#49d5a5'],
      ['Belum tercatat', '#7186a4'],
    ];

    for (const [title, key] of groups) {
      const counts = countBy(filteredRows, key);
      for (const [name, color] of states) {
        items.push({
          label: `${title} · ${name}`,
          count: counts[name] || 0,
          color,
        });
      }
    }
    return items;
  }, [filteredRows]);

  // Category & PO breakdown
  const categoryCounts = useMemo(() => countBy(filteredRows, 'category'), [filteredRows]);
  const poCounts = useMemo(() => countBy(filteredRows, 'po'), [filteredRows]);

  // Sorted table rows
  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) =>
      sortOrder === 'name'
        ? a.segment.localeCompare(b.segment, 'id')
        : sortOrder === 'low'
          ? a.inc - b.inc
          : b.inc - a.inc
    );
    return copy;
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
      setRegionalFilter('');
      setSegmentFilter('');
      setStatusFilter('');
      setCategoryFilter('');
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
    setRegionalFilter('');
    setSegmentFilter('');
    setStatusFilter('');
    setCategoryFilter('');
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
        <div className="filter-grid">
          <div className="field">
            <label htmlFor="area-filter">Area</label>
            <FilterSelect
              id="area-filter"
              value={areaFilter}
              onChange={setAreaFilter}
              placeholderLabel="Semua area"
              options={areaOptions.map((v) => {
                const upper = v.trim().toUpperCase();
                const colorClass =
                  upper === 'AREA 1'
                    ? 'area-orange-bold'
                    : upper === 'AREA 2'
                      ? 'area-pink-bold'
                      : upper === 'AREA 3'
                        ? 'area-green-bold'
                        : upper === 'AREA 4'
                          ? 'area-navy-bold'
                          : undefined;
                return {
                  value: v,
                  label: v,
                  colorClass,
                };
              })}
            />
          </div>
          <div className="field">
            <label htmlFor="regional-filter">Regional</label>
            <FilterSelect
              id="regional-filter"
              value={regionalFilter}
              onChange={setRegionalFilter}
              placeholderLabel="Semua regional"
              options={regionalOptions.map((v) => {
                const upper = v.trim().toUpperCase();
                const isOrangeRegional =
                  upper === 'SUMBAGTENG' || upper === 'SUMBAGSEL' || upper === 'SUMBAGUT';
                const isPinkRegional = upper === 'EASTERN JABOTABEK' || upper === 'WEST JAVA';
                const isGreenRegional =
                  upper === 'CENTRAL JAVA & DIY' ||
                  upper === 'EAST JAVA' ||
                  upper === 'BALI NUSRA';
                const isNavyRegional =
                  upper === 'KALIMANTAN' || upper === 'PUMA' || upper === 'SULAWESI';
                return {
                  value: v,
                  label: v,
                  colorClass: isOrangeRegional
                    ? 'area-orange-bold'
                    : isPinkRegional
                      ? 'area-pink-bold'
                      : isGreenRegional
                        ? 'area-green-bold'
                        : isNavyRegional
                          ? 'area-navy-bold'
                          : undefined,
                };
              })}
            />
          </div>
          <div className="field">
            <label htmlFor="segment-filter">Segmen</label>
            <select
              id="segment-filter"
              value={segmentFilter}
              onChange={(e) => setSegmentFilter(e.target.value)}
            >
              <option value="">Semua segmen</option>
              {segmentOptions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="status-filter">Status problem</label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Semua status</option>
              <option value="Open">Open</option>
              <option value="Closed">Closed</option>
              <option value="Belum tercatat">Belum tercatat</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="category-filter">Kategori solusi</label>
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">Semua kategori</option>
              <option value="Ultimate">Ultimate</option>
              <option value="Workaround">Workaround</option>
              <option value="Belum tercatat">Belum tercatat</option>
            </select>
          </div>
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
                return (
                  <div key={`${r.area}|${r.regional}|${r.segment}`} className="rank-row">
                    <span className="rank-num">{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <div className="rank-name" title={r.segment}>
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

      <section className="grid3" aria-label="Distribusi dan status">
        <article className="panel">
          <h2>Distribusi area &amp; regional</h2>
          <p className="panel-sub">Jumlah segmen unik dalam data terpetakan</p>
          <div className="chart-box short">
            <AreaDoughnutChart labels={areaDistribution.labels} values={areaDistribution.values} />
          </div>
          <div id="regional-list" className="legend-note">
            {topRegionals.length
              ? `Regional teratas: ${topRegionals.map(([n, v]) => `${n} (${v})`).join(' · ')}`
              : 'Tidak ada data regional.'}
          </div>
        </article>

        <article className="panel">
          <h2>Status monitoring</h2>
          <p className="panel-sub">Status problem dan action plan · baris terpetakan</p>
          <div id="status-list" className="stat-list">
            {statusBars.map((item) => {
              const pct = filteredRows.length ? (item.count / filteredRows.length) * 100 : 0;
              return (
                <div key={item.label}>
                  <div className="stat-top">
                    <span>{item.label}</span>
                    <span>{item.count}</span>
                  </div>
                  <div className="stat-track">
                    <div
                      className="stat-fill"
                      style={{ width: `${pct}%`, background: item.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mini-foot">Status yang kosong tetap dipisahkan sebagai “Belum tercatat”.</p>
        </article>

        <article className="panel">
          <h2>Kategori &amp; kebutuhan PO</h2>
          <p className="panel-sub">Komposisi action item terpetakan</p>
          <div id="solution-list" className="solution-list">
            {(
              [
                ['Ultimate', '#5495ff'],
                ['Workaround', '#49d5d0'],
                ['Belum tercatat', '#8798ae'],
              ] as const
            ).map(([name, color]) => (
              <div key={name} className="solution-row">
                <span>
                  <i className="swatch" style={{ background: color }} />
                  {name}
                </span>
                <b>{categoryCounts[name] || 0}</b>
              </div>
            ))}
          </div>
          <div id="po-detail" className="po-highlight">
            <strong>{poCounts['Need PO'] || 0} butuh PO</strong>
            {poCounts['No Need PO'] || 0} tidak butuh PO · {poCounts['Belum tercatat'] || 0} belum
            tercatat pada baris terpetakan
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
              {sortedRows.length ? (
                sortedRows.map((r, i) => {
                  const savedUpdate = savedUpdates[r.rowKey];
                  const areaUpper = r.area.trim().toUpperCase();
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
                  return (
                    <tr key={r.id} className={savedUpdate ? 'row-updated' : undefined}>
                      <td style={{ color: '#7d93af', fontWeight: 800 }}>
                        {String(i + 1).padStart(2, '0')}
                      </td>
                      <td className="segment-cell">{r.segment}</td>
                      <td>
                        <span className={areaClass}>{r.area}</span>
                        <br />
                        <span className={regionalClass}>{r.regional}</span>
                      </td>
                      <td className="num-cell">{r.inc}</td>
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
                            r.problem === 'Open' ? 'open' : r.problem === 'Closed' ? 'closed' : 'na'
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
