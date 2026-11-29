import bcrypt from "bcrypt";
import { z } from "zod";

import jwt, { type SignOptions } from "jsonwebtoken";
import { AppError, type Role } from "../../types";
import { pool } from "../../config/db";
import config from "../../config/env";

const signupZodSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["attendee", "organizer"]).optional().default("attendee"),
});

const loginZodSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

const formatZodErrors = (err: z.ZodError) =>
  err.issues.map((item) => ({
    field: item.path.length > 0 ? item.path.join(".") : "body",
    message: item.message,
  }));

const signupIntoDB = async (payload: any) => {
  const parsed = signupZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors(parsed.error));
  }

  const { name, email, password, role } = parsed.data;
  const normalizedEmail = email.toLowerCase();

  const existing = await pool.query(
    `SELECT id FROM users WHERE LOWER(email) = LOWER($1)`,
    [normalizedEmail],
  );

  if ((existing.rowCount ?? 0) > 0) {
    throw new AppError(409, "Email already registered");
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const result = await pool.query<{
    id: number;
    name: string;
    email: string;
    role: Role;
    created_at: Date;
    updated_at: Date;
  }>(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, normalizedEmail, hashedPassword, role],
  );

  return result.rows[0];
};

const loginUserIntoDB = async (payload: any) => {
  const parsed = loginZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors(parsed.error));
  }

  const { email, password } = parsed.data;

  const userRes = await pool.query<{
    id: number;
    name: string;
    email: string;
    password: string;
    role: Role;
  }>(
    `SELECT id, name, email, password, role
     FROM users
     WHERE LOWER(email) = LOWER($1)`,
    [email],
  );

  const user = userRes.rows[0];
  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }

  const matchPassword = await bcrypt.compare(password, user.password);
  if (!matchPassword) {
    throw new AppError(401, "Invalid email or password");
  }

  const signOptions: SignOptions = {
    expiresIn: config.jwt_expires_in as SignOptions["expiresIn"],
  };

  const token = jwt.sign(
    { id: user.id, role: user.role },
    config.jwt_secret,
    signOptions,
  );

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  };
};

export const authService = {
  signupIntoDB,
  loginUserIntoDB,
};
