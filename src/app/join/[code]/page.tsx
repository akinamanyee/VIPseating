"use client";

import { useParams } from "next/navigation";
import App from "../../../App";

export default function JoinPage() {
  const params = useParams<{ code: string }>();
  const code = typeof params.code === "string" ? params.code : "";
  return <App joinCode={code} />;
}
