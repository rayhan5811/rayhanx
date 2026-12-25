/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  OWNER_EMAIL,
  testConnection,
} from './lib/firebase';
import { sanitizeSiteConfig, type SiteConfigPayload } from './lib/siteConfig';

const HTML_ASSET_PATH = '/assets/aistudio/rayhan1_56219342.html';
const LIVE_CONFIG_PATH = 'siteConfig/live';
const LEGACY_CONFIG_PATH = 'siteConfig/public';

interface AuthStateMsg {
  type: 'RAYHAN_AUTH_STATE';
  signedIn: boolean;
  isOwner: boolean;
  email: string | null;
  displayName: string | null;
  authReady: boolean;
}

async function checkIsOwner(currentUser: User | null): Promise<boolean> {
  if (!currentUser || !currentUser.emailVerified) return false;
  if (currentUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase()) return true;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const latestCloudConfigRef = useRef<SiteConfigPayload | null>(null);
  const latestVersionRef = useRef<number>(0);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isOwner, setIsOwner] = useState(false);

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

  const postToIframe = useCallback((payload: unknown) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(payload, window.location.origin);
  }, []);

  const sendAuthState = useCallback(
    (currentUser: User | null, ownerFlag: boolean, ready: boolean) => {
      const msg: AuthStateMsg = {
        type: 'RAYHAN_AUTH_STATE',
        signedIn: Boolean(currentUser),
        isOwner: ownerFlag,
        email: currentUser?.email ?? null,
        displayName: currentUser?.displayName ?? null,
        authReady: ready,
      };
      postToIframe(msg);
    },
    [postToIframe]
  );

  // Startup Firestore connection check
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener & owner verification
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      const ownerFlag = await checkIsOwner(nextUser);
      if (!active) return;
      setIsOwner(ownerFlag);
      setAuthReady(true);
      sendAuthState(nextUser, ownerFlag, true);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [sendAuthState]);

  // Real-time public profile configuration listener (everyone receives live updates)
  useEffect(() => {
    let legacyChecked = false;
    const liveRef = doc(db, 'siteConfig', 'live');
    const unsubscribe = onSnapshot(
      liveRef,
      async (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const rawConfig =
            data.config && typeof data.config === 'object'
              ? (data.config as Record<string, unknown>)
              : data;
          const sanitized = sanitizeSiteConfig(rawConfig);
          const version = typeof data.version === 'number' ? data.version : 1;
          latestCloudConfigRef.current = sanitized;
          latestVersionRef.current = version;
          postToIframe({
            type: 'RAYHAN_CLOUD_CONFIG',
            config: sanitized,
            version,
          });
          return;
        }

        // Wait for server response before querying legacy v1 doc (prevents offline error on cold boot)
        if (legacyChecked || snap.metadata.fromCache) return;
        legacyChecked = true;
        try {
          const legacySnap = await getDoc(doc(db, 'siteConfig', 'public'));
          if (!legacySnap.exists()) return;
          const legacyData = legacySnap.data();
          const sanitized = sanitizeSiteConfig(legacyData);
          const version = typeof legacyData.version === 'number' ? legacyData.version : 1;
          latestCloudConfigRef.current = sanitized;
          latestVersionRef.current = version;
          postToIframe({
            type: 'RAYHAN_CLOUD_CONFIG',
            config: sanitized,
            version,
          });
        } catch (err) {
          const code = (err as { code?: string })?.code || '';
          const msg = err instanceof Error ? err.message : '';
          if (code === 'unavailable' || /offline/i.test(msg)) return;
          console.error('Legacy config read skipped:', err);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, LIVE_CONFIG_PATH);
        } catch (wrapped) {
          postToIframe({
            type: 'RAYHAN_CLOUD_STATUS',
            ok: false,
            error: wrapped instanceof Error ? wrapped.message : 'Unable to sync live config.',
          });
        }
      }
    );

    return unsubscribe;
  }, [postToIframe]);

  // Same-origin postMessage bridge between standalone HTML iframe & Firebase host
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== iframeRef.current?.contentWindow) return;

      const data = event.data as { type?: string; config?: Record<string, unknown> } | null;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'RAYHAN_IFRAME_READY') {
        sendAuthState(user, isOwner, authReady);
        if (latestCloudConfigRef.current) {
          postToIframe({
            type: 'RAYHAN_CLOUD_CONFIG',
            config: latestCloudConfigRef.current,
            version: latestVersionRef.current,
          });
        }
        return;
      }

      if (data.type === 'RAYHAN_ADMIN_SIGNIN') {
        try {
          const cred = await signInWithPopup(auth, googleProvider);
          const ownerFlag = await checkIsOwner(cred.user);
          setUser(cred.user);
          setIsOwner(ownerFlag);
          postToIframe({
            type: 'RAYHAN_AUTH_RESULT',
            ok: true,
            isOwner: ownerFlag,
            email: cred.user.email ?? null,
          });
          sendAuthState(cred.user, ownerFlag, true);
        } catch (error) {
          const msg = error instanceof Error ? error.message : 'Sign-in cancelled.';
          postToIframe({
            type: 'RAYHAN_AUTH_RESULT',
            ok: false,
            error: msg,
          });
        }
        return;
      }

      if (data.type === 'RAYHAN_ADMIN_SIGNOUT') {
        try {
          await signOut(auth);
        } catch {
          // Ignore sign-out errors cleanly
        }
        return;
      }

      if (data.type === 'RAYHAN_SAVE_CONFIG') {
        if (!data.config || typeof data.config !== 'object') {
          postToIframe({
            type: 'RAYHAN_SAVE_RESULT',
            ok: false,
            reason: 'invalid-payload',
            error: 'Invalid settings payload.',
          });
          return;
        }

        // One-click seamless save: if not signed in yet, prompt Google right here & continue saving
        let currentUser = auth.currentUser;
        let ownerFlag = currentUser ? await checkIsOwner(currentUser) : false;

        if (!currentUser) {
          try {
            const cred = await signInWithPopup(auth, googleProvider);
            currentUser = cred.user;
            ownerFlag = await checkIsOwner(currentUser);
            setUser(currentUser);
            setIsOwner(ownerFlag);
            sendAuthState(currentUser, ownerFlag, true);
          } catch (error) {
            const errCode = (error as { code?: string })?.code || '';
            postToIframe({
              type: 'RAYHAN_SAVE_RESULT',
              ok: false,
              reason: 'auth-cancelled',
              error:
                errCode === 'auth/popup-blocked'
                  ? 'Popup blocked — allow popups and click Save again.'
                  : 'Google check cancelled. Saved locally only.',
            });
            return;
          }
        }

        if (!ownerFlag) {
          postToIframe({
            type: 'RAYHAN_SAVE_RESULT',
            ok: false,
            reason: 'not-owner',
            error: `Use owner account (${OWNER_EMAIL}) to publish live updates.`,
          });
          return;
        }

        const sanitized = sanitizeSiteConfig(data.config);
        const liveRef = doc(db, 'siteConfig', 'live');

        try {
          const existingSnap = await getDoc(liveRef);

          if (!existingSnap.exists()) {
            await setDoc(liveRef, {
              ownerId: currentUser.uid,
              version: 1,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              config: sanitized,
            });
            latestCloudConfigRef.current = sanitized;
            latestVersionRef.current = 1;
            postToIframe({
              type: 'RAYHAN_SAVE_RESULT',
              ok: true,
              version: 1,
            });
            return;
          }

          const existingData = existingSnap.data();
          const currentVersion =
            typeof existingData.version === 'number' ? existingData.version : 1;

          // Skip redundant write if nothing changed
          if (
            existingData.config &&
            JSON.stringify(sanitizeSiteConfig(existingData.config as Record<string, unknown>)) ===
              JSON.stringify(sanitized)
          ) {
            postToIframe({
              type: 'RAYHAN_SAVE_RESULT',
              ok: true,
              version: currentVersion,
              noChanges: true,
            });
            return;
          }

          const nextVersion = Math.max(1, currentVersion + 1);
          await updateDoc(liveRef, {
            version: nextVersion,
            updatedAt: serverTimestamp(),
            config: sanitized,
          });

          latestCloudConfigRef.current = sanitized;
          latestVersionRef.current = nextVersion;

          postToIframe({
            type: 'RAYHAN_SAVE_RESULT',
            ok: true,
            version: nextVersion,
          });
        } catch (error) {
          const rawCode = (error as { code?: string })?.code || '';
          const rawMsg = error instanceof Error ? error.message : String(error);
          try {
            handleFirestoreError(
              error,
              OperationType.WRITE,
              rawCode === 'not-found' ? LEGACY_CONFIG_PATH : LIVE_CONFIG_PATH
            );
          } catch {
            // Structured error already logged by handleFirestoreError
          }
          const isQuota = /quota exceeded/i.test(rawMsg);
          postToIframe({
            type: 'RAYHAN_SAVE_RESULT',
            ok: false,
            reason: isQuota ? 'quota-exceeded' : rawCode || 'write-failed',
            error: isQuota
              ? 'Daily cloud quota exceeded. Resets at midnight Pacific.'
              : rawCode
                ? `Save failed (${rawCode}). Try again.`
                : 'Save failed. Check your connection and try again.',
          });
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [authReady, isOwner, postToIframe, sendAuthState, user]);

  // Route & shortcut syncing into iframe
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
    sendAuthState(user, isOwner, authReady);
    if (latestCloudConfigRef.current) {
      postToIframe({
        type: 'RAYHAN_CLOUD_CONFIG',
        config: latestCloudConfigRef.current,
        version: latestVersionRef.current,
      });
    }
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
