"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { recordAttendance, type AttendanceActionState } from "@/app/actions/attendance";

type EventKind = "clock_in" | "clock_out";
type PermissionState = "granted" | "denied" | "prompt" | "unknown";
type Props = {
  eventKind: EventKind;
  onCancel: () => void;
  initialTime: string;
  timeZone: string;
};

type TorchTrack = MediaStreamTrack & {
  getCapabilities?: () => { torch?: boolean };
  applyConstraints: (constraints: { advanced: Array<{ torch: boolean }> }) => Promise<void>;
};

const locationDeniedMessage = "Location access was denied. Allow location access in your browser settings, then select Request Location to try again.";

export function AttendanceCapture({ eventKind, onCancel, initialTime, timeZone }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const serverNowRef = useRef(new Date(initialTime).getTime());
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [location, setLocation] = useState<GeolocationPosition | null>(null);
  const [message, setMessage] = useState<AttendanceActionState>({});
  const [cameraPermission, setCameraPermission] = useState<PermissionState>("unknown");
  const [locationPermission, setLocationPermission] = useState<PermissionState>("unknown");
  const [cameraReady, setCameraReady] = useState(false);
  const [requestingCamera, setRequestingCamera] = useState(false);
  const [requestingLocation, setRequestingLocation] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [flashAvailable, setFlashAvailable] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [recordTime, setRecordTime] = useState<number | null>(null);
  const [serverNow, setServerNow] = useState(() => new Date(initialTime).getTime());
  const [busy, startTransition] = useTransition();

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);
  useEffect(() => {
    if (!cameraError) return;
    const timeoutId = window.setTimeout(() => setCameraError(""), 5000);
    return () => window.clearTimeout(timeoutId);
  }, [cameraError]);
  useEffect(() => {
    if (cameraReady && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraReady]);
  useEffect(() => {
    const initialTimeMs = new Date(initialTime).getTime();
    const startedAt = performance.now();
    const interval = window.setInterval(() => {
      const currentServerTime = initialTimeMs + performance.now() - startedAt;
      serverNowRef.current = currentServerTime;
      setServerNow(currentServerTime);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [initialTime]);
  const startCamera = useCallback(async () => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is unavailable in this browser. Open this page over HTTPS and try again.");
      return;
    }

    setRequestingCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: "user" } }, audio: false });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0] as TorchTrack | undefined;
      const capabilities = track?.getCapabilities?.() as { torch?: boolean } | undefined;
      setFlashAvailable(Boolean(capabilities?.torch));
      setFlashEnabled(false);
      setCameraPermission("granted");
      setCameraReady(true);
    } catch (error) {
      const errorName = error instanceof DOMException ? error.name : "";
      if (errorName === "NotAllowedError" || errorName === "SecurityError") {
        setCameraPermission("denied");
        setCameraError("Camera access was denied. Allow camera access in your browser or site settings, then select Request Access Camera to try again.");
      } else if (errorName === "NotFoundError") {
        setCameraError("No camera was found. Connect or enable a camera, then try again.");
      } else if (errorName === "NotReadableError") {
        setCameraError("The camera is already in use. Close other apps using it, then try again.");
      } else {
        setCameraError("Camera access is unavailable. Check your camera and browser permissions, then try again.");
      }
    } finally {
      setRequestingCamera(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (!navigator.permissions?.query) return () => { active = false; };

    void navigator.permissions.query({ name: "camera" as PermissionName }).then(({ state }) => {
      if (!active) return;
      setCameraPermission(state);
      if (state === "granted") void startCamera();
    }).catch(() => undefined);
    void navigator.permissions.query({ name: "geolocation" }).then(({ state }) => {
      if (active) setLocationPermission(state);
    }).catch(() => undefined);

    return () => { active = false; };
  }, [startCamera]);

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraReady(false);
    setFlashAvailable(false);
    setFlashEnabled(false);
  }

  async function toggleFlash() {
    const track = streamRef.current?.getVideoTracks()[0] as TorchTrack | undefined;
    if (!track || !flashAvailable) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !flashEnabled }] });
      setFlashEnabled((enabled) => !enabled);
    } catch {
      setCameraError("The camera flash could not be changed.");
    }
  }

  function takePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setCameraError("Wait for the camera preview before taking a photo.");
      return;
    }
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1920 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        setCameraError("The photo could not be captured. Try again.");
        return;
      }
      stopCamera();
      setPhotoUrl(URL.createObjectURL(blob));
      setPhoto(blob);
      setIdempotencyKey(crypto.randomUUID());
      setCameraError("");
      if (locationPermission === "granted") requestLocation();
    }, "image/jpeg", 0.86);
  }

  function requestLocation() {
    setMessage({});
    setLocationError("");
    if (!navigator.geolocation) {
      setLocationError("This device does not provide location services.");
      return;
    }

    setRequestingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation(position);
        setLocationPermission("granted");
        setRequestingLocation(false);
        setRecordTime(serverNowRef.current);
        setConfirmation(true);
      },
      (error) => {
        setRequestingLocation(false);
        if (error.code === error.PERMISSION_DENIED) setLocationPermission("denied");
        setLocationError(error.code === error.PERMISSION_DENIED
          ? locationDeniedMessage
          : error.code === error.POSITION_UNAVAILABLE
            ? "Your location could not be determined. Check that location services are on, then try again."
            : "Location took too long to respond. Check your location settings and try again.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  function recapture() {
    setConfirmation(false);
    setPhoto(null);
    setPhotoUrl(null);
    setIdempotencyKey("");
    setCameraError("");
    setRecordTime(null);
    if (cameraPermission === "granted") void startCamera();
  }

  function cancelCapture() {
    stopCamera();
    setPhoto(null);
    setPhotoUrl(null);
    setIdempotencyKey("");
    setLocation(null);
    setMessage({});
    setCameraError("");
    setLocationError("");
    onCancel();
  }

  function saveAttendance() {
    if (!photo || !location) return;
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

  const eventTitle = eventKind === "clock_in" ? "Clock-In" : "Clock-Out";
  const alertMessage = cameraError || locationError || message.error;
  const locationButtonLabel = locationPermission === "granted" ? "Next" : "Request Location";
  const displayedRecordTime = recordTime ?? serverNow;
  const formattedRecordDate = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(displayedRecordTime);
  const formattedRecordTime = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(displayedRecordTime);

  return (
    <section className={`capture-card attendance-capture${alertMessage ? " has-capture-alert" : ""}`} aria-labelledby="capture-title">
      <div className="capture-heading">
        <h2 id="capture-title">Record {eventTitle}</h2>
        <button className="registration-decision-close capture-heading-close" type="button" aria-label="Close attendance capture" disabled={busy || requestingCamera || requestingLocation} onClick={cancelCapture}>
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /></svg>
        </button>
      </div>

      {alertMessage && <p className="auth-feedback auth-error capture-camera-error" role="alert">{alertMessage}</p>}

      {confirmation && photoUrl && location && recordTime !== null ? (
        <>
          <div className="capture-preview capture-confirm-preview">
            <Image src={photoUrl} alt="Captured attendance photo" width={640} height={480} unoptimized />
            <button className="capture-recapture" type="button" disabled={busy} onClick={recapture}>
              <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M16.5 9.2A6.6 6.6 0 0 0 5.1 5.8L3.5 7.5m0 0V4.8m0 2.7h2.7M3.5 10.8a6.6 6.6 0 0 0 11.4 3.4l1.6-1.7m0 0v2.7m0-2.7h-2.7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" /></svg>
              Re-capture
            </button>
          </div>
          <dl className="capture-confirm-details">
            <div>
              <dt>Location</dt>
              <dd>{location.coords.latitude.toFixed(6)}, {location.coords.longitude.toFixed(6)}</dd>
              <small>Accuracy ±{Math.round(location.coords.accuracy)} m</small>
            </div>
            <div>
              <dt>Record time · {timeZone}</dt>
              <dd><time dateTime={new Date(recordTime).toISOString()}>{formattedRecordDate}, {formattedRecordTime}</time></dd>
              <small>The server assigns the official time when you save.</small>
            </div>
          </dl>
          <button className="button button-primary capture-save" type="button" disabled={busy} onClick={saveAttendance}>
            {busy ? "Saving…" : "Save"}
          </button>
        </>
      ) : (
        <>
          <div className="capture-preview capture-live-preview">
            {photoUrl ? <>
              <Image src={photoUrl} alt="Captured attendance photo" width={640} height={480} unoptimized />
              <button className="capture-recapture" type="button" onClick={recapture}>
                <svg aria-hidden="true" viewBox="0 0 20 20" fill="none"><path d="M16.5 9.2A6.6 6.6 0 0 0 5.1 5.8L3.5 7.5m0 0V4.8m0 2.7h2.7M3.5 10.8a6.6 6.6 0 0 0 11.4 3.4l1.6-1.7m0 0v2.7m0-2.7h-2.7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.6" /></svg>
                Re-capture
              </button>
            </> : cameraReady ? <>
              <video ref={videoRef} autoPlay muted playsInline aria-label="Front camera preview" />
              <div className="capture-camera-controls" aria-label="Camera controls">
                <span className="capture-control-spacer" aria-hidden="true" />
                <button className="capture-shutter" type="button" aria-label="Capture photo" onClick={takePhoto}>
                  <svg aria-hidden="true" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="11" stroke="currentColor" strokeWidth="2" /><circle cx="16" cy="16" r="7" fill="currentColor" /></svg>
                </button>
                <button className="capture-flash" type="button" aria-label={flashEnabled ? "Turn flash off" : "Turn flash on"} aria-pressed={flashEnabled} disabled={!flashAvailable} onClick={toggleFlash}>
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M13.2 2.8 5.8 13h5.1l-.4 8.2L18.2 11h-5.1l.1-8.2Z" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.7" /></svg>
                </button>
              </div>
            </> : <button className="button button-secondary capture-request-camera" type="button" disabled={requestingCamera} onClick={() => void startCamera()}>
              {requestingCamera ? "Requesting camera access…" : "Request Access Camera"}
            </button>}
          </div>
          <div className="capture-actions">
            <button className="button button-primary capture-next" type="button" disabled={!photo || requestingLocation} onClick={requestLocation}>
              {requestingLocation ? "Getting location…" : photo ? locationButtonLabel : "Next"}
            </button>
          </div>
          {message.success && <p className="auth-feedback auth-success" role="status">{message.success}</p>}
        </>
      )}
    </section>
  );
}
