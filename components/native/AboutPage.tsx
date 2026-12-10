import type { NativeRouteProps } from "@/components/native/registry";
import { PolicyPage } from "@/components/native/face-swap/PolicyPage";

/** About: the story first, then the method as a plain sequence from the page's own copy. */
export default function AboutPage(props: NativeRouteProps) {
  return <PolicyPage {...props} kind="about" />;
}
