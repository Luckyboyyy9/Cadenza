import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/login", "/offline"],
        disallow: [
          "/api/",
          "/auth/",
          "/onboarding",
          "/plan",
          "/progress",
          "/profile",
          "/today",
        ],
      },
    ],
  };
}
