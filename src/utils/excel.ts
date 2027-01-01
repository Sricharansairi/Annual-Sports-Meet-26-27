import XLSX from 'xlsx-js-style';
import type {
  AnalyzedRow,
  AppDataState,
  ExcelAnalysisResult,
  Match,
  Player,
  Sport,
  Standing,
  Team,
  TeamStatus,
} from '../types';

const COLUMN_ALIASES: Record<string, string[]> = {
  sportName: ['sport', 'game', 'event', 'sport_name', 'sport name', 'category'],
  teamName: ['team', 'team_name', 'team name', 'squad', 'club'],
  department: ['department', 'dept', 'branch', 'stream'],
  year: ['year', 'yr', 'semester', 'class'],
  captainName: ['captain', 'captain_name', 'captain name', 'leader', 'tl', 'tl_name'],
  captainEmail: ['email', 'captain_email', 'captain email', 'mail', 'tl_email'],
  captainPhone: ['phone', 'mobile', 'contact', 'captain_phone', 'captain phone', 'whatsapp'],
  playerName: ['player', 'player_name', 'player name', 'member', 'student', 'student_name'],
  rollNo: ['roll', 'roll_no', 'roll no', 'roll number', 'hallticket', 'id', 'reg_no'],
  status: ['status', 'approval'],
};

function findColumn(headers: string[], key: string): string {
  const aliases = COLUMN_ALIASES[key] || [];
  const lowerHeaders = headers.map((h) => ({ raw: h, norm: h.trim().toLowerCase().replace(/[^a-z0-9_ ]/g, '') }));

  for (const alias of aliases) {
    const exact = lowerHeaders.find((h) => h.norm === alias);
    if (exact) return exact.raw;
  }
  for (const alias of aliases) {
    const partial = lowerHeaders.find((h) => h.norm.includes(alias));
    if (partial) return partial.raw;
  }
  return '';
}

function normalizeStatus(raw?: string): TeamStatus {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'approved' || s === 'active' || s === 'confirmed') return 'approved';
  if (s === 'rejected') return 'rejected';
  if (s === 'disqualified') return 'disqualified';
  return 'pending';
}

export async function analyzeExcelFile(
  file: File,
  sports: Sport[],
  existingTeams: Team[]
): Promise<ExcelAnalysisResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

  const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
  const detectedColumns: Record<string, string> = {};
  Object.keys(COLUMN_ALIASES).forEach((key) => {
    detectedColumns[key] = findColumn(headers, key);
  });

  const mode: 'team_list' | 'roster_list' =
    detectedColumns.playerName && detectedColumns.rollNo ? 'roster_list' : 'team_list';

  const sportNames = new Set(sports.map((s) => s.name.trim().toLowerCase()));
  const existingTeamKeys = new Set(
    existingTeams.map((t) => {
      const sp = sports.find((s) => s.id === t.sport_id);
      return `${(sp?.name || '').toLowerCase()}::${t.team_name.toLowerCase()}`;
    })
  );

  const seenTeamKeys = new Set<string>();
  const seenPlayerKeys = new Set<string>();
  const summaryBySport: Record<string, number> = {};
  const summaryByDepartment: Record<string, number> = {};
  let validRows = 0;
  let invalidRows = 0;
  let duplicateCount = 0;

  const rows: AnalyzedRow[] = rawRows.map((raw, idx) => {
    const val = (k: string) => {
      const col = detectedColumns[k];
      return col ? String(raw[col] ?? '').trim() : '';
    };

    const sportName = val('sportName');
    const teamName = val('teamName');
    const department = val('department') || 'General';
    const year = val('year') || 'All';
    const captainName = val('captainName') || (mode === 'roster_list' ? val('playerName') : 'TBD');
    const captainEmail = val('captainEmail') || '';
    const captainPhone = val('captainPhone') || '';
    const playerName = mode === 'roster_list' ? val('playerName') : undefined;
    const rollNo = mode === 'roster_list' ? val('rollNo').toUpperCase() : undefined;
    const status = normalizeStatus(val('status'));

    const issues: string[] = [];
    if (!sportName) issues.push('Missing sport name');
    else if (!sportNames.has(sportName.toLowerCase())) {
      issues.push(`Unknown sport "${sportName}"`);
    }
    if (!teamName) issues.push('Missing team name');
    if (mode === 'roster_list' && !playerName) issues.push('Missing player name');
    if (mode === 'roster_list' && !rollNo) issues.push('Missing roll number');

    const teamKey = `${sportName.toLowerCase()}::${teamName.toLowerCase()}`;
    if (mode === 'team_list') {
      if (existingTeamKeys.has(teamKey)) {
        issues.push('Team already exists in database');
        duplicateCount++;
      } else if (seenTeamKeys.has(teamKey)) {
        issues.push('Duplicate team inside sheet');
        duplicateCount++;
      }
      seenTeamKeys.add(teamKey);
    } else if (rollNo) {
      const playerKey = `${sportName.toLowerCase()}::${rollNo}`;
      if (seenPlayerKeys.has(playerKey)) {
        issues.push(`Duplicate roll no ${rollNo} in sheet`);
        duplicateCount++;
      }
      seenPlayerKeys.add(playerKey);
    }

    const valid = issues.length === 0;
    if (valid) validRows++;
    else invalidRows++;

    if (sportName) {
      summaryBySport[sportName] = (summaryBySport[sportName] || 0) + 1;
    }
    summaryByDepartment[department] = (summaryByDepartment[department] || 0) + 1;

    return {
      rowIndex: idx + 2,
      sportName,
      teamName,
      department,
      year,
      captainName,
      captainEmail,
      captainPhone,
      playerName,
      rollNo,
      status,
      valid,
      issues,
    };
  });

  return {
    fileName: file.name,
    sheetName,
    headers,
    totalRows: rawRows.length,
    validRows,
    invalidRows,
    duplicateCount,
    mode,
    detectedColumns,
    rows,
    summaryBySport,
    summaryByDepartment,
  };
}

