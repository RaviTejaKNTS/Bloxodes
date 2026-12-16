"use client";

import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { chartTabsListClass, chartTabsTriggerClass } from "./stats-chart-styles";

/** The session chart and its placeholder share these tabs, so the card keeps its height while the chart loads. */
export function SessionPeriodTabs({ days, onDaysChange }: { days: string; onDaysChange?: (days: string) => void }) {
  return (
    <Tabs value={days} onValueChange={onDaysChange} className="mb-3">
      <TabsList aria-label="Session length period" className={chartTabsListClass}>
        {["7", "30", "90"].map(value => (
          <TabsTrigger key={value} value={value} className={chartTabsTriggerClass}>{value}D</TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
