"use client";

import { useCallback, useEffect, useState } from "react";

const CONFETTI_COLORS = ["#ff7a1a", "#ffb454", "#ffd8a8", "#4c9aff", "#f4f6fa"];

const CONFETTI_STYLE = {
  position: "fixed",
  top: 0,
  left: 0,
  pointerEvents: "none",
  zIndex: 50,
};

export default function ConfettiBurst() {
  const [Confetti, setConfetti] = useState(null);
  const [dimensions, setDimensions] = useState(null);
  const [isDone, setIsDone] = useState(false);

  const handleComplete = useCallback(() => {
    setIsDone(true);
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let cancelled = false;
    let idleId;
    let timeoutId;

    function loadConfetti() {
      import("react-confetti")
        .then((mod) => {
          if (cancelled) {
            return;
          }

          setDimensions({
            width: window.innerWidth,
            height: window.innerHeight,
          });
          setConfetti(() => mod.default);
        })
        .catch(() => {});
    }

    if (typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(loadConfetti, { timeout: 600 });
    } else {
      timeoutId = window.setTimeout(loadConfetti, 150);
    }

    return () => {
      cancelled = true;
      if (
        idleId !== undefined &&
        typeof window.cancelIdleCallback === "function"
      ) {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  useEffect(() => {
    if (!Confetti || isDone) {
      return;
    }

    let rafId = null;

    function handleResize() {
      if (rafId !== null) {
        return;
      }

      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const width = window.innerWidth;
        const height = window.innerHeight;
        setDimensions((prev) =>
          prev && prev.width === width && prev.height === height
            ? prev
            : { width, height },
        );
      });
    }

    window.addEventListener("resize", handleResize, { passive: true });

    return () => {
      window.removeEventListener("resize", handleResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [Confetti, isDone]);

  if (!Confetti || !dimensions || isDone) {
    return null;
  }

  return (
    <Confetti
      aria-hidden="true"
      width={dimensions.width}
      height={dimensions.height}
      recycle={false}
      numberOfPieces={250}
      colors={CONFETTI_COLORS}
      onConfettiComplete={handleComplete}
      style={CONFETTI_STYLE}
    />
  );
}
