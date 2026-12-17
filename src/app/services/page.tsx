import type { Metadata } from "next";
import { ServicesClient } from "@/components/services/services-client";

export const metadata: Metadata = {
  title: "服务探活",
};

export default function ServicesPage() {
  return <ServicesClient />;
}
