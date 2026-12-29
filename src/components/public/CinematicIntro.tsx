"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./CinematicIntro.module.css";

const SEEN_KEY = "influencia-home-intro-seen";
const INTRO_PHOTOS = [
  "/brand/intro/speaker-stage.webp",
  "/brand/intro/speaker-audience.webp",
  "/brand/intro/influencia-community.webp",
];

function markIntroSeen() {
  try {
    window.sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // The intro can still be dismissed when browser storage is unavailable.
  }
}

export function CinematicIntro({ editionLabel }: { editionLabel: string }) {
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const skipRef = useRef<HTMLButtonElement>(null);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const finishIntro = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    markIntroSeen();
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => setVisible(false), 650);
  }, []);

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

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") finishIntro();
    };
    const timer = window.setTimeout(finishIntro, 5450);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [visible, finishIntro]);

  if (!visible) return null;

  return (
    <div className={`${styles.intro} ${closing ? styles.closing : ""}`} role="status" aria-label={`Welcome to Influencia ${editionLabel}`}>
      <div className={styles.slideshow} aria-hidden="true">
        {INTRO_PHOTOS.map((src, index) => (
          <div className={styles.slide} key={src}>
            <Image src={src} alt="" fill sizes="100vw" className={styles.photo} preload={index === 0} />
          </div>
        ))}
        <div className={styles.shade} />
      </div>
      <div className={styles.brand}>
        <span className={styles.kicker}>A new story begins</span>
        <p className={styles.wordmark}>INFLUENCIA</p>
        <span className={styles.edition}>{editionLabel}</span>
      </div>
      <button ref={skipRef} className={styles.skip} type="button" onClick={finishIntro}>
        Skip intro
      </button>
    </div>
  );
}
