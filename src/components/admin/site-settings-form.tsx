"use client";

import { useActionState, useEffect, useState } from "react";
import { saveSiteSettings, type SettingsActionState } from "@/app/actions/admin-settings";

export type LocationRules = {
  site_name: string;
  timezone: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  max_gps_accuracy_meters: number;
  effective_at: string;
  is_active: boolean;
};

export function SiteSettingsForm({ initialSettings }: { initialSettings?: LocationRules }) {
  const [feedback, setFeedback] = useState<SettingsActionState>(null);
  const [, action, pending] = useActionState(async (previous: SettingsActionState, data: FormData) => {
    const result = await saveSiteSettings(previous, data);
    setFeedback(result);
    return result;
  }, null);
  const [siteName, setSiteName] = useState(initialSettings?.site_name ?? "");
  const [timezone, setTimezone] = useState(initialSettings?.timezone ?? "Asia/Jakarta");
  const [radius, setRadius] = useState(String(initialSettings?.allowed_radius_meters ?? 100));
  const [accuracy, setAccuracy] = useState(String(initialSettings?.max_gps_accuracy_meters ?? 30));
  const [latitude, setLatitude] = useState(initialSettings ? String(initialSettings.latitude) : "");
  const [longitude, setLongitude] = useState(initialSettings ? String(initialSettings.longitude) : "");
  const [locationNote, setLocationNote] = useState<{ message: string; success: boolean } | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 5_000);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  useEffect(() => {
    if (!locationNote?.success) return;
    const timeout = window.setTimeout(() => setLocationNote(null), 5_000);
    return () => window.clearTimeout(timeout);
  }, [locationNote]);

  function useCurrentPosition() {
    const locationUnavailable = {
      message: "Location is unavailable. Enter the site's coordinates manually.",
      success: false,
    };
    if (!navigator.geolocation) {
      setLocationNote(locationUnavailable);
      return;
    }
    setLocationNote(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition((position) => {
      setLatitude(position.coords.latitude.toFixed(6));
      setLongitude(position.coords.longitude.toFixed(6));
      setLocationNote({ message: "Device coordinates captured.", success: true });
      setLocating(false);
    }, () => {
      setLocationNote(locationUnavailable);
      setLocating(false);
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  }

  return <details className="settings-form">
    <summary className="settings-edit-heading">
      <h2 className="settings-edit-title">
        <span>{initialSettings ? "Edit location rules" : "Set up location rules"}</span>
        <svg className="settings-disclosure-icon" aria-hidden="true" viewBox="0 0 20 20" fill="none">
          <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
        </svg>
      </h2>
    </summary>
    <form action={action} className="settings-form-body">
      <div className="settings-grid">
        <label className="form-field"><span>Site name</span><input name="siteName" value={siteName} onChange={(event) => setSiteName(event.target.value)} required maxLength={120} /></label>
        <label className="form-field"><span>Time zone (IANA)</span><input name="timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)} required /></label>
        <label className="form-field"><span>Latitude</span><input name="latitude" type="number" min={-90} max={90} step="any" value={latitude} onChange={(event) => setLatitude(event.target.value)} required /></label>
        <label className="form-field"><span>Longitude</span><input name="longitude" type="number" min={-180} max={180} step="any" value={longitude} onChange={(event) => setLongitude(event.target.value)} required /></label>
        <label className="form-field"><span>Geofence radius (m)</span><input name="radiusMeters" type="number" min={10} max={1000} value={radius} onChange={(event) => setRadius(event.target.value)} required /></label>
        <label className="form-field"><span>Maximum GPS error (m)</span><input name="maxAccuracyMeters" type="number" min={1} max={1000} value={accuracy} onChange={(event) => setAccuracy(event.target.value)} required /></label>
      </div>
      <button className="button button-secondary" type="button" onClick={useCurrentPosition} disabled={locating}>{locating ? "Locating…" : "Use device location"}</button>
      {locationNote && <p className={locationNote.success ? "auth-feedback auth-success" : undefined} role="status">{locationNote.message}</p>}
      <button className="button button-primary" type="submit" disabled={pending || locating}>{pending ? "Saving…" : "Save location rules"}</button>
      {feedback && <p className={`auth-feedback ${"error" in feedback ? "auth-error" : "auth-success"}`} role={"error" in feedback ? "alert" : "status"}>{"error" in feedback ? feedback.error : feedback.success}</p>}
    </form>
  </details>;
}