/** Converts a standard Google Sheet share/edit/pubhtml URL (or bare Sheet ID) to its direct CSV export URL. */
export function toGoogleSheetCsvUrl(rawUrl: string): string {
  const url = rawUrl.trim();
  if (!url) return '';

  // Catch accidental Google Form URLs early with a clear explanation
  if (url.includes('docs.google.com/forms/')) {
    throw new Error(
      'That is a Google Form link, not a Sheet. Open your Form → Responses → Link to Sheets, publish that Sheet as CSV (File → Share → Publish to web → CSV), and paste the Sheet URL here.'
    );
  }

  if (url.includes('output=csv') || url.includes('format=csv')) return url;

  if (url.includes('/pubhtml')) {
    return url.replace('/pubhtml', '/pub?output=csv');
  }

  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match) {
    const gidMatch = url.match(/gid=([0-9]+)/);
    const gid = gidMatch ? `&gid=${gidMatch[1]}` : '';
    return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv${gid}`;
  }

  // Bare Spreadsheet ID fallback
  if (/^[a-zA-Z0-9-_]{25,}$/.test(url)) {
    return `https://docs.google.com/spreadsheets/d/${url}/export?format=csv`;
  }

  return url;
}

/** Fetches and analyzes a published Google Sheet CSV URL using the exact same validator & duplicate detector. */
export async function analyzeGoogleSheetUrl(
  rawUrl: string,
  sports: Sport[],
  existingTeams: Team[]
): Promise<ExcelAnalysisResult> {
  const csvUrl = toGoogleSheetCsvUrl(rawUrl);
  let res: Response;
  try {
    res = await fetch(csvUrl);
  } catch {
    throw new Error(
      'Browser blocked reading the Sheet (CORS or private sheet). In Google Sheets click File → Share → Publish to web → select CSV → Publish, then paste that link.'
    );
  }
  if (!res.ok) {
    throw new Error(
      `Could not fetch sheet (HTTP ${res.status}). Make sure the sheet is published to web as CSV.`
    );
  }
  const csvText = await res.text();
  if (csvText.trim().startsWith('<!DOCTYPE html') || csvText.trim().startsWith('<html')) {
    throw new Error(
      'Google returned a login page instead of CSV. Open the Sheet → File → Share → Publish to web → select CSV, and paste the published CSV URL.'
    );
  }
  const file = new File([csvText], 'Google_Sheet_Sync.csv', { type: 'text/csv' });
  return analyzeExcelFile(file, sports, existingTeams);
}

export interface SheetExport {
  sheetName: string;
  data: Record<string, any>[];
}

