/**
 * Every row of the app, as the server reads it and as the device keeps it for
 * offline use (Execution Context §6). Well under 1 MB.
 */
import type { ChangeType } from "./phase-rules";

export type PhaseData = {
  id: string;
  name: string;
  startDate: string;
  endDate: string | null;
  createdAt: string;
};

export type SessionData = {
  id: string;
  phaseId: string;
  name: string;
  color: number;
  position: number;
  activeFrom: string;
  activeTo: string | null;
  createdAt: string;
};

export type CheckData = {
  id: string;
  sessionId: string;
  day: string;
  /** `YYYY-MM-DD HH:MM:SS`; null if unknown */
  doneAt: string | null;
};

export type ChangeData = {
  id: string;
  phaseId: string;
  type: ChangeType;
  effectiveDay: string;
  oldName: string | null;
  newName: string | null;
  createdAt: string;
};

export type AppData = {
  phases: PhaseData[];
  sessions: SessionData[];
  checks: CheckData[];
  changes: ChangeData[];
};
