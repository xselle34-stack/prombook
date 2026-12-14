import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { User } from "@supabase/supabase-js";
import { Toaster } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];

type AppContext = {
  user: User | null;
  profile: Profile | null;
  ready: boolean;
  /** Returns true if signed in; shows sign-in gate if not. */
  requireUser: () => boolean;
  /** Opens the sign-in gate dialog directly. */
  openGate: () => void;
};

const Context = createContext<AppContext>({
  user: null,
  profile: null,
  ready: false,
  requireUser: () => false,
  openGate: () => {},
});

export const usePromBook = () => useContext(Context);

export function PromBookProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [gate, setGate] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    let mounted = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) {
        setUser(session?.user ?? null);
        setReady(true);
        if (event === "SIGNED_OUT") {
          queryClient.clear();
        } else if (event !== "INITIAL_SESSION") {
          void queryClient.invalidateQueries();
        }
      }
    });
    void supabase.auth.getUser().then(({ data }) => {
      if (mounted) {
        setUser(data.user);
        setReady(true);
      }
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const requireUser = useCallback(() => {
    if (user) return true;
    setGate(true);
    return false;
  }, [user]);

  const openGate = useCallback(() => setGate(true), []);

  return (
    <Context.Provider
      value={{
        user,
        profile: profile ?? null,
        ready,
        requireUser,
        openGate,
      }}
    >
      {children}
      <Toaster position="top-center" richColors />

      {/* Sign-in gate */}
      <Dialog open={gate} onOpenChange={setGate}>
        <DialogContent className="max-w-xs mx-4">
          <DialogTitle>Your night starts here</DialogTitle>
          <DialogDescription>
            Sign in to share moments, vote for prom royalty, and connect with your school.
          </DialogDescription>
          <Button asChild onClick={() => setGate(false)}>
            <Link to="/auth">Join / Sign in →</Link>
          </Button>
        </DialogContent>
      </Dialog>
    </Context.Provider>
  );
}
