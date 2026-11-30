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

const getUserBookingsFromDB = async (userId: number) => {
  const result = await pool.query<{
    id: number;
    tickets_booked: number;
    total_price: string;
    status: "confirmed" | "cancelled";
    created_at: Date;
    event_id: number;
    event_title: string;
    event_date: Date;
    event_location: string;
  }>(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title AS event_title, e.date AS event_date, e.location AS event_location
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [userId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
};
const cancelBookingInDB = async (rawId: string, userId: number) => {
  const bookingId = parsePositiveId(rawId);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const bookingRes = await client.query<{
      id: number;
      event_id: number;
      attendee_id: number;
      tickets_booked: number;
      total_price: string;
      status: "confirmed" | "cancelled";
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, event_id, attendee_id, tickets_booked, total_price,
              status, created_at, updated_at
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [bookingId],
    );

    const booking = bookingRes.rows[0];
    if (!booking) {
      throw new AppError(404, "Booking not found");
    }

    if (booking.attendee_id !== userId) {
      throw new AppError(403, "Forbidden: you do not own this booking");
    }

    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }

    const eventRes = await client.query<{ date: Date }>(
      `SELECT date FROM events WHERE id = $1 FOR UPDATE`,
      [booking.event_id],
    );
    const event = eventRes.rows[0];
    if (event && new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(
        400,
        "Cannot cancel a booking after the event has already passed",
      );
    }

    const updatedRes = await client.query(
      `UPDATE bookings
       SET status = 'cancelled',
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [bookingId],
    );

    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1,
           updated_at = NOW()
       WHERE id = $2`,
      [booking.tickets_booked, booking.event_id],
    );

    await client.query("COMMIT");
    return updatedRes.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
export const bookingService = {
  createBookingIntoDB,
  getUserBookingsFromDB,
  cancelBookingInDB,
};
