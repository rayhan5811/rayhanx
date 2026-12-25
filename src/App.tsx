/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef } from 'react';

const HTML_ASSET_PATH = '/assets/aistudio/rayhan1_56219342.html';

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const iframeSrc = useMemo(() => {
    const pathname = window.location.pathname || '';
    const search = window.location.search || '';
    const hash = window.location.hash || '';

    // Forward direct /customize_<password> paths into the standalone HTML hash route
    if (/\/customize_[^/]+$/i.test(pathname) && !hash) {
      const slug = pathname.slice(pathname.lastIndexOf('/') + 1);
      return `${HTML_ASSET_PATH}${search}#/${slug}`;
    }

    return `${HTML_ASSET_PATH}${search}${hash}`;
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      const pathname = window.location.pathname || '';
      if (/\/customize_[^/]+$/i.test(pathname) && !window.location.hash) {
        const slug = pathname.slice(pathname.lastIndexOf('/') + 1);
        const targetHash = `#/${slug}`;
        if (win.location.hash !== targetHash) {
          win.location.hash = targetHash;
        }
        return;
      }
      if (win.location.hash !== window.location.hash) {
        win.location.hash = window.location.hash;
      }
    };

    const forwardKeyDown = (e: KeyboardEvent) => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        win.document.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: e.key,
            code: e.code,
            ctrlKey: e.ctrlKey,
            metaKey: e.metaKey,
            shiftKey: e.shiftKey,
            altKey: e.altKey,
            bubbles: true,
            cancelable: true,
          })
        );
      }
    };

    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('keydown', forwardKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('keydown', forwardKeyDown);
    };
  }, []);

  const handleLoad = () => {
    const frame = iframeRef.current;
    if (!frame) return;
    frame.focus();
  };

  return (
    <main className="app-frame-shell">
      <iframe
        ref={iframeRef}
        src={iframeSrc}
        title="Rayhan"
        onLoad={handleLoad}
        allow="autoplay; fullscreen; clipboard-read; clipboard-write"
        className="app-frame-iframe"
      />
    </main>
  );
}
