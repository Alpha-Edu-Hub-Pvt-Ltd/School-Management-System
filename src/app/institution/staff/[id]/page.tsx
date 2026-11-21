"use client";

import dynamic from "next/dynamic";
import React from "react";
import BrandLoader from "@/components/ui/BrandLoader";

const Page = dynamic(
  () => import("../../../../../insititutional-stuct/src/app/institution/staff/[id]/page"),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Staff Details..." />,
  }
);

export default function StaffDetailsPage() {
  return <Page />;
}
