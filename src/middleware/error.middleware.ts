import type { NextFunction, Request, Response } from "express";
import { AppError } from "../types";

const errorMiddleware = (
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction,
) => {
  if (err instanceof AppError) {
    const body: {
      success: false;
      message: string;
      errors?: AppError["errors"];
    } = {
      success: false,
      message: err.message,
    };

    if (err.errors && err.errors.length > 0) {
      body.errors = err.errors;
    }

    return res.status(err.statusCode).json(body);
  }

  if (err?.code === "23505") {
    return res.status(409).json({
      success: false,
      message: "Email already registered",
    });
  }

  if (err?.code === "22P02") {
    return res.status(400).json({
      success: false,
      message: "Invalid input syntax",
    });
  }

  console.error(err);
  return res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
};

export default errorMiddleware;
