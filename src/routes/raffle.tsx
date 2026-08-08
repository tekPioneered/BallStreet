import { createFileRoute, Navigate } from "@tanstack/react-router";

export const Route = createFileRoute("/raffle")({
  component: Redirect,
});

function Redirect() {
  return <Navigate to="/games/raffle" />;
}
