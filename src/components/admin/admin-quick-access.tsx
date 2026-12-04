"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOutAdminAndRedirect, signOutAndRedirect } from "@/app/actions/logout";

function SignOutButton({ isWorker = false }: { isWorker?: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  return <>
    <button
      className="admin-quick-access-button is-sign-out"
      type="button"
      aria-label="Sign out"
      aria-haspopup="dialog"
      title="Sign out"
      onClick={() => dialogRef.current?.showModal()}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M10 3.75H5.5A1.75 1.75 0 0 0 3.75 5.5v13A1.75 1.75 0 0 0 5.5 20.25H10M13 8l4 4-4 4m4-4H8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    <dialog
      ref={dialogRef}
      className="admin-signout-dialog"
      aria-labelledby="admin-signout-title"
      aria-describedby="admin-signout-description"
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current.close();
      }}
    >
      <div className="admin-signout-dialog-content">
        <h2 id="admin-signout-title">Sign out?</h2>
        <p id="admin-signout-description">You’ll need to sign in again to access your {isWorker ? "worker account" : "administrator area"}.</p>
        <div className="admin-signout-dialog-actions">
          <button className="button button-secondary" type="button" onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <form action={isWorker ? signOutAndRedirect : signOutAdminAndRedirect}>
            <button className="button button-danger" type="submit">Sign out</button>
          </form>
        </div>
      </div>
    </dialog>
  </>;
}

function BackIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M19.25 12H4.75m0 0 6.5-6.5m-6.5 6.5 6.5 6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>;
}

export function AdminQuickAccess({ isHomepage, isPublic = false, isWorker = false, includeSignIn = false, includeRegister = true, includeBack = true, back }: { isHomepage?: boolean; isPublic?: boolean; isWorker?: boolean; includeSignIn?: boolean; includeRegister?: boolean; includeBack?: boolean; back?: { href: string; label: string } }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !dockRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [isOpen]);

  if (isHomepage) {
    return <div className="admin-quick-access is-homepage" role="group" aria-label="Admin quick access">
      <SignOutButton />
    </div>;
  }

  return <div ref={dockRef} className={`admin-quick-access${isOpen ? " is-open" : ""}`} role="group" aria-label={isPublic ? "Page navigation" : isWorker ? "Worker quick access" : "Admin quick access"}>
    <div className="admin-quick-access-actions" id="admin-quick-access-actions" hidden={!isOpen}>
      {isPublic ? <>
        <Link className="admin-quick-access-button" href="/" aria-label="Homepage" title="Homepage">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m3.75 10.5 8.25-6.75 8.25 6.75M5.75 9v10.25h12.5V9M9.5 19.25v-6.5h5v6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
        </Link>
        {includeRegister && <Link className="admin-quick-access-button" href="/register" aria-label="Register" title="Register">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M15 19.25v-1.5a3.25 3.25 0 0 0-3.25-3.25h-5.5A3.25 3.25 0 0 0 3 17.75v1.5M9 10.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm9-2.5v7m-3.5-3.5h7" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
        </Link>}
        {includeSignIn && <Link className="admin-quick-access-button" href="/sign-in" aria-label="Sign in" title="Sign in">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M14 4.75h4.5A1.75 1.75 0 0 1 20.25 6.5v11a1.75 1.75 0 0 1-1.75 1.75H14M4 12h10m0 0-4-4m4 4-4 4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
        </Link>}
        {includeBack && <button className="admin-quick-access-button" type="button" aria-label="Back" title="Back" onClick={() => {
          if (window.history.length > 1) router.back();
          else router.replace("/");
        }}>
          <BackIcon />
        </button>}
      </> : isWorker ? <SignOutButton isWorker /> : <>
        <Link className="admin-quick-access-button" href="/admin" aria-label="Go to admin home" title="Home">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m3.75 10.5 8.25-6.75 8.25 6.75M5.75 9v10.25h12.5V9M9.5 19.25v-6.5h5v6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" /></svg>
        </Link>
        <SignOutButton />
        {back && <Link className="admin-quick-access-button" href={back.href} aria-label={back.label} title={back.label}>
          <BackIcon />
        </Link>}
      </>}
    </div>
    <button
      className="admin-quick-access-button admin-quick-access-toggle"
      type="button"
      aria-label={isOpen ? "Close quick access actions" : isWorker ? "Show sign out action" : "Show quick access actions"}
      aria-expanded={isOpen}
      aria-controls="admin-quick-access-actions"
      title={isOpen ? "Close quick access" : isWorker ? "Sign out" : "Quick access"}
      onClick={() => setIsOpen((open) => !open)}
    >
      {isOpen
        ? <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeLinecap="round" strokeWidth="1.8" /></svg>
        : <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="19" r="1.7" /></svg>}
    </button>
  </div>;
}
