import cors from "cors";
import express, {
  type Application,
  type Request,
  type Response,
} from "express";
import errorMiddleware from "./middleware/error.middleware";
import { eventRoute } from "./modules/event/event.route";
import { authRoute } from "./modules/auth/auth.route";
import { bookingRoute } from "./modules/booking/booking.route";

const app: Application = express();

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/v1/auth", authRoute);
app.use("/api/v1/events", eventRoute);
app.use("/api/v1/bookings", bookingRoute);

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "EventHive API is running",
    data: null,
  });
});

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(errorMiddleware);

export default app;
