"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/lib/store";
import { WhenReady, firstUnready, pickSports, teamsPath } from "@/components/onboarding";

/** /onboarding/teams — на шаг первой дисциплины, где ещё ничего не выбрано (или просто первой) */
function Redirect() {
  const { profile } = useApp();
  const router = useRouter();
  useEffect(() => {
    const first = pickSports(profile)[0];
    router.replace(firstUnready(profile) ?? (first ? teamsPath(first.id) : "/onboarding/sports"));
  }, [profile, router]);
  return <main className="screen" />;
}

export default function Page() {
  return (
    <WhenReady>
      <Redirect />
    </WhenReady>
  );
}
