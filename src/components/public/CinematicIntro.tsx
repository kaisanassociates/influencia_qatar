"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./CinematicIntro.module.css";

const SEEN_KEY = "influencia-home-intro-seen";

function markIntroSeen() {
  try {
    window.sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // The intro can still be dismissed when browser storage is unavailable.
  }
}

export function CinematicIntro({ editionLabel }: { editionLabel: string }) {
  const [visible, setVisible] = useState(false);
  const skipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    try {
      if (window.sessionStorage.getItem(SEEN_KEY) === "1") return;
    } catch {
      // The intro is optional; continue if browser storage is unavailable.
    }
    const frame = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    skipRef.current?.focus();

    const finish = () => {
      markIntroSeen();
      setVisible(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
    };
    const timer = window.setTimeout(finish, 3000);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div className={styles.intro} role="status" aria-label={`Welcome to Influencia ${editionLabel}`}>
      <div className={styles.panels} aria-hidden="true">
        <span className={styles.panelOne} />
        <span className={styles.panelTwo} />
        <span className={styles.panelThree} />
        <span className={styles.flash} />
      </div>
      <div className={styles.brand}>
        <span className={styles.kicker}>A new story begins</span>
        <p className={styles.wordmark}>INFLUENCIA</p>
        <span className={styles.edition}>{editionLabel}</span>
      </div>
      <button ref={skipRef} className={styles.skip} type="button" onClick={() => {
        markIntroSeen();
        setVisible(false);
      }}>
        Skip intro
      </button>
    </div>
  );
}
