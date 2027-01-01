import type { AppDataState, GenderCategory, Sport, Team, Player } from '../types';

export const DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'MECH', 'AIML', 'DS', 'IT', 'CIVIL', 'MBA'];
export const TEST_DEPARTMENTS = ['CSE', 'ECE', 'EEE', 'MECH', 'AIML', 'DS'];
export const YEARS = ['1st', '2nd', '3rd', '4th', 'Mixed'];
export const TEST_YEARS = ['1st', '2nd', '3rd'];

const OFFICIAL_DESCRIPTION =
  'Welcome to the official registration of Sri Indu Institute of Engineering and Technology – Annual Sports Meet 2026-2027, scheduled from January 27–30, 2027. All HODs and Faculty Coordinators are requested to submit the registration details of eligible students from their respective departments. Ensure that all participant details, sports selections, and gender categories are accurate and verified before submission. Let us come together to encourage sporting talent, promote teamwork, and celebrate the true spirit of sportsmanship!';

const SPORT_DEFS: Array<{
  id: string;
  name: string;
  gender: GenderCategory;
  min: number;
  max: number;
  venue: string;
  scoreLabel: string;
}> = [
  { id: 'sp-cricket-men', name: 'Cricket', gender: 'men', min: 11, max: 15, venue: 'Main Ground', scoreLabel: 'Runs' },
  { id: 'sp-volleyball-men', name: 'Volleyball', gender: 'men', min: 6, max: 12, venue: 'Volleyball Court 1', scoreLabel: 'Sets' },
  { id: 'sp-kabaddi-men', name: 'Kabaddi', gender: 'men', min: 7, max: 12, venue: 'Kabaddi Mat A', scoreLabel: 'Points' },
  { id: 'sp-khokho-men', name: 'Kho-Kho', gender: 'men', min: 9, max: 12, venue: 'Kho-Kho Ground', scoreLabel: 'Points' },
  { id: 'sp-basketball-men', name: 'Basketball', gender: 'men', min: 5, max: 12, venue: 'Basketball Court', scoreLabel: 'Points' },
  { id: 'sp-tugofwar-men', name: 'Tug of War', gender: 'men', min: 8, max: 10, venue: 'Central Lawn', scoreLabel: 'Pulls' },
  { id: 'sp-volleyball-women', name: 'Volleyball', gender: 'women', min: 6, max: 12, venue: 'Volleyball Court 2', scoreLabel: 'Sets' },
  { id: 'sp-khokho-women', name: 'Kho-Kho', gender: 'women', min: 9, max: 12, venue: 'Kho-Kho Ground', scoreLabel: 'Points' },
  { id: 'sp-throwball-women', name: 'Throwball', gender: 'women', min: 7, max: 12, venue: 'Throwball Court 1', scoreLabel: 'Sets' },
  { id: 'sp-tugofwar-women', name: 'Tug of War', gender: 'women', min: 8, max: 10, venue: 'Central Lawn', scoreLabel: 'Pulls' },
];

const OFFICIAL_SPORTS: Sport[] = SPORT_DEFS.map((d) => ({
  id: d.id,
  name: d.name,
  gender_category: d.gender,
  min_players: d.min,
  max_players: d.max,
  max_substitutes: 0,
  max_teams: 24,
  format: 'knockout',
  points_win: 2,
  points_draw: 1,
  points_loss: 0,
  score_label: d.scoreLabel,
  registration_open: true,
  is_published: true,
  venue: d.venue,
  rules: `Official Annual Sports Meet 2026–2027 (Jan 27–30, 2027) — ${d.name} (${d.gender.toUpperCase()}). Minimum ${d.min} players, maximum ${d.max} players.`,
  form_schema: [],
}));

// Generate 6 department teams per sport rotated across 1st, 2nd, and 3rd year for testing
const GENERATED_TEAMS: Team[] = [];
const GENERATED_PLAYERS: Player[] = [];
let phoneSeq = 9848010000;

for (const sport of OFFICIAL_SPORTS) {
  TEST_DEPARTMENTS.forEach((dept, dIdx) => {
    const year = TEST_YEARS[dIdx % TEST_YEARS.length];
    const teamId = `tm-${sport.id}-${dept.toLowerCase()}-${year.replace(/\D/g, '')}`;
    const phone = String(phoneSeq++);
    const rollPrefix = year === '1st' ? '26' : year === '2nd' ? '25' : '24';
    const rollNo = `${rollPrefix}X31A${dept.slice(0, 2)}${(dIdx + 1).toString().padStart(2, '0')}`;
    const captainName = `${dept} ${year} Captain`;

    GENERATED_TEAMS.push({
      id: teamId,
      sport_id: sport.id,
      team_name: `${dept} (${year})`,
      department: dept,
      year,
      captain_name: captainName,
      captain_email: `${dept.toLowerCase()}.${year.replace(/\D/g, '')}.${sport.id}@sriindu.edu`,
      captain_phone: phone,
      status: 'approved',
      bonus_marks: 0,
      notes: 'Seeded test team',
      is_submitted: false,
      created_at: new Date().toISOString(),
    });

    GENERATED_PLAYERS.push({
      id: `pl-${teamId}-cap`,
      team_id: teamId,
      sport_id: sport.id,
      name: captainName,
      roll_no: rollNo,
      department: dept,
      year,
      phone,
      is_captain: true,
      is_substitute: false,
    });
  });
}

export const INITIAL_SEED_DATA: AppDataState = {
  settings: {
    id: 'main',
    event_title: 'Annual Sports Meet 2026–2027',
    subtitle: 'Sri Indu Institute of Engineering & Technology · January 27–30, 2027',
    announcement: OFFICIAL_DESCRIPTION,
    registration_enabled: true,
  },
  sports: OFFICIAL_SPORTS,
  teams: GENERATED_TEAMS,
  players: GENERATED_PLAYERS,
  matches: [],
  adminNotes: [
    {
      id: 'note-official-dates',
      content: 'Annual Sports Meet 2026–2027 is scheduled from January 27–30, 2027. 10 official divisions seeded with 6 department teams each (1st, 2nd & 3rd year) for testing.',
      author_name: 'Event Admin',
      author_email: 'admin@sriindu.edu',
      is_pinned: true,
      created_at: new Date().toISOString(),
    },
  ],
  news: [
    {
      id: 'news-launch',
      title: 'Annual Sports Meet 2026–2027 Scheduled for January 27–30, 2027',
      body: OFFICIAL_DESCRIPTION,
      category: 'announcement',
      is_published: true,
      author_name: 'Event Admin',
      author_email: 'admin@sriindu.edu',
      created_at: new Date().toISOString(),
    },
  ],
  knowledgeBase: [
    {
      id: 'kb-official-2026-27',
      title: 'Annual Sports Meet 2026–2027 Official Schedule & Events',
      content:
        `${OFFICIAL_DESCRIPTION}\n\nOfficial Men Events: Cricket (11–15), Volleyball (6–12), Kabaddi (7–12), Kho-Kho (9–12), Basketball (5–12), Tug of War (8–10).\nOfficial Women Events: Volleyball (6–12), Kho-Kho (9–12), Throwball (7–12), Tug of War (8–10).`,
      category: 'general',
      is_published: true,
      author_name: 'Event Admin',
      author_email: 'admin@sriindu.edu',
      created_at: new Date().toISOString(),
    },
  ],
};
