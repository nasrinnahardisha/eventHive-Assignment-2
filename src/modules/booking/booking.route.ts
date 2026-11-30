import { Router } from "express";
import auth from "../../middleware/auth.middleware";
import { bookingController } from "./booking.controller";

const router = Router();

router.use(auth());

router.post("/", bookingController.createBooking);

export const bookingRoute = router;
