/** Says which look is on while the page is still arriving, before anything is drawn, so the loading shapes are of the right look from the first moment. */
export default function LkEarly({ on }) {
  if (on == null) return null; // not known: the loading screens stay neutral
  return <script dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.lk="${on ? 1 : 0}"` }} />;
}
