export interface BroadcasterLevelRef {
  code: string;
  name: Record<string, string>;
  minCallMinutes: number;
  minActiveDays: number;
  sortOrder: number;
}

export interface BroadcasterLevelInfo {
  isBroadcaster: boolean;
  totalMinutes: number;
  activeDays: number;
  level: BroadcasterLevelRef | null;
  nextLevel: BroadcasterLevelRef | null;
  isMaxLevel: boolean;
}
