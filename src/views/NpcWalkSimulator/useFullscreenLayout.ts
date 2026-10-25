import { useEffect, useState } from 'react';

const DEFAULT_NAV_BOTTOM = 64;

export function useLockedPageScroll(): void {
  useEffect(() => {
    const { documentElement, body } = document;
    const previous = { html: documentElement.style.overflow, body: body.style.overflow };
    documentElement.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    return () => {
      documentElement.style.overflow = previous.html;
      body.style.overflow = previous.body;
    };
  }, []);
}

export function useNavBottom(): number {
  const [navBottom, setNavBottom] = useState(DEFAULT_NAV_BOTTOM);

  useEffect(() => {
    const nav = document.querySelector('.main-nav');
    if (!nav) return;
    const measure = () => setNavBottom(Math.ceil(nav.getBoundingClientRect().bottom));
    const observer = new ResizeObserver(measure);
    observer.observe(nav);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return navBottom;
}
