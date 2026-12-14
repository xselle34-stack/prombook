import { Link } from "@tanstack/react-router";
import { UserRound, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
export function AccountGate({ title = "A little connection starts here." }: { title?: string }) {
  return (
    <div className="panel empty-state">
      <UserRound size={34} />
      <h3>{title}</h3>
      <p>Sign in to your PromBook account to join your school community.</p>
      <Button asChild>
        <Link to="/auth">
          Join / Sign in <ArrowRight />
        </Link>
      </Button>
    </div>
  );
}
