import type { ReactNode } from "react";

/** Text that reads left to right on an Arabic page too, such as the contact address. */
export function leftToRight(chunks: ReactNode): ReactNode {
  return <bdi dir="ltr">{chunks}</bdi>;
}
