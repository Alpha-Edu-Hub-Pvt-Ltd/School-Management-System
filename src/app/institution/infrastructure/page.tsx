"use client";

import dynamic from "next/dynamic";
import React from "react";
import BrandLoader from "@/components/ui/BrandLoader";

const Page = dynamic(
  () => import("../../../../insititutional-stuct/src/app/institution/infrastructure/page"),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Infrastructure..." />,
  }
);

export default function InfrastructurePage() {
  return <Page />;
}