export function exportStyledExcel(sheets: SheetExport[], fileName: string): void {
  const wb = XLSX.utils.book_new();

  sheets.forEach(({ sheetName, data }) => {
    const safeRows = data.length > 0 ? data : [{ Info: 'No records' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    const colKeys = Object.keys(safeRows[0]);

    ws['!cols'] = colKeys.map((key) => {
      let max = key.length;
      safeRows.forEach((r) => {
        const len = String(r[key] ?? '').length;
        if (len > max) max = len;
      });
      return { wch: Math.min(Math.max(max + 3, 12), 45) };
    });

    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:A1');
    ws['!autofilter'] = { ref: XLSX.utils.encode_range(range) };

    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: 0, c: C });
      if (!ws[addr]) continue;
      ws[addr].s = {
        fill: { fgColor: { rgb: '0F172A' } },
        font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
        alignment: { vertical: 'center', horizontal: 'center' },
      };
    }

    for (let R = range.s.r + 1; R <= range.e.r; R++) {
      const bg = R % 2 === 0 ? 'F8FAFC' : 'FFFFFF';
      for (let C = range.s.c; C <= range.e.c; C++) {
        const addr = XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[addr]) continue;
        ws[addr].s = {
          fill: { fgColor: { rgb: bg } },
          font: { name: 'Calibri', sz: 10, color: { rgb: '0F172A' } },
          alignment: { vertical: 'center', horizontal: 'left' },
          border: {
            bottom: { style: 'thin', color: { rgb: 'E2E8F0' } },
          },
        };
      }
    }

    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  });

  XLSX.writeFile(wb, fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`);
}

export function exportSampleTemplate(sports: Sport[]): void {
  const firstSport = sports[0]?.name || 'Cricket';
  const secondSport = sports[1]?.name || 'Volleyball';
  exportStyledExcel(
    [
      {
        sheetName: 'Teams_Template',
        data: [
          {
            Sport: firstSport,
            'Team Name': 'CSE Avengers',
            Department: 'CSE',
            Year: '3rd',
            'Captain Name': 'Rahul Sharma',
            Email: 'rahul.cse@college.edu',
            Phone: '9876543210',
            Status: 'approved',
          },
          {
            Sport: secondSport,
            'Team Name': 'ECE Spikers',
            Department: 'ECE',
            Year: '4th',
            'Captain Name': 'Kiran Rao',
            Email: 'kiran.ece@college.edu',
            Phone: '9876543211',
            Status: 'pending',
          },
        ],
      },
      {
        sheetName: 'Players_Roster_Template',
        data: [
          {
            Sport: firstSport,
            'Team Name': 'CSE Avengers',
            Department: 'CSE',
            Year: '3rd',
            'Player Name': 'Rahul Sharma',
            'Roll No': '23CSE001',
            Phone: '9876543210',
          },
          {
            Sport: firstSport,
            'Team Name': 'CSE Avengers',
            Department: 'CSE',
            Year: '3rd',
            'Player Name': 'Amit Verma',
            'Roll No': '23CSE002',
            Phone: '',
          },
        ],
      },
    ],
    'Sports_Meet_Import_Template.xlsx'
  );
}

export function exportFullBackupJSON(state: AppDataState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sports-meet-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function buildWorkbookExports(
  sports: Sport[],
  teams: Team[],
  players: Player[],
  matches: Match[],
  standings: Standing[]
): SheetExport[] {
  const sportName = (id: string) => sports.find((s) => s.id === id)?.name || '-';
  const teamName = (id: string | null) => (id ? teams.find((t) => t.id === id)?.team_name || '-' : 'TBD');

  return [
    {
      sheetName: 'Teams',
      data: teams.map((t, i) => ({
        'S.No': i + 1,
        Sport: sportName(t.sport_id),
        'Team Name': t.team_name,
        Department: t.department,
        Year: t.year,
        Captain: t.captain_name,
        Email: t.captain_email,
        Phone: t.captain_phone,
        Status: t.status,
        'Bonus Marks': t.bonus_marks,
      })),
    },
    {
      sheetName: 'Players',
      data: players.map((p, i) => ({
        'S.No': i + 1,
        Sport: sportName(p.sport_id),
        Team: teamName(p.team_id),
        'Player Name': p.name,
        'Roll No': p.roll_no,
        Department: p.department,
        Year: p.year,
        Role: p.is_captain ? 'Captain' : p.is_substitute ? 'Substitute' : 'Player',
      })),
    },
    {
      sheetName: 'Fixtures',
      data: matches.map((m) => ({
        Match: `M${m.match_number}`,
        Sport: sportName(m.sport_id),
        Round: m.round_number,
        Group: m.group_name || '-',
        'Team A': teamName(m.team_a_id),
        'Team B': m.is_bye ? 'BYE' : teamName(m.team_b_id),
        Score: m.status === 'completed' ? `${m.score_a ?? 0} - ${m.score_b ?? 0}` : '-',
        Winner: m.winner_id ? teamName(m.winner_id) : '-',
        Venue: m.venue,
        Status: m.status,
      })),
    },
    {
      sheetName: 'Leaderboard',
      data: standings.map((s) => ({
        Rank: s.rank,
        Sport: s.sport_name,
        Team: s.team_name,
        Department: s.department,
        Played: s.played,
        Won: s.won,
        Drawn: s.drawn,
        Lost: s.lost,
        Diff: s.diff,
        'Bonus Marks': s.bonus_marks,
        Points: s.points,
      })),
    },
  ];
}
