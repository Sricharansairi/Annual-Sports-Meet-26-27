import {
  Trophy,
  Volleyball,
  CircleDot,
  Users,
  Swords,
  Shield,
  Target,
  Flame,
  GraduationCap,
  Layers,
  Award,
} from 'lucide-react';

/**
 * Returns a crisp, minimal icon badge matching each sport name.
 */
export function SportIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: string;
  className?: string;
}) {
  const n = (name || '').toLowerCase();
  if (n.includes('cricket')) return <Trophy className={className} />;
  if (n.includes('volley')) return <Volleyball className={className} />;
  if (n.includes('basket')) return <CircleDot className={className} />;
  if (n.includes('kabaddi')) return <Swords className={className} />;
  if (n.includes('kho')) return <Flame className={className} />;
  if (n.includes('tug')) return <Users className={className} />;
  if (n.includes('throw')) return <Target className={className} />;
  if (n.includes('badminton') || n.includes('tennis')) return <Shield className={className} />;
  return <Award className={className} />;
}

/**
 * Returns a clean badge icon for Year / Overall / Pool playcards.
 */
export function YearIcon({
  label,
  className = 'h-5 w-5',
}: {
  label: string;
  className?: string;
}) {
  const l = (label || '').toLowerCase();
  if (l.includes('overall') || l.includes('all')) return <Layers className={className} />;
  return <GraduationCap className={className} />;
}

export function SportIconBadge({
  name,
  size = 'md',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const box =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
      ? 'h-12 w-12 rounded-xl'
      : 'h-10 w-10 rounded-lg';
  const ic = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-slate-200 bg-slate-50 text-slate-800 ${box}`}
    >
      <SportIcon name={name} className={ic} />
    </span>
  );
}
