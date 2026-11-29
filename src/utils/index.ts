import type { JwtAuthPayload } from "../types";

declare global {
  namespace Express {
    interface Request {
      user?: JwtAuthPayload;
    }
  }
}
