"use client";

import { useState } from "react";
import { Chair } from "@/components/logo";

const TOTAL = 20;

/** The home page picture. Tapping a chair books or frees it. It changes no real data. */
export function Chairs() {
  const [free, setFree] = useState([3, 11, 17]);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-5 gap-2.5 sm:gap-3">
        {Array.from({ length: TOTAL }, (_, i) => {
          const isFree = free.includes(i);
          return (
            <button key={i} type="button" aria-pressed={!isFree} aria-label={`Chair ${i + 1}`}
              onClick={() => setFree(isFree ? free.filter((x) => x !== i) : [...free, i])}
              className={`grid aspect-square place-items-center rounded-2xl border-2 transition-colors ${isFree ? "border-[#7f89d6] text-[#aab2ec] hover:border-accent" : "border-accent bg-accent text-ink"}`}>
              <Chair className="w-[58%]" />
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="text-pale">
        {free.length === 0 ? "Every chair is booked."
          : `${TOTAL - free.length} of ${TOTAL} chairs booked. Tap a free one to fill it.`}
      </p>
    </div>
  );
}
