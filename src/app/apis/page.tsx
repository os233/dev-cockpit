import type { Metadata } from "next";
import { ApisClient } from "@/components/apis/apis-client";

export const metadata: Metadata = {
  title: "API 台账",
};

export default function ApisPage() {
  return <ApisClient />;
}
