"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { startTransition, useOptimistic, useState } from "react";
import { like, remove } from "@/app/updates/actions";
import { postedOn, plural, utcToIST } from "@/lib/format";
import type { PostRow } from "@/lib/posts";
import { ClubSwatch } from "./club";
import { Flag } from "./flag";
import { ActionForm, Submit } from "./form";

const Heart = ({ filled }: { filled?: boolean }) => (
  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
    <path d="M12 20.2C7 16.6 3.6 13.4 3.6 9.4A4.6 4.6 0 0 1 8.2 4.8c1.6 0 3 .8 3.8 2.1.8-1.3 2.2-2.1 3.8-2.1a4.6 4.6 0 0 1 4.6 4.6c0 4-3.4 7.2-8.4 10.8z" />
  </svg>
);

/** The heart fills at once and springs back from the press. If saving fails it goes back, and says why. */
function Like({ post }: { post: PostRow }) {
  const [now, setNow] = useOptimistic({ liked: post.liked, likes: post.likes }, (was, liked: boolean) => ({ liked, likes: was.likes + (liked ? 1 : -1) }));
  const [error, setError] = useState("");
  const press = () => startTransition(async () => {
    setNow(!now.liked);
    const r = await like(post.id, !now.liked).catch(() => ({ error: "Not saved. Check your connection and try again." }));
    startTransition(() => setError(r?.error ?? ""));
  });
  return (
    <>
      <button type="button" onClick={press} aria-pressed={now.liked} aria-label={`Like, ${plural(now.likes, "like")}`} className="chip group/like min-w-16 gap-2 bg-wash px-4 tabular-nums aria-pressed:bg-marker">
        <span className={`transition-[scale,rotate] duration-600 ease-spring group-active/like:scale-60 group-active/like:duration-100 ${now.liked ? "scale-110 -rotate-8" : ""}`}><Heart filled={now.liked} /></span>{now.likes || "Like"}
      </button>
      <span role="status" className="text-[.9375rem] font-semibold text-alert empty:hidden">{error}</span>
    </>
  );
}

/** One club update. Works for everyone: what a person may do comes with the post. */
export function PostCard({ post }: { post: PostRow }) {
  const { club, author } = post, path = usePathname(), alone = path === `/updates/${post.id}`, Name = path.startsWith("/updates") ? "h2" : "h3"; // no heading stands between it and the title there
  return (
    <article className="card flex flex-col p-2.5">
      <header className="relative flex items-center gap-3 px-2 pt-1.5">
        <ClubSwatch club={club} size={44} />
        <div className="min-w-0 flex-1">
          <Name className="truncate text-[1.1875rem]/[1.2]! tracking-[-.012em]!"><Link href={`/clubs/${club.slug}`} className="after:absolute after:inset-0">{club.name}</Link></Name>
          <p className="hint">{author && `${author.name}, `}<Link href={`/updates/${post.id}`} className="relative -my-3 inline-block py-3 hover:underline">{postedOn(utcToIST(post.created_at))}</Link></p>
        </div>
      </header>
      {/* A short update without a photo is set large, like a sign. */}
      <p className={`px-2 whitespace-pre-line wrap-anywhere ${post.photo || post.body.length > 140 ? "py-3" : "display pt-4 pb-5 text-[1.375rem]/7 font-semibold tracking-[-.02em]"}`}>{post.body}</p>
      {post.photo && (
        // eslint-disable-next-line @next/next/no-img-element -- already resized when it was stored
        <img src={`/api/photos/${post.photo}`} alt={post.photo_alt} width={post.photo_w!} height={post.photo_h!} loading="lazy" className="h-auto w-full rounded-inner bg-wash [corner-shape:squircle]" />
      )}
      <footer className="flex flex-wrap items-center gap-x-3 px-1 pt-2.5 pb-0.5">
        {author ? <Like post={post} /> : post.likes > 0 && <span className="flex min-h-11 items-center gap-2 px-1.5 font-semibold"><Heart />{plural(post.likes, "like")}</span>}
        {post.removable ? (
          <ActionForm action={remove} quiet className="ml-auto">
            <input type="hidden" name="id" value={post.id} />{alone && <input type="hidden" name="club" value={club.slug} />}
            <Submit className="btn-small bg-transparent text-soft hover:bg-wash hover:text-alert" confirm="Remove this update and its photo? It cannot be brought back.">Remove</Submit>
          </ActionForm>
        ) : author && <div className="ml-auto pr-2 has-[[open]]:w-full has-[[open]]:px-1 has-[[open]]:pb-1.5"><Flag kind="post" id={post.id} /></div>}
      </footer>
    </article>
  );
}
