import { Film, FileArchive, Music, Video } from 'lucide-react';
import type { MediaCategory } from '../lib/types.ts';

export function CategoryIcon({
  category,
  className = 'h-4 w-4',
}: {
  category: MediaCategory;
  className?: string;
}) {
  switch (category) {
    case 'movie':
      return <Film className={className} aria-hidden="true" />;
    case 'video':
      return <Video className={className} aria-hidden="true" />;
    case 'music':
      return <Music className={className} aria-hidden="true" />;
    case 'file':
    default:
      return <FileArchive className={className} aria-hidden="true" />;
  }
}

export function getCategoryLabel(category: MediaCategory): string {
  switch (category) {
    case 'movie':
      return 'Movie';
    case 'video':
      return 'Video';
    case 'music':
      return 'Music';
    case 'file':
    default:
      return 'File';
  }
}
