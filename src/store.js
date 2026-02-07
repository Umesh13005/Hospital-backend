import crypto from "crypto";

export const store = {
  users: [],
  doctors: [],
  patients: [],
  appointments: []
};

export function newId() {
  return crypto.randomUUID();
}

export function publicUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    role: user.role
  };
}
