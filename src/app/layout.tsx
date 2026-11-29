import type { Metadata } from "next";
import { BackendFetchInterceptor } from "@/components/network/backend-fetch-interceptor";
import "./globals.css";

export const metadata: Metadata = {
  title: "Workforce Attendance",
  description: "Attendance, review, and work history for a construction site.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <BackendFetchInterceptor />
        {children}
      </body>
    </html>
  );
}
