export const eventId = "00000000-0000-4000-8000-000000000002";

export function winningCandidateIds(
  candidates: Array<{ id: string }>,
  tally: Record<string, number>,
) {
  const maxVotes = candidates.reduce(
    (max, candidate) => Math.max(max, tally[candidate.id] ?? 0),
    0,
  );
  return maxVotes === 0
    ? []
    : candidates
        .filter((candidate) => (tally[candidate.id] ?? 0) === maxVotes)
        .map((candidate) => candidate.id);
}

export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} — PromBook` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — PromBook` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}

export function syntheticEmail(name: string, cls: string): string {
  const slug = (name + cls)
    .toLowerCase()
    .replace(/\s+/g, ".")
    .replace(/[^a-z0-9.]/g, "");
  return `${slug}@prombook.online`;
}

export function validatePhoto(file: Pick<File, "size" | "type">) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return "Choose a JPG, PNG, or WebP photo.";
  if (file.size > 10 * 1024 * 1024) return "Your photo must be 10 MB or under.";
  return null;
}

export function isActiveStory(createdAt: string, now = Date.now()) {
  return now - new Date(createdAt).getTime() < 24 * 60 * 60 * 1000;
}

export function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(dateStr).toLocaleDateString();
}
