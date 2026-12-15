import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  UserRound,
  Settings,
  Camera,
  Edit3,
  X,
  Save,
  Crown,
} from "lucide-react";
import { toast } from "sonner";
import { pageHead, validatePhoto } from "@/lib/prombook";
import { usePromBook } from "@/components/prombook-context";
import { useUserPosts } from "@/lib/prombook-data";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/profile")({
  component: Profile,
  head: () =>
    pageHead("My profile", "Your PromBook profile — edit your photo, bio, and prom status."),
});

function Profile() {
  const { user, profile } = usePromBook();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  if (!user || !profile) {
    return (
      <div className="page-pad">
        <div className="empty-state">
          <UserRound size={40} />
          <h3>Not signed in</h3>
          <p>Sign in to set up your prom profile.</p>
          <Link
            to="/auth"
            style={{
              display: "inline-flex",
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              padding: "10px 20px",
              borderRadius: 10,
              fontWeight: 600,
              fontSize: 14,
              textDecoration: "none",
              marginTop: 8,
            }}
          >
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      {/* Profile header */}
      <ProfileHeader onEdit={() => setEditing(true)} />

      {/* Post grid */}
      <PostGrid userId={user.id} />

      {/* Admin link */}
      {profile.is_admin && (
        <div style={{ padding: "16px" }}>
          <Link
            to="/admin"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "12px 16px",
              borderRadius: 12,
              background: "var(--blush)",
              color: "var(--blush-foreground)",
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            <Crown size={18} />
            Admin Dashboard
          </Link>
        </div>
      )}

      {/* Settings link */}
      <div style={{ padding: "0 16px 16px" }}>
        <Link
          to="/settings"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "12px 16px",
            borderRadius: 12,
            background: "var(--secondary)",
            color: "var(--foreground)",
            textDecoration: "none",
            fontWeight: 500,
            fontSize: 14,
          }}
        >
          <Settings size={18} />
          Settings & Privacy
        </Link>
      </div>

      {/* Edit sheet */}
      {editing && <EditSheet onClose={() => setEditing(false)} />}
    </div>
  );
}

function ProfileHeader({ onEdit }: { onEdit: () => void }) {
  const { user, profile } = usePromBook();
  const { data: posts } = useUserPosts(user?.id ?? null);

  return (
    <div className="profile-top">
      <div className="profile-ig-row">
        <div className="profile-avatar-wrap">
          <div className="profile-avatar">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="Your profile" />
            ) : (
              <UserRound size={36} color="var(--muted-foreground)" />
            )}
          </div>
        </div>
        <div className="profile-stats">
          <div className="profile-stat">
            <strong>{posts?.length ?? 0}</strong>
            <span>posts</span>
          </div>
          <div className="profile-stat">
            <strong>{profile?.grade ?? "—"}</strong>
            <span>class</span>
          </div>
          <div className="profile-stat">
            <strong>
              {profile?.date_status === "searching"
                ? "Looking"
                : profile?.date_status === "matched"
                  ? "Matched"
                  : "Friends"}
            </strong>
            <span>status</span>
          </div>
        </div>
      </div>
      <div>
        <div className="profile-name">{profile?.display_name ?? "Your name"}</div>
        {profile?.bio && <div className="profile-bio">{profile.bio}</div>}
        {profile?.interests && (
          <div style={{ fontSize: 13, color: "#0095f6", marginTop: 4 }}>{profile.interests}</div>
        )}
      </div>
      <button className="ig-edit-btn" onClick={onEdit}>
        <Edit3 size={15} />
        Edit profile
      </button>
    </div>
  );
}

function PostGrid({ userId }: { userId: string }) {
  const { data: posts, isLoading } = useUserPosts(userId);

  if (isLoading) {
    return (
      <div style={{ padding: "32px 0", textAlign: "center", color: "var(--muted-foreground)", fontSize: 13 }}>
        Loading…
      </div>
    );
  }

  if (!posts?.length) {
    return (
      <div className="empty-state">
        <Camera size={36} />
        <h3>No posts yet.</h3>
        <p>Share your prom moments with your school.</p>
      </div>
    );
  }

  return (
    <div className="post-grid" style={{ borderTop: "1px solid var(--border)", marginTop: 8 }}>
      {posts.map((p) => (
        <div className="post-thumb" key={p.id}>
          <img src={p.image_url} alt="Your post" />
        </div>
      ))}
    </div>
  );
}

// ── Edit profile sheet ────────────────────────────────────────────────────────

