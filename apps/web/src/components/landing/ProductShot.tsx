import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { publicAssetExists } from '../../lib/public-asset';
import { LogoMark } from '../brand/Logo';
import { PRODUCT_IMAGE_DIR } from './content';

/**
 * A real product screenshot in a browser-style frame. Drop the file into apps/web/public/images/product/ with the name
 * from content.ts and it is used on the next page load. Until then a labelled placeholder is shown, never a broken image.
 */
export default function ProductShot({
  file,
  alt,
  priority = false,
  sizes = '(min-width: 1024px) 560px, 92vw',
}: {
  file: string;
  alt: string;
  priority?: boolean;
  sizes?: string;
}) {
  const t = useTranslations('Landing.shot');
  const src = `${PRODUCT_IMAGE_DIR}/${file}`;
  const available = publicAssetExists(src);
  return (
    <figure className="overflow-hidden rounded-xl border border-line bg-surface shadow-xl shadow-brand/10">
      <div className="flex items-center gap-1.5 border-b border-line bg-canvas px-3 py-2" aria-hidden>
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="h-2.5 w-2.5 rounded-full bg-line" />
        <span className="ml-2 text-xs font-semibold text-muted">{t('frameLabel')}</span>
      </div>
      {available ? (
        <Image
          src={src}
          alt={alt}
          width={1600}
          height={1000}
          sizes={sizes}
          priority={priority}
          className="h-auto w-full"
        />
      ) : (
        <div
          role="img"
          aria-label={`${t('pending')}: ${alt}`}
          className="grid aspect-[16/10] place-items-center bg-gradient-to-br from-brand-soft to-surface p-6 text-center"
        >
          <div className="grid justify-items-center gap-2">
            <LogoMark className="h-12 w-auto opacity-80" />
            <p className="font-semibold text-ink-soft">{t('pending')}</p>
            <p className="text-sm text-muted">{t('pendingNote')}</p>
          </div>
        </div>
      )}
    </figure>
  );
}
