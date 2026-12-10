import { Metadata } from "next";
import * as React from "react";

export const metadata: Metadata = {
  title: "Styleguide | Cadenza",
  robots: {
    index: false,
    follow: false,
  },
};

export default function StyleguideLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
