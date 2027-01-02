import type { ReactNode } from 'react';
import type { NewsTextStyle } from '../types';

export function getNewsBodyClass(
  style?: NewsTextStyle,
  context: 'card' | 'modal' = 'modal'
): string {
  const sizeMap: Record<NonNullable<NewsTextStyle['fontSize']>, string> =
    context === 'card'
      ? { sm: 'text-xs', base: 'text-sm', lg: 'text-base', xl: 'text-lg' }
      : { sm: 'text-sm', base: 'text-base', lg: 'text-lg', xl: 'text-xl' };

  const colorMap: Record<NonNullable<NewsTextStyle['color']>, string> = {
    default: 'text-slate-600',
    navy: 'text-slate-900',
    emerald: 'text-emerald-800',
    red: 'text-red-700',
  };

  return [
    sizeMap[style?.fontSize || 'base'],
    colorMap[style?.color || 'default'],
    style?.bold ? 'font-bold' : 'font-normal',
    style?.italic ? 'italic' : '',
    style?.underline ? 'underline underline-offset-2' : '',
    style?.align === 'center' ? 'text-center' : 'text-left',
    'leading-relaxed',
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Safe lightweight inline formatter for **bold**, *italic*, __underline__,
 * and "- " bullet lines (zero dangerouslySetInnerHTML).
 */
export function renderFormattedNewsText(text: string): ReactNode {
  const lines = (text || '').split('\n');
  return lines.map((line, lineIdx) => {
    const isBullet = /^\s*[-•]\s+/.test(line);
    const cleanLine = isBullet ? line.replace(/^\s*[-•]\s+/, '') : line;
    const inline = parseInlineTokens(cleanLine, `${lineIdx}`);

    if (isBullet) {
      return (
        <span key={lineIdx} className="block pl-4 relative">
          <span className="absolute left-1" aria-hidden="true">•</span>
          {inline}
        </span>
      );
    }
    return (
      <span key={lineIdx} className="block">
        {inline.length > 0 ? inline : '\u00A0'}
      </span>
    );
  });
}

function parseInlineTokens(input: string, keyPrefix: string): ReactNode[] {
  const regex = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g;
  const parts = input.split(regex);
  return parts.filter(Boolean).map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key} className="font-bold">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
      return <span key={key} className="underline underline-offset-2">{part.slice(2, -2)}</span>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={key} className="italic">{part.slice(1, -1)}</em>;
    }
    return <span key={key}>{part}</span>;
  });
}
