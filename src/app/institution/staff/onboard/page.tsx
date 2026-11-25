"use client";

import dynamic from "next/dynamic";
import React from "react";
import BrandLoader from "@/components/ui/BrandLoader";

const Page = dynamic(
  () => import("../../../../../insititutional-stuct/src/app/institution/staff/onboard/page"),
  {
    ssr: false,
    loading: () => <BrandLoader message="Loading Faculty Onboarding Studio..." />,
  }
);

export default function FacultyOnboardPage() {
  return <Page />;
}
