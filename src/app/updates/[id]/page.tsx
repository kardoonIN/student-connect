import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Sculpture } from "@/components/club";
import { PostCard } from "@/components/post";
import { getViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { studio } from "@/lib/posters";
import { postById } from "@/lib/posts";

const load = cache(async (id: number) => (Number.isInteger(id) && postById(getDb(), await getViewer(), id)) || notFound());

export async function generateMetadata({ params }: PageProps<"/updates/[id]">): Promise<Metadata> {
  const p = await load(Number((await params).id));
  return { title: `Update from ${p.club.name}`, description: p.body.slice(0, 160) };
}

/** One update, standing in front of its club's stage. */
export default async function Update({ params }: PageProps<"/updates/[id]">) {
  const p = await load(Number((await params).id));
  return (
    <div className="gutter pt-2 pb-16 md:pt-8"><div className="mx-auto max-w-xl">
      <h1 className="sr-only">Update from {p.club.name}</h1>
      <div className="relative mx-3 grid h-64 place-items-center overflow-hidden rounded-t-[2rem] pb-14 md:mx-8 md:h-80" style={studio(p.club.palette)}>
        <Sculpture club={p.club} eager className="h-48 w-auto md:h-64" sizes="18rem" />
      </div>
      <div className="relative -mt-14 drop-shadow-xl"><PostCard post={p} /></div>
      <p className="mt-6 text-center"><Link className="btn btn-line" href={`/clubs/${p.club.slug}`}>See {p.club.name}</Link></p>
    </div></div>
  );
}
