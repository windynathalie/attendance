import Link from "next/link";

const features = [
  {
    title: "Clear attendance status",
    description:
      "See whether your registration or attendance is waiting for review, approved, or needs attention.",
  },
  {
    title: "Guided clock actions",
    description:
      "Clock in and out with a live camera photo and your current location when your account is active.",
  },
  {
    title: "Understandable work history",
    description:
      "Review submitted times, admin decisions, and counted payable hours for completed days.",
  },
];

export default function Home() {
  return (
    <main className="landing-page">
      <header className="landing-header">
        <Link className="wordmark" href="/" aria-label="Workforce Attendance home">
          <span className="wordmark-mark" aria-hidden="true">W</span>
          <span>Workforce Attendance</span>
        </Link>
        <nav aria-label="Main navigation" className="landing-nav">
          <Link className="nav-link" href="/admin-sign-in">Admin sign in</Link>
          <Link className="nav-link" href="/login">Sign in</Link>
          <Link className="button button-small button-primary" href="/register">
            Register as a worker
          </Link>
        </nav>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span className="status-dot" /> One site · Clear daily records</p>
          <h1 id="hero-title">Workforce attendance, clearly recorded.</h1>
          <p className="hero-description">
            A straightforward place for construction workers to record their day
            and for admins to review attendance and weekly hours.
          </p>
          <div className="hero-actions">
            <Link className="button button-primary" href="/register">
              Register as a worker
            </Link>
            <Link className="button button-secondary" href="/login">
              Sign in
            </Link>
          </div>
          <p className="hero-note">
            Worker attendance is available after email confirmation and admin approval.
          </p>
        </div>

        <aside className="status-card" aria-label="How attendance works">
          <div className="status-card-heading">
            <span className="status-icon" aria-hidden="true">✓</span>
            <div>
              <p className="card-kicker">A clear process</p>
              <h2>From registration to review</h2>
            </div>
          </div>
          <ol className="process-list">
            <li><span>01</span><div><strong>Register</strong><small>Use your name, email, and password.</small></div></li>
            <li><span>02</span><div><strong>Get approved</strong><small>An admin reviews your registration.</small></div></li>
            <li><span>03</span><div><strong>Record your day</strong><small>Submit a live photo and current location.</small></div></li>
          </ol>
          <p className="status-card-foot">Submitted attendance waits for admin review.</p>
        </aside>
      </section>

      <section className="feature-section" aria-labelledby="features-title">
        <div className="section-heading">
          <p className="eyebrow">Built for the workday</p>
          <h2 id="features-title">Know where things stand.</h2>
        </div>
        <div className="feature-grid">
          {features.map((feature, index) => (
            <article className="feature-card" key={feature.title}>
              <span className="feature-number">0{index + 1}</span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="landing-footer">
        <span>Workforce Attendance</span>
        <span>Attendance decisions and counted hours are subject to admin review.</span>
      </footer>
    </main>
  );
}
