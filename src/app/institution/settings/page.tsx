"use client";

import dynamic from "next/dynamic";
import React from "react";
import BrandLoader from "@/components/ui/BrandLoader";

const Page = dynamic(
  () => import("../../../../insititutional-stuct/src/app/institution/settings/page"),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Settings..." />,
  }
);

export default function SettingsPage() {
  return <Page />;
}
