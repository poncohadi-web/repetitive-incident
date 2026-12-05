import * as XLSX from 'xlsx';

export interface IncidentRow {
  id: number;
  area: string;
  regional: string;
  segment: string;
  inc: number;
  quarters: string;
  action: string;
  category: string;
  po: string;
  actionStatus: string;
  problem: string;
}

const RAW_ROWS: Array<[string, string, string, number, string, string, string, string, string, string]> = [
  ['AREA 1', 'SUMBAGSEL', 'ME-D1-KAGA <> OKI068_KAYULABU', 65, 'YYY N', 'NIQE Oki068 Kayulabu - Kayu Agung', 'Ultimate', 'Need PO', 'Closed', 'Open'],
  ['AREA 1', 'SUMBAGSEL', 'ME-D1-KAGA <> OKI068_KAYULABU', 65, 'YYY N', 'NIQE Oki068 Kayulabu - Tugu Mulyo', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGSEL', 'ME-D1-KAGA <> OKI068_KAYULABU', 65, 'YYY N', 'Radio IP Oki068', 'Ultimate', 'Need PO', 'Closed', 'Open'],
  ['AREA 1', 'SUMBAGSEL', 'ME-D1-KAGA <> OKI068_KAYULABU', 65, 'YYY N', 'Penempatan team di Kayu Labu', 'Workaround', 'No Need PO', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO BB Sangata - Miau Baru & Miau Baru - Tanjung Redep', 52, 'YYYY', 'Add new protection DWDM via OSP via SGT – BGL – Simp Perdau', 'Ultimate', '', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO BB Sangata - Miau Baru & Miau Baru - Tanjung Redep', 52, 'YYYY', 'Upgrade backup Ceragon Miau Baru – Sangata3 from 900Mb to 3Gb', 'Workaround', '', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO Access Kendawangan – KTP021 Manismata', 45, 'YYNN', 'Ring FO KTP034 Air Upas - KTP024 Marau - KTP032 Tanjung', 'Ultimate', '', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO Access Kendawangan – KTP021 Manismata', 45, 'YYNN', 'Ring FO Manismata – Sukamara | Lamandau', 'Ultimate', '', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO Access Kendawangan – KTP021 Manismata', 45, 'YYNN', 'Leased Line OSP FO TBG / IOH Kendawangan - Manismata', 'Ultimate', '', 'Open', 'Open'],
  ['AREA 4', 'SULAWESI', 'L2SW DGL019 (Bobo) - Metro Palu', 40, 'YYYY', 'New link OSP ±40 km PSO060-GPON Batalemba', 'Ultimate', '', 'Open', 'Open'],
  ['AREA 4', 'SULAWESI', 'L2SW DGL019 (Bobo) - Metro Palu', 40, 'YYYY', 'New squat at cluster Puncak Dingin', 'Workaround', '', 'Closed', 'Open'],
  ['AREA 4', 'SULAWESI', 'L2SW DGL019 (Bobo) - Metro Palu', 40, 'YYYY', 'Dual homing L2SW Lore Piore to Metro Poso & Metro Palu', 'Ultimate', '', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGSEL', 'ME-D1-KAGA <> OKI072_GADING RAJA', 21, 'YYYN', 'Dual homing OKI019 - OKI026', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGSEL', 'ME-D1-KAGA <> OKI072_GADING RAJA', 21, 'YYYN', 'QE Repair FO', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 4', 'SULAWESI', 'Soni - Pasir Putih', 17, 'YYYY', 'Perbaikan link degradasi', '', '', 'Open', 'Open'],
  ['AREA 4', 'PUMA', 'Lumute - Masohi', 15, 'YYNN', 'Repair FO Manusela, plan dual track Manusela', '', '', 'Open', 'Open'],
  ['AREA 4', 'SULAWESI', 'Sinjai - Palatae', 14, 'YNYY', 'Dual homing GPON Tanabatue ke Metro Sinjai via Palatae', 'Ultimate', '', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO CUT STO BUNTOK - KKP007 TIMPAH', 13, 'YYNN', '', '', '', '', ''],
  ['AREA 4', 'SULAWESI', 'Pasarwajo - Umalaoge', 13, 'YYYN', 'New Link Lasalimu - Burangga untuk closed ring Pulau Buton', '', '', 'Open', 'Open'],
  ['AREA 4', 'PUMA', 'Wahai - Lumute', 13, 'YYNN', 'New FO MSH043 - MSH044', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGUT', 'Kutacane - Tiga Binanga', 13, 'YYNY', 'NIQE Kutacane - Tigabinanga', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 4', 'SULAWESI', 'SLY016 - Bontosikuyu', 12, 'NNYY', '', '', '', '', ''],
  ['AREA 4', 'KALIMANTAN', 'FO BB Tanjung Selor - Malinau', 11, 'NYYN', '', '', '', '', ''],
  ['AREA 4', 'PUMA', 'Masohi - Tumalehu', 11, 'YNNN', 'Repair FO Manusela, plan dual track Manusela', '', '', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO Access BEK002 Ledo – BEK003 Sangauledo – BEK064 Ceria Prima', 10, 'NYYY', 'Pengamanan KU menggunakan armour cable / subduct 3 km', '', 'Need PO', 'Open', 'Open'],
  ['AREA 4', 'PUMA', 'Manokwari - Prafi', 10, 'YYNN', 'Closed ring Manokwari - Prafi - Aimas - Manokwari', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGSEL', 'TSEL_METRO_SW-D1-PLJ-TSEL-PBI020', 9, 'YYNN', 'NIQE PBI064 - Cintamanis untuk ring integration', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGTENG', 'Feeder Lubuk Gaung (ODC-FH to OLT Lubuk Gaung)', 9, 'YYNN', '', '', '', '', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'Power Problem Telkom Miau Baru', 9, 'NYYN', '', '', '', '', ''],
  ['AREA 4', 'SULAWESI', 'Tambu - Soni & Soni - Pasir Putih', 9, 'NYYN', '', '', '', '', 'Open'],
  ['AREA 1', 'SUMBAGSEL', 'OKI072 Gading Raja - OKI068 Kayulabu', 8, 'NNNY', '', '', '', '', ''],
  ['AREA 4', 'KALIMANTAN', 'FO CUT TELKOM KETAPANG - KTP014 SEI MELAYU', 8, 'NYYN', '', '', '', '', ''],
  ['AREA 4', 'SULAWESI', 'Sofifi - Malifut', 7, 'YNNY', 'Ring Jailolo - Ibu - Galela - Tobelo', '', '', 'Open', 'Open'],
  ['AREA 4', 'KALIMANTAN', 'FO CUT TELKOM PARENGGEAN – L2SW SPT077 BERINGIN AGUNG', 7, 'YYNN', 'Permanenisasi dan replace patch core', 'Workaround', '', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGTENG', 'Alahan Panjang - Muara Labuh', 6, 'NYYN', 'Kaki ketiga Talang-Solok via jalur timur Gunung Talang', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 1', 'SUMBAGUT', 'Blangkejeren - Gumpang', 5, 'YNNN', 'NIQE Blangkejeren - Gumpang', 'Ultimate', 'Need PO', 'Open', 'Open'],
  ['AREA 3', 'BALI NUSRA', 'NE L2SW TELKOM Problem - Larantuka', 4, 'YNNN', 'Reaktivasi diversity link Takari, Oesao dan Buraen', '', '', 'Open', 'Open'],
  ['AREA 2', 'WEST JAVA', 'Bungbulang - Pameungpek', 3, 'YYNN', 'Adding Team TA', '', 'Need PO', 'Closed', 'Open'],
  ['AREA 2', 'EASTERN JABOTABEK', 'STO Purwakarta - OLT GPON07-D3-PWK-2', 2, 'YNNN', 'Disiplin Operasi', '', '', 'Closed', 'Closed'],
  ['AREA 3', 'CENTRAL JAVA & DIY', 'ran pag mgrejo - STO Pati', 2, 'NNYN', '', '', '', '', ''],
  ['AREA 3', 'EAST JAVA', 'OTN Singosari', 2, 'NNYN', '', '', '', '', ''],
];

export const INITIAL_ROWS: IncidentRow[] = RAW_ROWS.map((r, i) => ({
  id: i,
  area: r[0],
  regional: r[1],
  segment: r[2],
  inc: r[3],
  quarters: r[4].replaceAll(' ', ''),
  action: r[5],
  category: r[6] || 'Belum tercatat',
  po: r[7] || 'Belum tercatat',
  actionStatus: r[8] || 'Belum tercatat',
  problem: r[9] || 'Belum tercatat',
}));

export function parseExcelBuffer(buffer: ArrayBuffer): IncidentRow[] {
  const book = XLSX.read(buffer, { type: 'array' });
  const sheetName =
    book.SheetNames.find((n) => n.trim().toLowerCase() === 'list segment_all') ||
    book.SheetNames[0];
  const sheet = sheetName ? book.Sheets[sheetName] : undefined;
  if (!sheet) {
    throw new Error('File tidak memiliki sheet yang dapat dibaca.');
  }

  const cells = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
    blankrows: false,
  });

  const norm = (v: unknown) =>
    String(v ?? '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, ' ');

  const headerAt = cells.findIndex(
    (row) => row.some((v) => norm(v) === 'SEGMENT A') && row.some((v) => norm(v) === 'REGIONAL')
  );

  if (headerAt < 0) {
    throw new Error('Kolom SEGMENT A dan REGIONAL tidak ditemukan.');
  }

  const headers = cells[headerAt].map(norm);
  const col = (...names: string[]) => headers.findIndex((h) => names.includes(h));

  const ix = {
    area: col('AREA'),
    regional: col('REGIONAL'),
    segment: col('SEGMENT A'),
    inc: col('# INC 2026', '#INC 2026', 'INC 2026'),
    action: col('ACTION PLAN'),
    category: col('CATEGORY', 'KATEGORI SOLUSI'),
    po: col('PO (NEED/NO)', 'NEED PO / NO NEED PO', 'NEED PO / NO NEED PO '),
    actionStatus: col('ACTIVITY STATUS', 'ACTION STATUS', 'ACTIVITY STATUS MARK'),
    problem: col('PROBLEM STATUS'),
    q: [1, 2, 3, 4].map((n) =>
      col(`REPETITIVE Q${n}${n === 4 ? ' (OCT)' : ''}`, `REPETITIVE Q${n}`)
    ),
  };

  if ([ix.area, ix.regional, ix.segment, ix.inc].some((i) => i < 0) || ix.q.every((i) => i < 0)) {
    throw new Error(
      'Kolom wajib AREA, REGIONAL, SEGMENT A, # INC 2026, atau REPETITIVE Q1–Q4 tidak lengkap.'
    );
  }

  const val = (row: unknown[], i: number) => (i < 0 ? '' : String(row[i] ?? '').trim());
  const status = (v: string) =>
    /^closed$/i.test(v) ? 'Closed' : /^open$/i.test(v) ? 'Open' : 'Belum tercatat';

  const parsed = cells
    .slice(headerAt + 1)
    .filter((r) => val(r, ix.segment) && val(r, ix.regional))
    .map((r, i) => {
      const number = Number(val(r, ix.inc).replace(/,/g, ''));
      if (!Number.isFinite(number) || number < 0) {
        throw new Error(`Nilai # INC 2026 tidak valid pada baris ${headerAt + i + 2}.`);
      }
      const cat = val(r, ix.category);
      const po = val(r, ix.po);
      return {
        id: i,
        area: val(r, ix.area),
        regional: val(r, ix.regional),
        segment: val(r, ix.segment),
        inc: number,
        quarters: ix.q.map((j) => (/^YES$/i.test(val(r, j)) ? 'Y' : 'N')).join(''),
        action: val(r, ix.action),
        category: /ultimate/i.test(cat)
          ? 'Ultimate'
          : /workaround/i.test(cat)
            ? 'Workaround'
            : 'Belum tercatat',
        po: /^no need/i.test(po)
          ? 'No Need PO'
          : /^need/i.test(po)
            ? 'Need PO'
            : 'Belum tercatat',
        actionStatus: status(val(r, ix.actionStatus)),
        problem: status(val(r, ix.problem)),
      };
    });

  if (!parsed.length) {
    throw new Error('Tidak ada baris incident yang dapat dimuat.');
  }

  return parsed;
}