function EditSheet({ onClose }: { onClose: () => void }) {
  const { user, profile } = usePromBook();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(profile?.display_name ?? "");
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [interests, setInterests] = useState(profile?.interests ?? "");
  const [grade, setGrade] = useState(profile?.grade ?? "Senior");
  const [status, setStatus] = useState(profile?.date_status ?? "searching");
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(profile?.avatar_url ?? null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  useEffect(() => {
    if (profile) {
      setName(profile.display_name);
      setBio(profile.bio);
      setInterests(profile.interests);
      setGrade(profile.grade);
      setStatus(profile.date_status);
      setPreviewUrl(profile.avatar_url);
    }
  }, [profile]);

  function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const err = validatePhoto(f);
    if (err) { toast.error(err); return; }
    setPhotoFile(f);
    setPreviewUrl(URL.createObjectURL(f));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      let avatar = profile?.avatar_url ?? null;
      if (photoFile) {
        const ext = photoFile.type === "image/png" ? "png" : photoFile.type === "image/webp" ? "webp" : "jpg";
        const path = `${user.id}/avatar-${crypto.randomUUID()}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("prom-photos")
          .upload(path, photoFile, { contentType: photoFile.type });
        if (upErr) throw upErr;
        const { data: signed, error: signErr } = await supabase.storage
          .from("prom-photos")
          .createSignedUrl(path, 60 * 60 * 24 * 7);
        if (signErr) throw signErr;
        avatar = signed.signedUrl;
      }

      const { error } = await supabase
        .from("profiles")
        .update({ display_name: name, bio, interests, grade, date_status: status, avatar_url: avatar })
        .eq("id", user.id);
      if (error) throw error;

      await qc.invalidateQueries({ queryKey: ["profile"] });
      await qc.invalidateQueries({ queryKey: ["people"] });
      toast.success("Profile saved!");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <span className="sheet-title">Edit profile</span>
          <button onClick={onClose} style={{ background: "none", border: "none", padding: 4, color: "var(--muted-foreground)" }}>
            <X size={20} />
          </button>
        </div>

        <form className="sheet-body" onSubmit={(e) => void save(e)}>
          {/* Avatar */}
          <div
            style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}
          >
            <div className="profile-avatar" style={{ width: 72, height: 72, flexShrink: 0 }}>
              {previewUrl ? (
                <img src={previewUrl} alt="Avatar preview" />
              ) : (
                <UserRound size={28} color="var(--muted-foreground)" />
              )}
            </div>
            <div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  background: "var(--secondary)",
                  fontWeight: 600,
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                <Camera size={15} />
                Change photo
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="user"
                style={{ display: "none" }}
                onChange={pickPhoto}
              />
              <div style={{ fontSize: 11, color: "var(--muted-foreground)", marginTop: 4 }}>
                JPG, PNG or WebP · Max 10 MB
              </div>
            </div>
          </div>

          <label className="field">
            Full name
            <input
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your real name"
            />
          </label>
          <label className="field">
            Bio
            <textarea
              rows={3}
              maxLength={300}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What makes you, you?"
            />
          </label>
          <label className="field">
            Interests
            <input
              maxLength={200}
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              placeholder="Music, basketball, photography…"
            />
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }} className="edit-two-col">
            <label className="field">
              Class / Year
              <select value={grade} onChange={(e) => setGrade(e.target.value)}>
                {[
                  "Form 1","Form 2","Form 3","Form 4","Form 5",
                  "Grade 10","Grade 11","Grade 12",
                  "JSS 1","JSS 2","JSS 3","SS 1","SS 2","SS 3",
                  "Year 7","Year 8","Year 9","Year 10","Year 11","Year 12","Year 13",
                  "Freshman","Sophomore","Junior","Senior",
                ].map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="field">
              Prom status
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="searching">Looking for a date</option>
                <option value="matched">I have a date</option>
                <option value="not_searching">Going with friends</option>
              </select>
            </label>
          </div>

          <button
            type="submit"
            disabled={busy}
            style={{
              width: "100%",
              padding: "13px",
              borderRadius: 12,
              border: "none",
              background: "var(--primary)",
              color: "var(--primary-foreground)",
              fontWeight: 700,
              fontSize: 15,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              cursor: busy ? "default" : "pointer",
            }}
          >
            <Save size={16} />
            {busy ? "Saving…" : "Save profile"}
          </button>
        </form>
      </div>
    </div>
  );
}
