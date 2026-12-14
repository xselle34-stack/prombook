import { createFileRoute, redirect } from "@tanstack/react-router";

// Prom info page redirects to discover.
export const Route = createFileRoute("/prom")({
  beforeLoad: () => {
    throw redirect({ to: "/discover", replace: true });
  },
  component: () => null,
});
