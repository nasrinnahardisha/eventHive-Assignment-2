import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import config from "../config/env";
import { AppError, type JwtAuthPayload, type Role } from "../types";

const auth = (...roles: Role[]) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      if (
        !authHeader ||
        typeof authHeader !== "string" ||
        authHeader.trim() === ""
      ) {
        return next(new AppError(401, "Missing or invalid token"));
      }

      const parts = authHeader.trim().split(/\s+/);
      let token: string | null = null;

      if (parts.length === 2 && parts[0].toLowerCase() === "bearer") {
        token = parts[1];
      } else if (parts.length === 1) {
        token = parts[0];
      }

      if (!token) {
        return next(new AppError(401, "Missing or invalid token"));
      }

      const decoded = jwt.verify(token, config.jwt_secret) as JwtAuthPayload;
      if (
        !decoded ||
        typeof decoded.id !== "number" ||
        (decoded.role !== "attendee" && decoded.role !== "organizer")
      ) {
        return next(new AppError(401, "Invalid token"));
      }

      req.user = {
        id: decoded.id,
        role: decoded.role,
      };

      if (roles.length > 0 && !roles.includes(req.user.role)) {
        return next(
          new AppError(403, "Forbidden: insufficient role permission"),
        );
      }

      next();
    } catch {
      next(new AppError(401, "Invalid or expired token"));
    }
  };
};

export default auth;
