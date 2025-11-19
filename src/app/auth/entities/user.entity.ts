import { Role } from "@prisma/client";

export class UserEntity {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;

  constructor(partial: Partial<UserEntity>) {
    Object.assign(this, partial);
  }

  toJSON() {
    const { ...rest } = this;
    return rest;
  }
}

