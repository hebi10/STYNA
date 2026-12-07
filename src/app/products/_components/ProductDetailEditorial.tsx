import { useState } from 'react';
import Image from 'next/image';
import { chapterRoles, type ProductEditorialStory } from './productEditorialTypes';
import styles from './ProductDetailEditorial.module.css';

type EditorialPhotoRole = (typeof chapterRoles)[number] | 'hero';
type PhotoFailure = 'mobile' | 'original';

const MOBILE_FRAME_SIZE = 'calc(100vw - 2rem)';
const MOBILE_CHAPTER_SIZE = 'calc(100vw - 2rem - clamp(2.25rem, 10vw, 6rem))';

interface ProductDetailEditorialProps {
  productName: string;
  story: ProductEditorialStory;
}

export default function ProductDetailEditorial({ productName, story }: ProductDetailEditorialProps) {
  const [failedPhotos, setFailedPhotos] = useState<Partial<Record<EditorialPhotoRole, PhotoFailure>>>({});

  const renderPhoto = (role: EditorialPhotoRole, alt: string) => {
    const basePath = `${story.basePath}/${role}`;
    const originalSrc = `${basePath}.webp`;
    const mobileSrc = `${basePath}-mobile.webp`;
    const mobileSizes = role === 'hero' || role === 'texture'
      ? MOBILE_FRAME_SIZE
      : `min(${role === 'angle' ? '26rem' : '32.5rem'}, ${MOBILE_CHAPTER_SIZE})`;

    return (
      <div className={styles.imageFrame}>
        {failedPhotos[role] === 'original' ? (
          <p className={styles.imageError}>이미지를 불러오지 못했습니다.</p>
        ) : (
          <picture>
            {!failedPhotos[role] && (
              <source
                media="(max-width: 768px)"
                type="image/webp"
                srcSet={`${mobileSrc} 780w, ${originalSrc} 1122w`}
                sizes={mobileSizes}
              />
            )}
            <Image
              src={originalSrc}
              alt={`${productName} ${alt}`}
              className={styles.image}
              fill
              loading="lazy"
              onError={({ currentTarget }) => {
                const mobileFailed = !failedPhotos[role] && currentTarget.currentSrc.endsWith(mobileSrc);
                setFailedPhotos((previous) => ({ ...previous, [role]: mobileFailed ? 'mobile' : 'original' }));
              }}
            />
          </picture>
        )}
      </div>
    );
  };

  return (
    <section className={`${styles.editorial} ${styles.story}`} aria-label="상품 디테일">
      <header className={styles.storyHero}>
        <div className={styles.heroCopy}>
          <h2 className={styles.heroHeading}>{story.hero.title}</h2>
        </div>
        {renderPhoto('hero', story.hero.alt)}
        <p className={styles.heroNote}>상품을 바탕으로 제작한 연출 이미지입니다.</p>
      </header>

      {chapterRoles.map((role) => {
        const chapter = story.chapters[role];
        return (
          <div className={`${styles.chapter} ${styles[role]}`} key={role}>
            <div className={styles.chapterCopy}>
              <h3 className={styles.chapterHeading}>{chapter.title}</h3>
              {chapter.description && <p className={styles.chapterDescription}>{chapter.description}</p>}
            </div>
            {renderPhoto(role, chapter.alt)}
            {chapter.details && (
              <dl className={styles.chapterDetails}>
                {chapter.details.map(({ label, description }) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{description}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        );
      })}
    </section>
  );
}
