"use client";
import { useEffect, useRef, useState } from "react";
import { useSession } from "@/lib/session/store";
import { session } from "@/lib/session/controller";
import { WEATHER_LABEL, type WeatherKind } from "@/lib/weather/spec";
import { playThunder, setWeatherSound } from "@/lib/weather/sound";

/**
 * The light page layer of the pretend weather (the particles are in the 3D scene, scene/Weather.tsx): fog, the hot-sun glow, a cool tint for
 * rain and snow, a darker sky and lightning for a storm, a small chip that names it ("Pretend rain", with a close button) and its sounds.
 * Lightning is a soft double pulse (under a second) with a thunderclap a moment later, never more than one every 6 seconds, at most half-white,
 * and none at all with reduced motion (the sky just stays dark). It never takes taps (pointer-events none), and screen readers hear only the chip.
 */
export default function WeatherVeil() {
  const kind = useSession((s) => s.weather?.kind ?? null);
  const hidden = useSession((s) => !!s.transit || !!s.scene);
  const shown: WeatherKind | null = hidden ? null : kind;
  const [flash, setFlash] = useState(0);
  const calm = useRef(typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  // Mars has a thin atmosphere and the wind recording is an open field, so Mars stays silent (the picture says "pretend" anyway).
  const world = useSession((s) => s.world);
  const sound: WeatherKind | null = world === "mars" ? null : shown;
  useEffect(() => { setWeatherSound(sound); }, [sound]);
  useEffect(() => () => setWeatherSound(null), []); // only on unmount, so rain -> storm keeps the same bed instead of restarting it

  useEffect(() => {
    if (shown !== "storm" || calm.current) return;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        if (document.visibilityState === "visible") { setFlash((n) => n + 1); playThunder(0.35 + Math.random() * 0.9); }
        next();
      }, 6500 + Math.random() * 5000);
    };
    t = setTimeout(() => { setFlash((n) => n + 1); playThunder(0.5); next(); }, 1800); // the first one arrives soon, so the child sees what a storm does
    return () => clearTimeout(t);
  }, [shown]);

  if (!shown) return null;
  return (
    <>
      <div className="wx-veil" data-kind={shown} data-testid="weather-veil" aria-hidden />
      {shown === "storm" && flash > 0 && <div key={flash} className="wx-flash" aria-hidden />}
      <div className="wx-chip" role="status" data-testid="weather-chip">
        <span>{WEATHER_LABEL[shown]}</span>
        <button aria-label={`Turn off the ${WEATHER_LABEL[shown].toLowerCase()}`} onClick={() => session.closeWeather()}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M6 6l12 12M18 6L6 18" fill="none" /></svg>
        </button>
      </div>
    </>
  );
}
