export type Role = "attendee" | "organizer";

export const USER_ROLE = {
  attendee: "attendee",
  organizer: "organizer",
} as const;

export interface JwtAuthPayload {
  id: number;
  role: Role;
}

export interface IValidationError {
  field: string;
  message: string;
}

export class AppError extends Error {
  public statusCode: number;
  public errors?: IValidationError[];

  constructor(
    statusCode: number,
    message: string,
    errors?: IValidationError[],
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}
