import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePromBook } from "@/components/prombook-context";
import { isActiveStory, eventId } from "./prombook";

// ── Posts (feed + stories) ───────────────────────────────────────────────────

export type PostWithMeta = {
  id: string;
  user_id: string;
  image_path: string;
  caption: string;
  kind: string;
  created_at: string;
  image_url: string;
  likes_count: number;
  comments_count: number;
  liked: boolean;
  profiles: { display_name: string; avatar_url: string | null } | null;
};

export function usePosts() {
  const { user } = usePromBook();
  return useQuery({
    queryKey: ["posts", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<PostWithMeta[]> => {
      const { data, error } = await supabase
        .from("posts")
        .select("*, profiles(display_name,avatar_url)")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;

      const rows = (data ?? []).filter(
        (p) => p.kind !== "story" || isActiveStory(p.created_at),
      );

      return Promise.all(
        rows.map(async (p) => {
          const { data: signed, error: signError } = await supabase.storage
            .from("prom-photos")
            .createSignedUrl(p.image_path, 3600);
          if (signError) throw signError;

          // likes
          const { count: likes } = await supabase
            .from("post_likes")
            .select("*", { count: "exact", head: true })
            .eq("post_id", p.id);

          // did current user like?
          let liked = false;
          if (user) {
            const { count } = await supabase
              .from("post_likes")
              .select("*", { count: "exact", head: true })
              .eq("post_id", p.id)
              .eq("user_id", user.id);
            liked = (count ?? 0) > 0;
          }

          // comments count
          const { count: comments } = await supabase
            .from("post_comments")
            .select("*", { count: "exact", head: true })
            .eq("post_id", p.id);

          return {
            ...p,
            image_url: signed?.signedUrl ?? "",
            likes_count: likes ?? 0,
            comments_count: comments ?? 0,
            liked,
            profiles: p.profiles as { display_name: string; avatar_url: string | null } | null,
          };
        }),
      );
    },
  });
}

export function useToggleLike(postId: string) {
  const qc = useQueryClient();
  const { user } = usePromBook();
  return useMutation({
    mutationFn: async (currentlyLiked: boolean) => {
      if (!user) return;
      if (currentlyLiked) {
        await supabase.from("post_likes").delete().eq("post_id", postId).eq("user_id", user.id);
      } else {
        await supabase.from("post_likes").insert({ post_id: postId, user_id: user.id });
      }
    },
    onMutate: async (currentlyLiked) => {
      await qc.cancelQueries({ queryKey: ["posts"] });
      const prev = qc.getQueryData<PostWithMeta[]>(["posts", user?.id]);
      qc.setQueryData<PostWithMeta[]>(["posts", user?.id], (old) =>
        old?.map((p) =>
          p.id === postId
            ? {
                ...p,
                liked: !currentlyLiked,
                likes_count: p.likes_count + (currentlyLiked ? -1 : 1),
              }
            : p,
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["posts", user?.id], ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["posts"] }),
  });
}

// ── Comments ─────────────────────────────────────────────────────────────────

export type Comment = {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  profiles: { display_name: string; avatar_url: string | null } | null;
};

export function useComments(postId: string | null) {
  return useQuery({
    queryKey: ["comments", postId],
    enabled: !!postId,
    queryFn: async (): Promise<Comment[]> => {
      const { data, error } = await supabase
        .from("post_comments")
        .select("*, profiles(display_name,avatar_url)")
        .eq("post_id", postId!)
        .order("created_at", { ascending: true })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as Comment[];
    },
  });
}

// ── People ────────────────────────────────────────────────────────────────────

export function usePeople(search = "") {
  const { user } = usePromBook();
  return useQuery({
    queryKey: ["people", user?.id, search],
    enabled: !!user,
    queryFn: async () => {
      let q = supabase
        .from("profiles")
        .select("*")
        .eq("visibility", "school")
        .neq("id", user!.id)
        .limit(100);
      if (search) q = q.ilike("display_name", `%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useUserProfile(userId: string | null) {
  return useQuery({
    queryKey: ["user-profile", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId!)
        .single();
      if (error) throw error;
      return data;
    },
  });
}

export function useUserPosts(userId: string | null) {
  return useQuery({
    queryKey: ["user-posts", userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("posts")
        .select("id,image_path,kind,created_at")
        .eq("user_id", userId!)
        .eq("kind", "post")
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return Promise.all(
        (data ?? []).map(async (p) => {
          const { data: signed } = await supabase.storage
            .from("prom-photos")
            .createSignedUrl(p.image_path, 3600);
          return { ...p, image_url: signed?.signedUrl ?? "" };
        }),
      );
    },
  });
}

// ── Date Requests ─────────────────────────────────────────────────────────────

export function useRequests() {
  const { user } = usePromBook();
  return useQuery({
    queryKey: ["requests", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("date_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ── Conversations / DMs ───────────────────────────────────────────────────────

export type Conversation = {
  id: string;        // request_id used as thread ID
  other_id: string;
  other_name: string;
  other_avatar: string | null;
  last_body: string;
  last_at: string;
  unread: boolean;
};

export function useConversations() {
  const { user } = usePromBook();
  return useQuery({
    queryKey: ["conversations", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Conversation[]> => {
      // Load accepted requests + profiles together
      const { data: reqs, error } = await supabase
        .from("date_requests")
        .select("*, sender:profiles!date_requests_sender_id_fkey(id,display_name,avatar_url), recipient:profiles!date_requests_recipient_id_fkey(id,display_name,avatar_url)")
        .eq("status", "accepted")
        .order("created_at", { ascending: false });
      if (error) throw error;

      return Promise.all(
        (reqs ?? []).map(async (r) => {
          const other =
            r.sender_id === user!.id
              ? (r.recipient as { id: string; display_name: string; avatar_url: string | null })
              : (r.sender as { id: string; display_name: string; avatar_url: string | null });

          // Last message
          const { data: msgs } = await supabase
            .from("messages")
            .select("body,created_at")
            .eq("request_id", r.id)
            .order("created_at", { ascending: false })
            .limit(1);

          const last = msgs?.[0];
          return {
            id: r.id,
            other_id: other?.id ?? "",
            other_name: other?.display_name ?? "Student",
            other_avatar: other?.avatar_url ?? null,
            last_body: last?.body ?? "Start a conversation…",
            last_at: last?.created_at ?? r.created_at,
            unread: false,
          };
        }),
      );
    },
  });
}

export type DmMessage = {
  id: string;
  request_id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export function useDmMessages(requestId: string | null) {
  return useQuery({
    queryKey: ["dm-messages", requestId],
    enabled: !!requestId,
    queryFn: async (): Promise<DmMessage[]> => {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .eq("request_id", requestId!)
        .order("created_at", { ascending: true })
        .limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });
}

// ── Candidates + Votes ────────────────────────────────────────────────────────

export type Candidate = {
  id: string;
  event_id: string;
  category: string;
  display_name: string;
  portrait_index: number;
  avatar_url: string | null;
};

export type PromEvent = {
  id: string;
  title: string;
  voting_starts_at: string | null;
  voting_closes_at: string;
};

export type PromNomination = {
  id: string;
  nominee_name: string;
  category: string;
  reason: string;
  status: string;
  submitted_by: string;
  created_at: string;
};

export function usePromEvent() {
  return useQuery({
    queryKey: ["prom-event", eventId],
    queryFn: async (): Promise<PromEvent | null> => {
      const { data, error } = await supabase
        .from("prom_events")
        .select("id, title, voting_starts_at, voting_closes_at")
        .eq("id", eventId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: 30_000,
  });
}

export function useCandidates() {
  return useQuery({
    queryKey: ["candidates", eventId],
    queryFn: async (): Promise<Candidate[]> => {
      const { data, error } = await supabase
        .from("candidates")
        .select("*")
        .eq("event_id", eventId)
        .order("display_name");
      if (error) throw error;
      return Promise.all(
        (data ?? []).map(async (candidate) => {
          const path = candidate.avatar_url;
          if (!path || /^https?:\/\//i.test(path)) return candidate;
          const { data: signed, error: signError } = await supabase.storage
            .from("prom-photos")
            .createSignedUrl(path, 3600);
          if (signError) throw signError;
          return { ...candidate, avatar_url: signed.signedUrl };
        }),
      );
    },
  });
}

export function useMyNominations() {
  const { user } = usePromBook();
  return useQuery({
    queryKey: ["my-nominations", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<PromNomination[]> => {
      const { data, error } = await supabase
        .from("prom_nominations")
        .select(
          "id, nominee_name, category, reason, status, submitted_by, created_at",
        )
        .eq("submitted_by", user!.id)
        .eq("event_id", eventId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useNominations() {
  return useQuery({
    queryKey: ["nominations", eventId],
    queryFn: async (): Promise<PromNomination[]> => {
      const { data, error } = await supabase
        .from("prom_nominations")
        .select(
          "id, nominee_name, category, reason, status, submitted_by, created_at",
        )
        .eq("event_id", eventId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useMyVotes() {
  const { user } = usePromBook();
  return useQuery({
    queryKey: ["my-votes", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("votes")
        .select("*")
        .eq("event_id", eventId);
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useVoteTally(enabled = true) {
  return useQuery({
    queryKey: ["vote-tally", eventId],
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_prom_vote_results", {
        p_event_id: eventId,
      });
      if (error) throw error;
      const tally: Record<string, number> = {};
      for (const result of data ?? []) {
        tally[result.candidate_id] = result.vote_count;
      }
      return tally;
    },
  });
}
