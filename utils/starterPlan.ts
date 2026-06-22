export type StarterPlanInfo = {
  name: string;
  price: number;
  time: number;
  isFree: boolean;
};

export function hasAccountAccessFromVerify(data: {
  accountActivated?: boolean;
  starterPlanAssigned?: boolean;
  needsActivation?: boolean;
}): boolean {
  return !!(data.accountActivated || data.starterPlanAssigned);
}

export function getPlatformPath(type: string, role?: string | null): string {
  if (type === "workshop") return "/dashboard-workshop";
  if (type === "user") {
    if (role === "admin") return "/dashboard-admin";
    return "/dashboard-seller";
  }
  return "/";
}
