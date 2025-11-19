// Role type definition when enums are not available
export type Role = "ADMIN" | "SELLER" | "CUSTOMER";

export const RoleEnum = {
  ADMIN: "ADMIN" as Role,
  SELLER: "SELLER" as Role,
  CUSTOMER: "CUSTOMER" as Role,
};

