import type { NativeRouteProps } from "@/components/native/registry";
import { PolicyPage } from "@/components/native/face-swap/PolicyPage";

export default function PrivacyPage(props: NativeRouteProps) {
  return <PolicyPage {...props} kind="privacy" />;
}
