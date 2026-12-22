import { useEffect, useState } from 'react';

/**
 * One line on how to move around, low in the view where nothing important is.
 * Fades out for good the first time someone clicks, taps or scrolls.
 */
export function Hint({ show = true, onUsed, children }: { show?: boolean; onUsed?: () => void; children: string }) {
  const [used, setUsed] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (!show || used) return;
    const use = () => setUsed(true);
    window.addEventListener('pointerdown', use);
    window.addEventListener('wheel', use, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', use);
      window.removeEventListener('wheel', use);
    };
  }, [show, used]);

  // Tell the owner, so it isn't shown again after a visit to another view.
  useEffect(() => {
    if (used) onUsed?.();
  }, [used, onUsed]);

  if (gone) return null;
  return (
    <p
      className="sf-panel sf-hint"
      data-hidden={!show || used}
      aria-hidden="true"
      onTransitionEnd={() => {
        if (used) setGone(true);
      }}
    >
      {children}
    </p>
  );
}
