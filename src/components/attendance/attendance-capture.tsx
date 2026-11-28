"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { recordAttendance, type AttendanceActionState } from "@/app/actions/attendance";

type Props = { eventKind: "clock_in" | "clock_out" };

export function AttendanceCapture({ eventKind }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [location, setLocation] = useState<GeolocationPosition | null>(null);
  const [message, setMessage] = useState<AttendanceActionState>({});
  const [busy, startTransition] = useTransition();

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  async function startCamera() {
    setMessage({});
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      setMessage({ error: "Camera access is unavailable. Allow camera access in your browser and try again." });
    }
  }

  function locate() {
    setMessage({});
    if (!navigator.geolocation) {
      setMessage({ error: "This device does not provide location services." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setLocation(position),
      () => setMessage({ error: "Location could not be read. Allow location access and retry." }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  function takePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setMessage({ error: "Wait for the camera preview before taking a photo." });
      return;
    }
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1920 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) setMessage({ error: "The photo could not be captured. Try again." });
      else {
        setPhotoUrl(URL.createObjectURL(blob));
        setPhoto(blob);
        setIdempotencyKey(crypto.randomUUID());
      }
    }, "image/jpeg", 0.86);
  }

  function cancelCapture() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setPhoto(null);
    setPhotoUrl(null);
    setIdempotencyKey("");
    setLocation(null);
    setMessage({});
  }

  function submit() {
    if (!photo || !location) {
      setMessage({ error: "Capture a photo and confirm your location before continuing." });
      return;
    }
    const form = new FormData();
    form.set("eventKind", eventKind);
    form.set("latitude", String(location.coords.latitude));
    form.set("longitude", String(location.coords.longitude));
    form.set("accuracyMeters", String(location.coords.accuracy));
    form.set("idempotencyKey", idempotencyKey);
    form.set("photo", new File([photo], "attendance.jpg", { type: "image/jpeg" }));
    startTransition(async () => {
      const result = await recordAttendance(form);
      setMessage(result);
      if (result.success) window.location.reload();
    });
  }

  return (
    <section className="capture-card" aria-labelledby="capture-title">
      <h2 id="capture-title">{eventKind === "clock_in" ? "Record clock-in" : "Record clock-out"}</h2>
      <p>Use the live camera and allow device location when prompted. Photos are not selected from your gallery. The server checks the site boundary and records the official time.</p>
      <div className="capture-preview">
        <video ref={videoRef} autoPlay muted playsInline aria-label="Live camera preview" style={{ display: photo ? "none" : undefined }} />
        {photo && photoUrl && <Image src={photoUrl} alt="Captured attendance preview" width={640} height={480} unoptimized />}
      </div>
      <div className="capture-actions">
        <button className="button button-secondary" type="button" onClick={startCamera}>Open camera</button>
        {photo ? <button className="button button-secondary" type="button" onClick={() => { setPhoto(null); setPhotoUrl(null); setIdempotencyKey(""); }}>Retake photo</button> : <button className="button button-secondary" type="button" onClick={takePhoto}>Capture photo</button>}
        <button className="button button-secondary" type="button" onClick={locate}>{location ? `Location ready (±${Math.round(location.coords.accuracy)} m)` : "Get device location"}</button>
        <button className="button button-primary" type="button" disabled={!photo || !location || busy} onClick={submit}>{busy ? "Submitting…" : eventKind === "clock_in" ? "Clock in" : "Clock out"}</button>
        <button className="button button-secondary" type="button" disabled={busy} onClick={cancelCapture}>Cancel capture</button>
      </div>
      {message.error && <p className="auth-feedback auth-error" role="alert">{message.error}</p>}
      {message.success && <p className="auth-feedback auth-success" role="status">{message.success}</p>}
    </section>
  );
}
