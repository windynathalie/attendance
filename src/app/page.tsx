import Link from "next/link";
import { BrandMark } from "@/components/brand-mark";

export default function Home() {
  return (
    <main className="landing-page landing-page-home">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="landing-brand">
            <span className="wordmark-mark landing-logo"><BrandMark /></span>
            <p className="landing-brand-name">Workforce Attendance</p>
          </div>
          <h1 id="hero-title">Attendance, made clear.</h1>
          <p className="hero-description">
            Record workdays and follow attendance reviews in one place.
          </p>
          <nav className="hero-actions" aria-label="Get started">
            <Link className="button button-primary" href="/sign-in">Sign In</Link>
            <Link className="button button-secondary" href="/register">Register</Link>
          </nav>
        </div>
      </section>
    </main>
  );
}
