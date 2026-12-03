import { UserModel } from './user';

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  displayName?: string;
  password: string;
  confirmPassword: string;
}

export interface ConfirmEmailRequest {
  token: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
  confirmNewPassword: string;
}

export interface AuthMessageResponse {
  message: string;
}

export interface UserDto extends Omit<UserModel, 'id'> {
  _id: string;
}

export interface AuthResponseDto {
  accessToken: string;
  user: UserDto;
}

export interface AuthResponse {
  accessToken: string;
  user: UserModel;
}

export const toUser = ({ _id, ...rest }: UserDto): UserModel => ({
  ...rest,
  id: _id,
});
