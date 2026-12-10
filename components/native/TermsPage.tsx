import type { NativeRouteProps } from "@/components/native/registry";
import { PolicyPage } from "@/components/native/face-swap/PolicyPage";

export default function TermsPage(props: NativeRouteProps) {
  return <PolicyPage {...props} kind="terms" />;
}
