'use client';

import { cx } from '@/components/ui';

/**
 * The vehicle render that suits a service — the same mapping as the phone
 * app (mobile/src/screens/client/serviceArt.ts), so a service looks the same
 * on both. The car pair faces left in its file and is mirrored to drive right.
 */
export interface ServiceArt {
  src: string;
  flip?: boolean;
  /** Size against the shared art box (1 = full): the renders are framed differently. */
  scale?: number;
}

export function artFor(name?: string | null): ServiceArt {
  const n = (name || '').toLowerCase();
  if (n.includes('bike') || n.includes('motor')) return { src: '/art/bike.png', scale: 0.82 };
  if (n.includes('interior') || n.includes('valet')) return { src: '/art/car-seats.png', scale: 0.78 };
  if (n.includes('heavy') || n.includes('truck') || n.includes('pickup')) return { src: '/art/heavy-vehicle.png', scale: 0.85 };
  return { src: '/art/full-car-wash.png', flip: true };
}

/** The render for a service, contained in its box. */
export function ArtImage({ name, className, dim }: { name?: string | null; className?: string; dim?: boolean }) {
  const art = artFor(name);
  return (
    <span className={cx('flex items-end justify-center overflow-hidden', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={art.src}
        alt=""
        draggable={false}
        className={cx('max-h-full max-w-full object-contain', art.flip && '-scale-x-100', dim && 'opacity-45')}
        style={{ height: `${(art.scale ?? 1) * 100}%` }}
      />
    </span>
  );
}
