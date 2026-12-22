import NearbyApp from "@/components/NearbyApp";

// The list is loaded by the app from /api/nearby (shared, cached on the server and at the edge), so this page needs no database.
// The one-line script starts that request the moment the page arrives, while the app's code is still downloading:
// the list is usually there before the app is ready to show it.
const EARLY = `window.__nbEarly=fetch("/api/nearby").then(function(r){return r.ok?r.json():null}).catch(function(){return null})`;

export default function NearbyPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: EARLY }} />
      <NearbyApp />
    </>
  );
}
