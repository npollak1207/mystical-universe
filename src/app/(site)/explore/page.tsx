import type { Metadata } from "next";
import { EditorialHome } from "@/app/(site)/page";

export const metadata: Metadata = {
  title: "Explore",
  description: "Reviews, features, trending stories, and collections from The Mystical Universe.",
};

export default function ExplorePage() {
  return <EditorialHome />;
}
