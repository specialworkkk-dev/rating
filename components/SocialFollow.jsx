// "Follow us" buttons on the rating page. Shown to every customer the same way,
// whatever they rated, and never worded around reviews or stars (Google's rules).
export default function SocialFollow({ instagramUrl, facebookUrl }) {
  if (!instagramUrl && !facebookUrl) return null;
  const link =
    "flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-white px-3 py-3 text-sm font-semibold text-ink shadow-sm ring-1 ring-stone-200 hover:bg-stone-50";
  return (
    <section className="mt-6 text-center" aria-label="Follow us">
      <p className="text-xs font-medium text-muted">Follow us</p>
      <div className="mt-2 flex gap-2">
        {instagramUrl && (
          <a href={instagramUrl} target="_blank" rel="noopener noreferrer nofollow" className={link}>
            📸 Instagram
          </a>
        )}
        {facebookUrl && (
          <a href={facebookUrl} target="_blank" rel="noopener noreferrer nofollow" className={link}>
            👍 Facebook
          </a>
        )}
      </div>
    </section>
  );
}
