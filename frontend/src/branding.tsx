import React, { useSyncExternalStore } from 'react';
import { Clapperboard } from 'lucide-react';
import { api, apiUrl } from './api/client';

// Platform branding (custom logo and favicon) set by platform admins.
// Served by the API; empty URLs mean "use the built-in default".

export interface Branding { logoUrl: string; faviconUrl: string }

let branding: Branding = { logoUrl: '', faviconUrl: '' };
const listeners = new Set<() => void>();

/** Converts an API-relative path ("/api/branding/logo?v=1") to a URL that honours VITE_API_BASE_URL. */
const resolve = (url: string) => (url ? apiUrl(url.replace(/^\/api/, '')) : '');

const FAVICON_SIZE = 128;
const FAVICON_RADIUS = 28;
let faviconRequest = 0;

/** Redraws the favicon with rounded corners, because browsers show the file exactly as it is. */
async function roundedIcon(url: string): Promise<string> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FAVICON_SIZE;
  const context = canvas.getContext('2d');
  if (!context) return url;
  const scale = FAVICON_SIZE / Math.max(image.naturalWidth, image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const x = (FAVICON_SIZE - width) / 2;
  const y = (FAVICON_SIZE - height) / 2;
  context.beginPath();
  context.roundRect(x, y, width, height, FAVICON_RADIUS);
  context.clip();
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, x, y, width, height);
  return canvas.toDataURL('image/png');
}

function applyFavicon(url: string) {
  let links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]'));
  if (!links.length) {
    const link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
    links = [link];
  }
  // "data:," is an empty icon, so removing a custom favicon does not leave a stale one.
  const show = (href: string) => links.forEach((link) => { link.href = href; });
  const request = ++faviconRequest;
  if (!url) return show('data:,');
  roundedIcon(url)
    .catch(() => url) // Show the uploaded file as it is when it cannot be redrawn.
    .then((href) => { if (request === faviconRequest) show(href); });
}

export function setBranding(next: Branding) {
  branding = { logoUrl: resolve(next.logoUrl), faviconUrl: resolve(next.faviconUrl) };
  applyFavicon(branding.faviconUrl);
  listeners.forEach((listener) => listener());
}

export async function loadBranding() {
  try { setBranding(await api<Branding>('/branding')); } catch { /* Keep the built-in logo and no favicon. */ }
}

export function useBranding(): Branding {
  return useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => branding,
  );
}

/** The app logo: the admin-uploaded image when set, otherwise the green clapperboard mark. */
export const BrandLogo: React.FC<{ className: string; iconClassName: string; strokeWidth?: number; imageClassName?: string }> = ({ className, iconClassName, strokeWidth, imageClassName }) => {
  const { logoUrl } = useBranding();
  // No background or border: the image keeps its own shape on light, dark and photo backgrounds.
  if (logoUrl) return <img src={logoUrl} alt="Logo" className={`${imageClassName || className} object-contain`} />;
  return <div className={`${className} bg-primary text-on-primary flex items-center justify-center`}><Clapperboard className={iconClassName} strokeWidth={strokeWidth} /></div>;
};
