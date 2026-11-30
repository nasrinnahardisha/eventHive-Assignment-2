import { z } from "zod";
import { AppError } from "../../types";
import { pool } from "../../config/db";

const createBookingZodSchema = z.object({
  event_id: z.coerce.number().int().positive("Must be greater than 0"),
  tickets_booked: z.coerce.number().int().positive("Must be at least 1"),
});

const parsePositiveId = (rawId: string): number => {
  if (!/^\d+$/.test(rawId)) {
    throw new AppError(400, "Invalid booking id");
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "Invalid booking id");
  }
  return id;
};

const formatZodErrors = (err: z.ZodError) =>
  err.issues.map((item) => ({
    field: item.path.length > 0 ? item.path.join(".") : "body",
    message: item.message,
  }));

const createBookingIntoDB = async (userId: number, payload: any) => {
  const parsed = createBookingZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors(parsed.error));
  }

  const { event_id, tickets_booked } = parsed.data;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const eventRes = await client.query<{
      id: number;
      organizer_id: number;
      date: Date;
      available_seats: number;
      price: string;
    }>(
      `SELECT id, organizer_id, date, available_seats, price
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [event_id],
    );

    const event = eventRes.rows[0];
    if (!event) {
      throw new AppError(404, "Event not found");
    }

    if (event.organizer_id === userId) {
      throw new AppError(
        403,
        "Organizers cannot book tickets for their own events",
      );
    }

    if (new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(400, "Event date has already passed");
    }

    if (event.available_seats < tickets_booked) {
      throw new AppError(400, "Insufficient available seats for this event");
    }

    const totalPrice = (Number(event.price) * tickets_booked).toFixed(2);

    await client.query(
      `UPDATE events
       SET available_seats = available_seats - $1,
           updated_at = NOW()
       WHERE id = $2`,
      [tickets_booked, event_id],
    );

    const bookingRes = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
       VALUES ($1, $2, $3, $4, 'confirmed')
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [event_id, userId, tickets_booked, totalPrice],
    );

    await client.query("COMMIT");
    return bookingRes.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const bookingService = {
  createBookingIntoDB,
};
