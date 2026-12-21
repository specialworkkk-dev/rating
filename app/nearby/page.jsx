import NearbyApp from "@/components/NearbyApp";

// The list is loaded by the app from /api/nearby (shared and cached for a minute), so this page needs no database.
export default function NearbyPage() {
  return <NearbyApp />;
}
