export const chapterRoles = ['wear', 'angle', 'construction', 'texture'] as const;
type ChapterRole = (typeof chapterRoles)[number];

interface EditorialSection {
  title: string;
  alt: string;
}

interface EditorialChapter extends EditorialSection {
  description?: string;
  details?: readonly { label: string; description: string }[];
}

export interface ProductEditorialStory {
  basePath: string;
  galleryImage?: string;
  hero: EditorialSection;
  chapters: Record<ChapterRole, EditorialChapter>;
}
