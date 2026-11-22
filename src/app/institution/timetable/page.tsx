"use client";

import dynamic from "next/dynamic";
import React from "react";
import BrandLoader from "@/components/ui/BrandLoader";

const Page = dynamic(
  () => import("../../../../insititutional-stuct/src/app/institution/timetable/page"),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Timetable..." />,
  }
);

export default function TimetablePage() {
  return <Page />;
}
