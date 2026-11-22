"use client";

import dynamic from "next/dynamic";
import React from "react";
import BrandLoader from "@/components/ui/BrandLoader";

const Page = dynamic(
  () => import("../../../../../insititutional-stuct/src/app/institution/students/[id]/page"),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Students Details..." />,
  }
);

export default function StudentsDetailsPage() {
  return <Page />;
}
