import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Sparkles, ArrowRight, ShieldCheck, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";

export const Route = createFileRoute("/auth")({
  component: Auth,
  head: () =>
    pageHead(
      "Join your prom community",
      "Sign in or create a PromBook account using your real name and class.",
    ),
});

const CLASSES = [
  "Form 1", "Form 2", "Form 3", "Form 4", "Form 5",
  "Grade 10", "Grade 11", "Grade 12",
  "JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3",
  "Year 7", "Year 8", "Year 9", "Year 10", "Year 11", "Year 12", "Year 13",
  "Freshman", "Sophomore", "Junior", "Senior",
];

/** Check if a display_name is already taken. Returns true if taken. */
async function isNameTaken(name: string): Promise<boolean> {
  const { count } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .ilike("display_name", name.trim());
  return (count ?? 0) > 0;
}

/** Derive a deterministic fake email from name + class so Supabase auth still works. */
function syntheticEmail(name: string, cls: string): string {
  const slug = (name + cls)
    .toLowerCase()
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9.]/g, "");
  return `${slug}@prombook.local`;
}

function Auth() {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [fullName, setFullName] = useState("");
  const [cls, setCls] = useState(CLASSES[0]);
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const { user } = usePromBook();
  const navigate = useNavigate();

  function switchMode(m: "login" | "signup") {
    setMode(m);
    setError("");
    setSuccess("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");

    const trimmedName = fullName.trim();

    if (!trimmedName) {
      setError("Please enter your full name.");
      setBusy(false);
      return;
    }
    if (trimmedName.length < 3) {
      setError("Your name must be at least 3 characters.");
      setBusy(false);
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      setBusy(false);
      return;
    }

    const email = syntheticEmail(trimmedName, cls);

    try {
      if (mode === "signup") {
        // Check uniqueness before creating account
        const taken = await isNameTaken(trimmedName);
        if (taken) {
          setError(
            `"${trimmedName}" is already taken. Please use a slightly different name — e.g. add your middle name or initial.`,
          );
          setBusy(false);
          return;
        }

        const { data, error: signUpErr } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { display_name: trimmedName, grade: cls },
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpErr) {
          // If the synthetic email already exists, guide the user to sign in
          if (signUpErr.message.includes("already registered") || signUpErr.message.includes("User already registered")) {
            setError("An account with this name already exists. Try signing in instead.");
          } else {
            throw signUpErr;
          }
          return;
        }
        if (data.session) {
          await navigate({ to: "/profile" });
        } else {
          setSuccess("Account created! You can now sign in.");
          setMode("login");
        }
      } else {
        // Sign in
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInErr) {
          if (signInErr.message.includes("Invalid login credentials") || signInErr.message.includes("invalid_credentials")) {
            setError("Name, class, or password is incorrect. Double-check and try again.");
          } else {
            throw signInErr;
          }
          return;
        }
        await navigate({ to: "/" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (user) {
    return (
      <div className="auth-wrap" style={{ alignItems: "center" }}>
        <div className="panel" style={{ textAlign: "center", maxWidth: 320, width: "100%" }}>
          <Sparkles size={36} style={{ color: "var(--ig-blue)", margin: "0 auto 12px" }} />
          <h3 style={{ fontSize: 18, marginBottom: 8, color: "var(--foreground)" }}>
            You're already in!
          </h3>
          <p style={{ color: "var(--muted-foreground)", fontSize: 13, marginBottom: 20 }}>
            Your PromBook account is active.
          </p>
          <Link
            to="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              padding: "11px 22px",
              borderRadius: 10,
              fontWeight: 700,
              fontSize: 14,
              textDecoration: "none",
            }}
          >
            Go to home <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      {/* Brand */}
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div
          style={{
            fontFamily: "var(--font-display)",
            fontSize: 42,
            lineHeight: 1.1,
            color: "var(--foreground)",
            marginBottom: 10,
          }}
        >
          prombook
        </div>
        <p style={{ color: "var(--muted-foreground)", fontSize: 14 }}>
          {mode === "signup"
            ? "Create your account with your real name and class."
            : "Welcome back — sign in to continue."}
        </p>
      </div>

      {/* Mode tabs */}
      <div className="auth-tabs">
        <button
          className={`auth-tab ${mode === "signup" ? "active" : ""}`}
          onClick={() => switchMode("signup")}
        >
          Create account
        </button>
        <button
          className={`auth-tab ${mode === "login" ? "active" : ""}`}
          onClick={() => switchMode("login")}
        >
          Sign in
        </button>
      </div>

      {/* Form */}
      <form onSubmit={(e) => void submit(e)} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {/* Full name */}
        <div>
          <label
            style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 6, letterSpacing: "0.04em", textTransform: "uppercase" }}
          >
            Full real name
          </label>
          <input
            className="auth-input"
            type="text"
            autoComplete="name"
            required
            minLength={3}
            maxLength={60}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g. Amara Osei-Bonsu"
            spellCheck={false}
          />
          <p style={{ fontSize: 11, color: "var(--muted-foreground)", marginTop: 5, lineHeight: 1.5 }}>
            Use your real name. No two accounts can share the same name.
          </p>
        </div>

        {/* Class */}
        <div>
          <label
            style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 6, letterSpacing: "0.04em", textTransform: "uppercase" }}
          >
            Class / Year
          </label>
          <select
            className="auth-input"
            value={cls}
            onChange={(e) => setCls(e.target.value)}
            required
          >
            {CLASSES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {/* Password */}
        <div>
          <label
            style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--muted-foreground)", marginBottom: 6, letterSpacing: "0.04em", textTransform: "uppercase" }}
          >
            Password
          </label>
          <div style={{ position: "relative" }}>
            <input
              className="auth-input"
              type={showPwd ? "text" : "password"}
              required
              minLength={6}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 6 characters"
              style={{ paddingRight: 44 }}
            />
            <button
              type="button"
              onClick={() => setShowPwd((v) => !v)}
              style={{
                position: "absolute",
                right: 12,
                top: "50%",
                transform: "translateY(-50%)",
                background: "none",
                border: "none",
                color: "var(--muted-foreground)",
                padding: 4,
                cursor: "pointer",
              }}
              tabIndex={-1}
            >
              {showPwd ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        {/* Error / success */}
        {error && (
          <div
            role="alert"
            style={{
              background: "oklch(from var(--destructive) l c h / 0.12)",
              border: "1px solid var(--destructive)",
              borderRadius: 10,
              padding: "10px 14px",
              color: "var(--destructive)",
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            {error}
          </div>
        )}
        {success && (
          <div
            role="status"
            style={{
              background: "oklch(from var(--ig-blue) l c h / 0.12)",
              border: "1px solid var(--ig-blue)",
              borderRadius: 10,
              padding: "10px 14px",
              color: "var(--ig-blue)",
              fontSize: 13,
              lineHeight: 1.5,
            }}
          >
            {success}
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={busy}
          style={{
            width: "100%",
            padding: "13px",
            borderRadius: 12,
            border: "none",
            background: busy ? "var(--secondary)" : "var(--primary)",
            color: busy ? "var(--muted-foreground)" : "var(--primary-foreground)",
            fontWeight: 700,
            fontSize: 15,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            cursor: busy ? "default" : "pointer",
            transition: "background 0.15s",
          }}
        >
          {busy
            ? "One moment…"
            : mode === "signup"
              ? "Create my account"
              : "Sign in"}
          {!busy && <ArrowRight size={17} />}
        </button>
      </form>

      {/* Privacy note */}
      <p
        style={{
          display: "flex",
          gap: 6,
          fontSize: 11,
          color: "var(--muted-foreground)",
          justifyContent: "center",
          marginTop: 24,
          alignItems: "center",
          textAlign: "center",
          lineHeight: 1.6,
        }}
      >
        <ShieldCheck size={13} style={{ flexShrink: 0 }} />
        No email required. Your profile starts private.
      </p>
    </div>
  );
}
