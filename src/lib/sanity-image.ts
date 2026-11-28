/**
 * Project photos from Sanity's image CDN (spec 0019): every address, size,
 * and focal point is built here from the photo's stored data, never from env,
 * because pages prerender inside workerd. Pure: data in, strings out, no
 * dependency.
 *
 * Each address asks for the editor's crop as `rect`, one width, and
 * `auto=format`, so a visitor gets WebP or AVIF at about the drawn size and
 * never the original upload.
 */

/** A crop or a focal point, each side or axis a fraction of the original. */
export type PhotoCrop = Readonly<{
  top: number;
  bottom: number;
  left: number;
  right: number;
}>;

export type PhotoHotspot = Readonly<{ x: number; y: number }>;

/**
 * A photo uploaded to Sanity, as the `projects` loader stores it. `width`
 * and `height` are the original upload's pixel size.
 */
export type SanityPhoto = Readonly<{
  source: 'sanity';
  url: string;
  width: number;
  height: number;
  alt: string;
  crop?: PhotoCrop;
  hotspot?: PhotoHotspot;
}>;

/**
 * Any photo a component may draw: a Sanity upload, or a Pexels link
 * (`{ src, alt }`, spec 0006) on the pages that have not moved yet.
 * `Photo.astro` tells them apart by the `source` literal.
 */
export type PhotoSource = SanityPhoto | Readonly<{ src: string; alt: string }>;

/** A Sanity upload, as against a `{ src, alt }` photo (a link or a local file). */
export const isSanityPhoto = (
  photo: SanityPhoto | Readonly<{ src: unknown; alt: string }>,
): photo is SanityPhoto => 'source' in photo && photo.source === 'sanity';

/** The kept part of the original, in its pixels. */
export type PhotoRect = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

const isCropped = (crop: PhotoCrop | undefined): crop is PhotoCrop =>
  crop !== undefined &&
  (crop.top > 0 || crop.bottom > 0 || crop.left > 0 || crop.right > 0);

/**
 * The rectangle the editor kept, or the whole photo when there is no crop.
 * Rounded to whole pixels, as the CDN's `rect` wants.
 */
export const photoRect = (photo: SanityPhoto): PhotoRect => {
  const { crop, width, height } = photo;
  if (!isCropped(crop)) return { left: 0, top: 0, width, height };
  const left = Math.round(crop.left * width);
  const top = Math.round(crop.top * height);
  return {
    left,
    top,
    width: Math.max(1, Math.round((1 - crop.left - crop.right) * width)),
    height: Math.max(1, Math.round((1 - crop.top - crop.bottom) * height)),
  };
};

/** The intrinsic size the page reserves: the cropped rectangle's. */
export const photoSize = (
  photo: SanityPhoto,
): Readonly<{ width: number; height: number }> => {
  const { width, height } = photoRect(photo);
  return { width, height };
};

/**
 * How many times its frame's width a photo is drawn at under `object-cover`,
 * in a frame `frameAspect` wide for each unit of height: a photo wider than
 * its frame fills the frame's height and spills past its sides. 1 for a
 * photo no wider than its frame.
 */
export const coverScale = (photo: SanityPhoto, frameAspect: number): number => {
  const { width, height } = photoSize(photo);
  return Math.max(1, width / height / frameAspect);
};

/**
 * A `sizes` length for a photo covering a frame `vw` wide: the frame's
 * width times `coverScale`, so a wide render is fetched sharp at the height
 * it is drawn, not blown up from a file the frame's width.
 */
export const coverVw = (
  photo: SanityPhoto,
  vw: number,
  frameAspect: number,
): string => `${Math.ceil(vw * coverScale(photo, frameAspect))}vw`;

