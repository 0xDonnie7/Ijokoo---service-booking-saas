import { STATUS_LABELS } from "@/lib/format";

const COLOURS: Record<string, string> = {
  confirmed: "bg-brand-tint text-brand",
  completed: "bg-leaf-tint text-leaf",
  pending: "bg-amber-tint text-amber",
};

export const Status = ({ value }: { value: string }) => (
  <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${COLOURS[value] ?? "bg-ground text-soft"}`}>
    {STATUS_LABELS[value] ?? value}
  </span>
);
