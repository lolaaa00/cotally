import { CheckCircle2, Clock, Hourglass, Ban, XCircle, CircleDot } from "lucide-react";
import { STATUS_COPY, type StatusKey } from "@cotally/shared";
import { Badge } from "./ui/badge";

const map: Record<StatusKey, { variant: "default" | "success" | "warning" | "danger" | "muted"; Icon: typeof Clock }> = {
  OPEN: { variant: "default", Icon: CircleDot },
  AWAITING_ACCEPTANCE: { variant: "warning", Icon: Hourglass },
  ACCEPTED: { variant: "success", Icon: CheckCircle2 },
  FAILED_MINIMUM: { variant: "danger", Icon: XCircle },
  FAILED_ACCEPTANCE: { variant: "danger", Icon: Clock },
  CANCELLED: { variant: "muted", Icon: Ban },
};

export function StatusBadge({ status }: { status: StatusKey }) {
  const { variant, Icon } = map[status];
  return (
    <Badge variant={variant} data-status={status}>
      <Icon aria-hidden /> {STATUS_COPY[status].headline}
    </Badge>
  );
}
