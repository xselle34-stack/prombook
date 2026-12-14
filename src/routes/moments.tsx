import { createFileRoute, redirect } from "@tanstack/react-router";

// Moments now lives on the home feed. Redirect existing links.
export const Route = createFileRoute("/moments")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
  component: () => null,
});
