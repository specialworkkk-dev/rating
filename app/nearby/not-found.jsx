import NbNotFound from "@/components/NbNotFound";

// Static on purpose: see NbNotFound. (Reading the visitor's cookie here would stop /nearby from being prebuilt.)
export default function NearbyNotFound() {
  return <NbNotFound />;
}
