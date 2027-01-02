export type GenderCategory = 'men' | 'women' | 'mixed';
export type TournamentFormat = 'knockout' | 'league' | 'groups_knockout';
export type TeamStatus = 'pending' | 'approved' | 'rejected' | 'disqualified';
export type MatchStatus = 'scheduled' | 'live' | 'completed';

export type FormQuestionType =
  | 'short_text'
  | 'long_text'
  | 'multiple_choice'
  | 'checkboxes'
  | 'dropdown'
  | 'number'
  | 'email'
  | 'phone'
  | 'date'
  | 'section';

export interface FormSubField {
  id: string;
  label: string;
  type: 'short_text' | 'long_text' | 'number' | 'phone' | 'email' | 'date' | 'dropdown';
  options?: string[];
}

export interface FormQuestion {
  id: string;
  label: string;
  description?: string;
  type: FormQuestionType;
  required: boolean;
  options?: string[];
  sub_fields?: FormSubField[];
}

export interface SavedFormPreset {
  id: string;
  name: string;
  questions: FormQuestion[];
  created_at: string;
}

export interface Sport {
  id: string;
  name: string;
  gender_category: GenderCategory;
  min_players: number;
  max_players: number;
  max_substitutes: number;
  max_teams: number | null;
  format: TournamentFormat;
  points_win: number;
  points_draw: number;
  points_loss: number;
  score_label: string;
  registration_open: boolean;
  is_published: boolean;
  venue: string;
  rules: string;
  form_schema?: FormQuestion[];
  created_at?: string;
}

export interface Player {
  id: string;
  team_id: string;
  sport_id: string;
  name: string;
  roll_no: string;
  department: string;
  year: string;
  phone: string;
  is_captain: boolean;
  is_substitute: boolean;
}

export interface Team {
  id: string;
  sport_id: string;
  team_name: string;
  department: string;
  year: string;
  captain_name: string;
  captain_email: string;
  captain_phone: string;
  status: TeamStatus;
  bonus_marks: number;
  notes: string;
  is_submitted?: boolean;
  submitted_at?: string | null;
  form_responses?: Record<string, string | string[]>;
  created_at: string;
  players?: Player[];
}

export interface Match {
  id: string;
  sport_id: string;
  round_number: number;
  match_number: number;
  group_name?: string | null;
  team_a_id: string | null;
  team_b_id: string | null;
  is_bye: boolean;
  scheduled_at?: string | null;
  venue: string;
  status: MatchStatus;
  score_a: number | null;
  score_b: number | null;
  score_details?: Record<string, any>;
  winner_id: string | null;
  next_match_id?: string | null;
  next_match_slot?: 'A' | 'B' | null;
  is_locked: boolean;
}

export interface Standing {
  rank: number;
  team_id: string;
  team_name: string;
  department: string;
  year: string;
  sport_id: string;
  sport_name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  diff: number;
  bonus_marks: number;
  points: number;
}

export interface GalleryPhoto {
  id: string;
  url: string;
  caption?: string;
  subtitle?: string;
  fit?: 'cover' | 'contain';
  pos?: 'top' | 'center' | 'bottom';
  rotate?: 0 | 90 | 180 | 270;
  enhanced?: boolean;
  zoom?: number; // 1 to 2.5
  panX?: number; // 0 to 100 (%)
  panY?: number; // 0 to 100 (%)
}

export interface CustomPool {
  id: string;
  name: string;
  teamIds: string[];
}

export interface SiteSettings {
  id: string;
  event_title: string;
  subtitle: string;
  announcement: string;
  registration_enabled: boolean;
  gallery_photos?: GalleryPhoto[];
  custom_years?: string[];
  custom_departments?: string[];
  custom_pools?: CustomPool[];
  form_presets?: SavedFormPreset[];
}

export type AIProviderType = 'gemini' | 'groq' | 'openrouter' | 'huggingface' | 'ollama' | 'custom';

export interface AIConfig {
  provider: AIProviderType;
  apiUrl: string;
  model: string;
  apiKey: string;
}

export interface AdminNote {
  id: string;
  content: string;
  author_name: string;
  author_email: string;
  is_pinned: boolean;
  created_at: string;
}

export type NewsCategory = 'announcement' | 'schedule' | 'result' | 'general';

export interface NewsTextStyle {
  fontSize?: 'sm' | 'base' | 'lg' | 'xl';
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  align?: 'left' | 'center';
  color?: 'default' | 'navy' | 'emerald' | 'red';
}

export interface NewsItem {
  id: string;
  title: string;
  body: string;
  category: NewsCategory;
  image_url?: string;
  meta?: {
    date?: string;
    venue?: string;
    sport?: string;
    winner?: string;
    style?: NewsTextStyle;
  };
  is_published: boolean;
  author_name: string;
  author_email: string;
  created_at: string;
}

export type KnowledgeCategory = 'history' | 'rules' | 'venue' | 'faq' | 'general';

export interface KnowledgeItem {
  id: string;
  title: string;
  content: string;
  category: KnowledgeCategory;
  is_published: boolean;
  author_name: string;
  author_email: string;
  created_at: string;
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  permissions: string[];
  is_system?: boolean;
  created_at: string;
}

export interface TrackedUser {
  email: string;
  name: string;
  roles: string[]; // RoleDefinition ids
  visit_count: number;
  last_seen: string;
  first_seen: string;
  is_revoked?: boolean;
}

export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'needs_info';

export interface PlayerApplication {
  id: string;
  name: string;
  email: string;
  roll_no: string;
  department: string;
  year: string;
  sport_name: string;
  phone: string;
  bio: string;
  photo_url?: string;
  status: ApplicationStatus;
  admin_note?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  created_at: string;
}

export interface AppNotification {
  id: string;
  recipient_email: string;
  title: string;
  message: string;
  sender_name: string;
  is_read: boolean;
  created_at: string;
}

export interface AppDataState {
  sports: Sport[];
  teams: Team[];
  players: Player[];
  matches: Match[];
  adminNotes: AdminNote[];
  news: NewsItem[];
  knowledgeBase: KnowledgeItem[];
  settings: SiteSettings;
}

export interface AnalyzedRow {
  rowIndex: number;
  sportName: string;
  teamName: string;
  department: string;
  year: string;
  captainName: string;
  captainEmail: string;
  captainPhone: string;
  playerName?: string;
  rollNo?: string;
  isSubstitute?: boolean;
  status: TeamStatus;
  valid: boolean;
  issues: string[];
}

export interface ExcelAnalysisResult {
  fileName: string;
  sheetName: string;
  headers: string[];
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateCount: number;
  mode: 'team_list' | 'roster_list';
  detectedColumns: Record<string, string>;
  rows: AnalyzedRow[];
  summaryBySport: Record<string, number>;
  summaryByDepartment: Record<string, number>;
}
