import { createFileRoute } from "@tanstack/react-router";
import { ThriftMarketplace } from "@/components/ThriftMarketplace";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Thrift — Find your next favourite" },
      { name: "description", content: "Discover one-off pre-loved clothing, shoes, and accessories on Thrift. Find a favourite, make an offer, and give good clothes another chapter." },
      { property: "og:title", content: "Thrift — Find your next favourite" },
      { property: "og:description", content: "One-off pre-loved style, from real wardrobes to yours." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ThriftMarketplace,
});
