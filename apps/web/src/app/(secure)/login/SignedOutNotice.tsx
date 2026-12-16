"use client";

import { useEffect } from "react";
import { announceSessionChange } from "@/lib/auth/client-session";

// All three sign-out forms redirect here after the server revokes the cookie.
export function SignedOutNotice() {
  useEffect(() => { announceSessionChange(); }, []);
  return null;
}
