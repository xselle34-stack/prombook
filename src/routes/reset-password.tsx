import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/prombook";
export const Route = createFileRoute("/reset-password")({
  component: ResetPassword,
  head: () =>
    pageHead(
      "Reset your password",
      "Set a new password for your PromBook account using your secure recovery link.",
    ),
});
function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [valid, setValid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") === "recovery") setValid(true);
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setValid(true);
    });
    return () => subscription.unsubscribe();
  }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    if (error) setError(error.message);
    else setDone(true);
    setBusy(false);
  }
  return (
    <div className="auth-wrap panel">
      <h1 className="page-title">A fresh start.</h1>
      <p className="page-subtitle mb-6">Set a new PromBook password.</p>
      {done ? (
        <>
          <p className="text-primary mb-5">Your password has been updated.</p>
          <Button asChild>
            <Link to="/">Back to PromBook</Link>
          </Button>
        </>
      ) : valid ? (
        <form onSubmit={(e) => void submit(e)}>
          <label className="field">
            New password
            <input
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label className="field">
            Confirm password
            <input
              type="password"
              minLength={8}
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="text-destructive text-xs mb-4">
              {error}
            </p>
          )}
          <Button className="w-full" disabled={busy}>
            {busy ? "Updating…" : "Save new password"}
          </Button>
        </form>
      ) : (
        <>
          <p className="text-sm text-muted-foreground mb-5">
            Open this page from the password reset link in your email. If the link expired, request
            a new one.
          </p>
          <Button asChild>
            <Link to="/auth">Request a reset link</Link>
          </Button>
        </>
      )}
    </div>
  );
}