/** One address at `width` pixels wide. */
export const photoUrl = (photo: SanityPhoto, width: number): string => {
  const params = new URLSearchParams();
  if (isCropped(photo.crop)) {
    const rect = photoRect(photo);
    params.set(
      'rect',
      [rect.left, rect.top, rect.width, rect.height].join(','),
    );
  }
  params.set('w', String(width));
  params.set('auto', 'format');
  // `URLSearchParams` writes the commas as `%2C`; the CDN reads either.
  return `${photo.url}?${params.toString().replaceAll('%2C', ',')}`;
};

/**
 * The widths worth asking for: each step no wider than the kept rectangle,
 * or the rectangle's own width when every step is wider. A step past the
 * original would only blow it up.
 */
export const photoWidths = (
  photo: SanityPhoto,
  steps: readonly number[],
): readonly number[] => {
  const { width } = photoRect(photo);
  const fitting = steps.filter((step) => step <= width);
  return fitting.length > 0 ? fitting : [width];
};

export const photoSrcset = (
  photo: SanityPhoto,
  steps: readonly number[],
): string =>
  photoWidths(photo, steps)
    .map((width) => `${photoUrl(photo, width)} ${width}w`)
    .join(', ');

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const percent = (fraction: number): string =>
  `${Math.round(fraction * 1000) / 10}%`;

/**
 * The focal point as a fraction of the kept rectangle, each axis from 0 to
 * 1. The hotspot is a fraction of the original, so it is made relative to
 * the editor's crop first. With no hotspot the photo is centred.
 */
const focalPoint = (photo: SanityPhoto): PhotoHotspot => {
  const { hotspot } = photo;
  if (hotspot === undefined) return { x: 0.5, y: 0.5 };
  const crop = photo.crop ?? { top: 0, bottom: 0, left: 0, right: 0 };
  const keptX = 1 - crop.left - crop.right;
  const keptY = 1 - crop.top - crop.bottom;
  return {
    x: clamp01(keptX > 0 ? (hotspot.x - crop.left) / keptX : 0.5),
    y: clamp01(keptY > 0 ? (hotspot.y - crop.top) / keptY : 0.5),
  };
};

/** The focal point inside its frame, as `object-position`. */
export const photoPosition = (photo: SanityPhoto): string => {
  const { x, y } = focalPoint(photo);
  return `${percent(x)} ${percent(y)}`;
};

/** A share card's size: the one Facebook, LinkedIn, and X all draw. */
export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;

/**
 * The photo as a share card (spec 0023): the editor's crop as `rect`, then
 * cut to 1200 by 630 around the focal point, as a JPEG, since some share
 * scrapers still refuse WebP and AVIF. The CDN reads `fp-x` and `fp-y`
 * against the `rect`, not the original (checked on 2026-11-28 with a crop of
 * one half of a real upload), so they are `focalPoint`'s fractions.
 */
export const shareImageUrl = (photo: SanityPhoto): string => {
  const params = new URLSearchParams();
  if (isCropped(photo.crop)) {
    const rect = photoRect(photo);
    params.set(
      'rect',
      [rect.left, rect.top, rect.width, rect.height].join(','),
    );
  }
  const { x, y } = focalPoint(photo);
  params.set('w', String(SHARE_WIDTH));
  params.set('h', String(SHARE_HEIGHT));
  params.set('fit', 'crop');
  params.set('crop', 'focalpoint');
  params.set('fp-x', String(Math.round(x * 1000) / 1000));
  params.set('fp-y', String(Math.round(y * 1000) / 1000));
  params.set('fm', 'jpg');
  params.set('q', '80');
  return `${photo.url}?${params.toString().replaceAll('%2C', ',')}`;
};

/**
 * Whether the card comes out at its full 1200 by 630. The CDN never blows a
 * photo up, so a smaller kept rectangle gives a smaller card, which must not
 * claim the full size in its tags.
 */
export const isFullShareSize = (photo: SanityPhoto): boolean => {
  const { width, height } = photoRect(photo);
  return width >= SHARE_WIDTH && height >= SHARE_HEIGHT;
};
