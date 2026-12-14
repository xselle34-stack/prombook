import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck, Lock, LogOut, Info, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { pageHead } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import { AccountGate } from "@/components/account-gate";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";

export const Route = createFileRoute("/settings")({
  component: Settings,
  head: () =>
    pageHead("Settings & Privacy", "Manage your PromBook account and privacy settings."),
});

function Settings() {
  const { user, profile } = usePromBook();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  if (!user) return <div className="page-pad"><AccountGate /></div>;

  async function setVisibility(value: "private" | "school") {
    if (!user) return;
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .update({ visibility: value })
      .eq("id", user.id);
    if (error) toast.error(error.message);
    else {
      await qc.invalidateQueries({ queryKey: ["profile"] });
      toast.success(value === "school" ? "Profile visible to your school." : "Profile set to private.");
    }
    setBusy(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
    qc.clear();
    await navigate({ to: "/" });
  }

  return (
    <div className="page">
      {/* Profile info */}
      <div
        style={{
          padding: "20px 16px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: "50%",
            overflow: "hidden",
            background: "var(--secondary)",
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt=""
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : (
            <span style={{ color: "var(--muted-foreground)" }}>
              <svg width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            </span>
          )}
        </div>
        <div>
          <div style={{ fontSize: 12, color: "var(--muted-foreground)", marginBottom: 2 }}>
            Signed in as
          </div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>
            {profile?.display_name ?? "Student"}
          </div>
          {profile?.grade && (
            <div style={{ fontSize: 12, color: "var(--muted-foreground)" }}>
              {profile.grade}
            </div>
          )}
        </div>
      </div>

      {/* Privacy */}
      <div style={{ padding: "20px 16px", borderBottom: "1px solid var(--border)" }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Profile visibility</div>
        <div style={{ fontSize: 13, color: "var(--muted-foreground)", marginBottom: 14 }}>
          Controls who can see your profile, posts, and stories.
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            disabled={busy}
            onClick={() => void setVisibility("private")}
            style={{
              flex: 1,
              padding: "11px",
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: profile?.visibility === "private" ? "var(--primary)" : "var(--secondary)",
              color: profile?.visibility === "private" ? "var(--primary-foreground)" : "var(--foreground)",
              fontWeight: 600,
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              cursor: "pointer",
            }}
          >
            <Lock size={14} />
            Only me
          </button>
          <button
            disabled={busy}
            onClick={() => void setVisibility("school")}
            style={{
              flex: 1,
              padding: "11px",
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: profile?.visibility === "school" ? "var(--primary)" : "var(--secondary)",
              color: profile?.visibility === "school" ? "var(--primary-foreground)" : "var(--foreground)",
              fontWeight: 600,
              fontSize: 13,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              cursor: "pointer",
            }}
          >
            <ShieldCheck size={14} />
            My school
          </button>
        </div>
      </div>

      {/* About */}
      <div style={{ padding: "20px 16px", borderBottom: "1px solid var(--border)" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontWeight: 700,
            fontSize: 15,
            marginBottom: 10,
          }}
        >
          <Info size={16} />
          About PromBook
        </div>
        <div style={{ fontSize: 13, color: "var(--muted-foreground)", lineHeight: 1.8 }}>
          Made for the nights we'll never forget.
          <br />
          Founded by{" "}
          <strong style={{ color: "var(--foreground)" }}>Selle Ethan</strong>,{" "}
          <strong style={{ color: "var(--foreground)" }}>Rubangakene Jeremiah</strong> &{" "}
          <strong style={{ color: "var(--foreground)" }}>Lord Davis Pakono</strong>.
          <br />
          © {new Date().getFullYear()} PromBook
        </div>
      </div>

      {/* Account actions */}
      <div style={{ padding: "20px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        <button
          onClick={() => void signOut()}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "13px 16px",
            borderRadius: 12,
            border: "1px solid var(--border)",
            background: "var(--card)",
            fontWeight: 600,
            fontSize: 14,
            cursor: "pointer",
            color: "var(--foreground)",
          }}
        >
          <LogOut size={18} />
          Sign out
        </button>
        <button
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "13px 16px",
            borderRadius: 12,
            border: "1px solid var(--destructive)",
            background: "transparent",
            fontWeight: 600,
            fontSize: 14,
            cursor: "pointer",
            color: "var(--destructive)",
          }}
          onClick={() => toast.info("Contact support to delete your account.")}
        >
          <Trash2 size={18} />
          Delete account
        </button>
      </div>
    </div>
  );
}
