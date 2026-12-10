import type { NativeRouteProps } from "@/components/native/registry";
import { PolicyPage } from "@/components/native/face-swap/PolicyPage";

export default function CookiesPage(props: NativeRouteProps) {
  return <PolicyPage {...props} kind="cookies" />;
}
