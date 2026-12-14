import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useState, useRef, useEffect, useCallback } from "react";
import { X, RotateCcw, Upload, Zap, ZapOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePromBook } from "@/components/prombook-context";
import { validatePhoto } from "@/lib/prombook";
import { useQueryClient } from "@tanstack/react-query";

type SearchParams = { mode?: "story" | "post" };

export const Route = createFileRoute("/camera")({
  component: CameraScreen,
  validateSearch: (s): SearchParams => ({
    mode: (s["mode"] as "story" | "post") ?? "post",
  }),
});

function CameraScreen() {
  const navigate = useNavigate();
  const { mode = "post" } = useSearch({ from: "/camera" });
  const { user, requireUser } = usePromBook();
  const qc = useQueryClient();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [snapshot, setSnapshot] = useState<string | null>(null); // data URL
  const [snapshotBlob, setSnapshotBlob] = useState<Blob | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [flashOn, setFlashOn] = useState(false);
  const [cameraError, setCameraError] = useState(false);

  // Start camera
  const startCamera = useCallback(
    async (facing: "environment" | "user") => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 1280 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraError(false);
      } catch {
        setCameraError(true);
      }
    },
    [],
  );

  useEffect(() => {
    void startCamera(facingMode);
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [facingMode, startCamera]);

  function snap() {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const size = Math.min(video.videoWidth, video.videoHeight);
    const offsetX = (video.videoWidth - size) / 2;
    const offsetY = (video.videoHeight - size) / 2;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, offsetX, offsetY, size, size, 0, 0, size, size);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setSnapshotBlob(blob);
        setSnapshot(canvas.toDataURL("image/jpeg", 0.9));
        // stop camera to save battery
        streamRef.current?.getTracks().forEach((t) => t.stop());
      },
      "image/jpeg",
      0.9,
    );
  }

  function retake() {
    setSnapshot(null);
    setSnapshotBlob(null);
    void startCamera(facingMode);
  }

  function pickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const err = validatePhoto(f);
    if (err) { toast.error(err); return; }
    setSnapshotBlob(f);
    const url = URL.createObjectURL(f);
    setSnapshot(url);
  }

  async function share(kind: "post" | "story") {
    if (!requireUser() || !user || !snapshotBlob) return;
    setBusy(true);
    try {
      const ext = snapshotBlob.type === "image/png" ? "png" : "jpg";
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("prom-photos")
        .upload(path, snapshotBlob, { contentType: snapshotBlob.type });
      if (upErr) throw upErr;

      const { error: insertErr } = await supabase.from("posts").insert({
        user_id: user.id,
        image_path: path,
        caption: caption.trim(),
        kind,
      });
      if (insertErr) {
        await supabase.storage.from("prom-photos").remove([path]);
        throw insertErr;
      }

      await qc.invalidateQueries({ queryKey: ["posts"] });
      toast.success(kind === "story" ? "Story shared!" : "Moment posted!");
      void navigate({ to: "/" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not share. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="camera-screen">
      <canvas ref={canvasRef} style={{ display: "none" }} />

      {!snapshot ? (
        /* ── Live viewfinder ── */
        <>
          <div className="camera-viewfinder">
            {cameraError ? (
              /* Fallback: file picker */
              <div
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 16,
                  color: "white",
                  padding: 32,
                  textAlign: "center",
                }}
              >
                <Upload size={48} />
                <p style={{ fontSize: 15 }}>Camera unavailable. Pick a photo instead.</p>
                <label
                  style={{
                    padding: "12px 24px",
                    background: "white",
                    color: "#111",
                    borderRadius: 10,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Choose photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    onChange={pickFile}
                  />
                </label>
              </div>
            ) : (
              <video ref={videoRef} autoPlay playsInline muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            )}
          </div>

          {/* Top bar */}
          <div className="camera-top-bar">
            <button
              className="camera-ctrl-btn"
              onClick={() => void navigate({ to: "/" })}
              aria-label="Close"
            >
              <X size={22} />
            </button>
            <span style={{ color: "white", fontWeight: 700, fontSize: 16 }}>
              {mode === "story" ? "Add Story" : "New Post"}
            </span>
            <button
              className="camera-ctrl-btn"
              onClick={() => setFlashOn((f) => !f)}
              aria-label="Toggle flash"
            >
              {flashOn ? <Zap size={20} /> : <ZapOff size={20} />}
            </button>
          </div>

          <div className="camera-modes">
            <button
              className={`camera-mode ${mode === "story" ? "active" : ""}`}
              onClick={() => void navigate({ to: "/camera", search: { mode: "story" } })}
            >
              Story
            </button>
            <button
              className={`camera-mode ${mode === "post" ? "active" : ""}`}
              onClick={() => void navigate({ to: "/camera", search: { mode: "post" } })}
            >
              Post
            </button>
          </div>
          <div className="camera-controls">
            <label className="camera-ctrl-btn" style={{ cursor: "pointer" }} aria-label="Pick from gallery">
              <Upload size={22} />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: "none" }}
                onChange={pickFile}
              />
            </label>

            <button className="camera-snap-btn" onClick={snap} aria-label="Take photo" />

            <button
              className="camera-ctrl-btn"
              onClick={() => setFacingMode((f) => (f === "environment" ? "user" : "environment"))}
              aria-label="Flip camera"
            >
              <RotateCcw size={22} />
            </button>
          </div>
        </>
      ) : (
        /* ── Preview ── */
        <>
          <div className="camera-viewfinder">
            <img src={snapshot} className="camera-preview-img" alt="Preview" />
          </div>

          {/* Top bar */}
          <div className="camera-top-bar">
            <button
              className="camera-ctrl-btn"
              onClick={retake}
              aria-label="Retake"
            >
              <RotateCcw size={22} />
            </button>
            <span style={{ color: "white", fontWeight: 700, fontSize: 16 }}>Preview</span>
            <button
              className="camera-ctrl-btn"
              onClick={() => void navigate({ to: "/" })}
              aria-label="Discard"
            >
              <X size={22} />
            </button>
          </div>

          {/* Action bar */}
          <div className="camera-action-bar">
            <textarea
              className="camera-caption-input"
              rows={2}
              maxLength={500}
              placeholder="Add a caption…"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
            <div className="camera-share-row">
              <button
                className="camera-share-btn story"
                disabled={busy}
                onClick={() => void share("story")}
              >
                {busy ? "Sharing…" : "Add to Story"}
              </button>
              <button
                className="camera-share-btn post"
                disabled={busy}
                onClick={() => void share("post")}
              >
                {busy ? "Posting…" : "Post to Feed"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
