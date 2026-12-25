/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef } from 'react';

const HTML_ASSET_PATH = '/assets/aistudio/rayhan1_56219342.html';

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const iframeSrc = useMemo(() => {
    const search = window.location.search || '';
    const hash = window.location.hash || '';
    return `${HTML_ASSET_PATH}${search}${hash}`;
  }, []);

  useEffect(() => {
    const syncHash = () => {
      const win = iframeRef.current?.contentWindow;
      if (!win) return;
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

    window.addEventListener('hashchange', syncHash);
    window.addEventListener('keydown', forwardKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('keydown', forwardKeyDown);
    };
  }, []);

  const handleLoad = () => {
    const frame = iframeRef.current;
    if (!frame) return;
    frame.focus();
  };

  return (
    <main className="fixed inset-0 h-screen w-screen overflow-hidden bg-black">
      <iframe
        ref={iframeRef}
        src={iframeSrc}
        title="Rayhan"
        onLoad={handleLoad}
        allow="autoplay; fullscreen; clipboard-read; clipboard-write"
        className="block h-full w-full border-0 bg-black"
      />
    </main>
  );
}
