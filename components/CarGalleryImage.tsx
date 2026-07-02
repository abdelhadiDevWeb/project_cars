'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';

type CarGalleryImageProps = {
  src: string;
  alt: string;
  className?: string;
  imageClassName?: string;
  priority?: boolean;
  loading?: 'eager' | 'lazy';
};

export default function CarGalleryImage({
  src,
  alt,
  className = 'relative h-full w-full',
  imageClassName = 'object-cover',
  priority,
  loading,
}: CarGalleryImageProps) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
  }, [src]);

  return (
    <div className={`overflow-hidden bg-gradient-to-br from-gray-100 to-gray-200 ${className}`}>
      {!loaded && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200"
          aria-hidden
        >
          <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-teal-200 border-t-teal-500 sm:h-10 sm:w-10 sm:border-4" />
        </div>
      )}
      <Image
        src={src}
        alt={alt}
        fill
        priority={priority}
        loading={loading}
        unoptimized
        className={`${imageClassName} transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
      />
    </div>
  );
}
