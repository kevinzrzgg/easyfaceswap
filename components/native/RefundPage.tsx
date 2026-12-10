import type { NativeRouteProps } from "@/components/native/registry";
import { PolicyPage } from "@/components/native/face-swap/PolicyPage";

export default function RefundPage(props: NativeRouteProps) {
  return <PolicyPage {...props} kind="refund" />;
}
