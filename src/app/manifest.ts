import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "داومين | Dawamin Workforce",
    short_name: "داومين",
    description: "منصة إدارة الحضور والمناوبات والرواتب — Workforce Attendance & Payroll SaaS",
    start_url: "/app/staff",
    display: "standalone",
    background_color: "#F8FAFC",
    theme_color: "#0F172A",
    icons: [
      {
        src: "/icons/logo.jpg",
        sizes: "1024x1024",
        type: "image/jpeg",
        purpose: "any",
      },
    ],
  };
}
