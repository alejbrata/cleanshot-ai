import React, { useEffect, useState } from 'react';

interface ThumbnailImageProps {
  thumbnail: Blob;
  alt?: string;
  className?: string;
}

/**
 * Renders a Blob thumbnail creating/revoking its objectURL inside a useEffect
 * so URLs are never leaked across renders or unmounts.
 */
export const ThumbnailImage: React.FC<ThumbnailImageProps> = ({ thumbnail, alt = '', className }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const u = URL.createObjectURL(thumbnail);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [thumbnail]);

  if (!url) return null;
  return <img src={url} alt={alt} className={className} />;
};
