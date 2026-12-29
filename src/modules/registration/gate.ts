import { eventPhase } from "@/modules/events/timing";

export type RegistrationBlockReason = "event_ended" | "registration_closed" | "deadline_passed" | "legal_pages_required";

export interface RegistrationGateInput {
  registrationOpen: boolean | null;
  startsAt: string | null;
  endsAt: string | null;
  deadline: string | null;
  legalReady: boolean;
}

export function registrationBlockReason(input: RegistrationGateInput, now = Date.now()): RegistrationBlockReason | null {
  if (input.startsAt && eventPhase(now, input.startsAt, input.endsAt) === "after") return "event_ended";
  if (input.registrationOpen !== true) return "registration_closed";
  if (input.deadline && now > new Date(input.deadline).getTime()) return "deadline_passed";
  if (!input.legalReady) return "legal_pages_required";
  return null;
}
