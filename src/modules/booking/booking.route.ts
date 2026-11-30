import { Router } from "express";
import auth from "../../middleware/auth.middleware";
import { bookingController } from "./booking.controller";

const router = Router();

router.use(auth());

router.post("/", bookingController.createBooking);
router.get("/", bookingController.getUserBookings);
router.patch("/:id/cancel", bookingController.cancelBooking);
export const bookingRoute = router;
