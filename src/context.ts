import { createContext, useContext } from "react";
import type { Snapshot, Member, Entry, Kind, Input } from "./types";
export interface EditorSeed {
  kind: Kind;
  row?: Entry;
  seed?: Partial<Input>;
}
export interface Hub {
  data: Snapshot;
  me: Member;
  online: boolean;
  sync: string;
  reload: () => Promise<void>;
  run: (fn: () => Promise<unknown>) => Promise<boolean>;
  edit: (e: EditorSeed) => void;
  message: (s: string) => void;
  logout: () => Promise<void>;
}
export const HubContext = createContext<Hub | null>(null);
export const useHub = () => useContext(HubContext)!;
export const readable = (err: unknown) =>
  err && typeof err === "object" && "message" in err
    ? String(err.message)
    : String(err);
