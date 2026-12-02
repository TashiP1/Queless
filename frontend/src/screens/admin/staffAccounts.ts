export const staffRoles = {
  staff: 'Front of house',
  kitchen: 'Kitchen',
  manager: 'Manager',
};

export type StaffRole = keyof typeof staffRoles;
export type StaffAccount = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  restaurantId: string;
  active: boolean;
};
