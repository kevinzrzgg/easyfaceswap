// Records "Used the tool" the moment a swap starts, through the measurement kit so
// the step is stored once and not counted twice.

import { track } from "@/lib/shipsite-events";

export function noteToolUsed(tool: string): void {
  track("tool_used", { step: "used_the_tool", label: "Used the tool", tool });
}
