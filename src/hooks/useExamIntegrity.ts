import { useEffect, useRef } from 'react';

export type ViolationEventType =
  | 'FULLSCREEN_EXIT'
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'RELOAD_ATTEMPT'
  | 'COPY_ATTEMPT';

interface UseExamIntegrityOptions {
  enabled: boolean;
  isSubmitting: boolean;
  onViolation: (type: ViolationEventType, eventKey: string, details: string) => void;
}

export function useExamIntegrity({
  enabled,
  isSubmitting,
  onViolation,
}: UseExamIntegrityOptions) {
  const lastEventAtRef = useRef<number>(0);
  const onViolationRef = useRef(onViolation);
  onViolationRef.current = onViolation;

  useEffect(() => {
    if (!enabled || isSubmitting) return;

    const emitDeduped = (type: ViolationEventType, details: string) => {
      const now = Date.now();
      // Deduplicate rapid cascading events (e.g., tab switch firing both visibilitychange and blur)
      if (now - lastEventAtRef.current < 1600) {
        return;
      }
      lastEventAtRef.current = now;
      const bucket = Math.floor(now / 2000);
      const eventKey = `${type}:${bucket}`;
      onViolationRef.current(type, eventKey, details);
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        emitDeduped('FULLSCREEN_EXIT', 'Candidate exited full-screen examination mode.');
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        emitDeduped('TAB_SWITCH', 'Browser tab hidden or minimized during examination.');
      }
    };

    const handleWindowBlur = () => {
      // Ignore blur if document is already hidden (visibilitychange already handles it)
      if (document.visibilityState === 'hidden') return;
      emitDeduped('WINDOW_BLUR', 'Browser window lost focus during examination.');
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
      return '';
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleClipboard = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleClipboard);
    document.addEventListener('cut', handleClipboard);
    document.addEventListener('paste', handleClipboard);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleClipboard);
      document.removeEventListener('cut', handleClipboard);
      document.removeEventListener('paste', handleClipboard);
    };
  }, [enabled, isSubmitting]);
}
