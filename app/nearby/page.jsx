import NearbyHome from "@/components/NearbyHome";

// English. Hindi and Gujarati are separate prebuilt pages (app/nearby/l/[lang]); next.config.mjs sends a visitor to theirs by the language
// they chose (or their phone's), so every language is served as fast as this one.
export const revalidate = 30;

export default function NearbyPage() {
  return <NearbyHome lang="en" />;
}
