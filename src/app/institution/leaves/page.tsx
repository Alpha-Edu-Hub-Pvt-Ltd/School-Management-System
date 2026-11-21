"use client";

import dynamic from "next/dynamic";
import React from "react";
import BrandLoader from "@/components/ui/BrandLoader";

const Page = dynamic(
  () => import("../../../../insititutional-stuct/src/app/institution/leaves/page"),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Leaves..." />,
  }
);

export default function LeavesPage() {
  return <Page />;
}
