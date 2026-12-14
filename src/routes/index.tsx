import { createFileRoute, Link } from "@tanstack/react-router";
import { pageHead } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import { Stories, Feed } from "@/components/prombook-feed";
import {
  Sparkles, Heart, Camera, Users, Crown, ArrowRight, CalendarDays, MapPin, Clock,
} from "lucide-react";

export const Route = createFileRoute("/")({
  component: Home,
  head: () =>
    pageHead(
      "Your prom, your people",
      "Share prom moments, find a date, and vote for prom royalty.",
    ),
});

function Home() {
  const { user } = usePromBook();

  // Logged-in users see the social feed
  if (user) {
    return (
      <div className="page">
        <Stories />
        <Feed />
      </div>
    );
  }

  // Guests see the landing page
  return <LandingPage />;
}

/* ── Landing page (unauthenticated) ─────────────────────────────────────── */
function LandingPage() {
  return (
    <div className="landing">
      {/* Hero */}
      <section className="landing-hero">
        <div className="landing-hero-glow" />
        <div className="landing-hero-content">
          <div className="landing-logo">prombook</div>
          <h1 className="landing-headline">Your prom night,<br />unforgettable.</h1>
          <p className="landing-sub">
            Find your prom date, share moments, vote for royalty, and live every
            second of the night you'll never forget.
          </p>
          <div className="landing-cta-row">
            <Link to="/auth" className="btn-primary-lg">
              Get started <ArrowRight size={18} />
            </Link>
            <Link to="/auth" className="btn-ghost-lg">
              Sign in
            </Link>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="landing-section">
        <h2 className="landing-section-title">How it works</h2>
        <div className="landing-steps">
          <div className="landing-step">
            <div className="landing-step-num">1</div>
            <div>
              <strong>Create your profile</strong>
              <p>Sign up with your real name and class — no email needed.</p>
            </div>
          </div>
          <div className="landing-step">
            <div className="landing-step-num">2</div>
            <div>
              <strong>Discover & connect</strong>
              <p>Browse classmates, send a date request, and chat once matched.</p>
            </div>
          </div>
          <div className="landing-step">
            <div className="landing-step-num">3</div>
            <div>
              <strong>Live the night</strong>
              <p>Share photos, vote for prom royalty, and relive the memories.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="landing-section landing-section--alt">
        <h2 className="landing-section-title">Everything prom in one place</h2>
        <div className="landing-features">
          {[
            { icon: Heart,       title: "Find a date",     desc: "Browse profiles filtered by class and interests. Send a request and chat when matched." },
            { icon: Camera,      title: "Share moments",   desc: "Post photos and stories that disappear after 24 hours, just like prom night." },
            { icon: Crown,       title: "Vote royalty",    desc: "Cast a private, final vote for your prom king and queen." },
            { icon: Users,       title: "School community",desc: "See who's going, what they're wearing, and who's looking for a date." },
            { icon: CalendarDays,title: "Prom details",    desc: "Date, time, venue, and theme — all in one place for your school." },
            { icon: Sparkles,    title: "Memories forever",desc: "Your feed lives on so you can look back on the night long after." },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="landing-feature-card">
              <div className="landing-feature-icon">
                <Icon size={22} />
              </div>
              <strong>{title}</strong>
              <p>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Prom preview card */}
      <section className="landing-section">
        <div className="landing-prom-card">
          <div className="landing-prom-badge">
            <Sparkles size={14} /> Prom Night 2025
          </div>
          <h3>Your School Prom</h3>
          <div className="landing-prom-details">
            <span><CalendarDays size={14} /> TBA</span>
            <span><Clock size={14} /> 7:00 PM</span>
            <span><MapPin size={14} /> Grand Ballroom</span>
          </div>
          <Link to="/auth" className="btn-primary-lg" style={{ marginTop: 16 }}>
            Join now to see details <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      {/* Final CTA */}
      <section className="landing-section landing-section--dark">
        <h2 className="landing-cta-title">Ready to make memories?</h2>
        <p className="landing-cta-sub">Join your classmates on PromBook — it only takes 30 seconds.</p>
        <Link to="/auth" className="btn-snap-lg">
          Create my account
        </Link>
      </section>
    </div>
  );
}
