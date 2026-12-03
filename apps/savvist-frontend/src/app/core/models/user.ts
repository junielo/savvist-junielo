export interface UserModel {
  id: string;
  email?: string;
  isEmailVerified?: boolean;
  displayName: string;
  baseSalary: number;
  salaryDay1?: number;
  salaryDay2?: number;
  isUnemployed: boolean;
  currency: string;
  locale: string;
  timeZone: string;
}