import { z } from "zod";
import { pool } from "../../config/db";
import { AppError } from "../../types";

const createEventZodSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().min(1, "Description is required"),
  category: z.string().trim().min(1, "Category is required"),
  date: z
    .string()
    .trim()
    .min(1, "Date is required")
    .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date"),
  location: z.string().trim().min(1, "Location is required"),
  total_seats: z.coerce.number().int().positive("Must be greater than 0"),
  price: z.coerce.number().min(0, "Must be 0 or greater"),
});

const updateEventZodSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    description: z.string().trim().min(1).optional(),
    category: z.string().trim().min(1).optional(),
    date: z
      .string()
      .trim()
      .min(1)
      .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date")
      .optional(),
    location: z.string().trim().min(1).optional(),
    total_seats: z.coerce
      .number()
      .int()
      .positive("Must be greater than 0")
      .optional(),
    price: z.coerce.number().min(0, "Must be 0 or greater").optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.category !== undefined ||
      data.date !== undefined ||
      data.location !== undefined ||
      data.total_seats !== undefined ||
      data.price !== undefined,
    { message: "At least one field is required" },
  );

const parsePositiveId = (rawId: string): number => {
  if (!/^\d+$/.test(rawId)) {
    throw new AppError(400, "Invalid event id");
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "Invalid event id");
  }
  return id;
};

const formatZodErrors = (err: z.ZodError) =>
  err.issues.map((item) => ({
    field: item.path.length > 0 ? item.path.join(".") : "body",
    message: item.message,
  }));

const createEventIntoDB = async (organizerId: number, payload: any) => {
  const parsed = createEventZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors(parsed.error));
  }

  const { title, description, category, date, location, total_seats, price } =
    parsed.data;

  const result = await pool.query(
    `INSERT INTO events (
      title, description, category, date, location,
      total_seats, available_seats, price, organizer_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id, title, description, category, date, location,
              total_seats, available_seats, price, organizer_id,
              created_at, updated_at`,
    [
      title,
      description,
      category,
      new Date(date).toISOString(),
      location,
      total_seats,
      total_seats,
      price.toFixed(2),
      organizerId,
    ],
  );

  return result.rows[0];
};

const getAllEventsFromDB = async (search?: string) => {
  if (search && search.trim().length > 0) {
    const pattern = `%${search.trim()}%`;
    const result = await pool.query(
      `SELECT id, title, description, category, date, location,
              total_seats, available_seats, price, organizer_id,
              created_at, updated_at
       FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [pattern],
    );
    return result.rows;
  }

  const result = await pool.query(
    `SELECT id, title, description, category, date, location,
            total_seats, available_seats, price, organizer_id,
            created_at, updated_at
     FROM events
     ORDER BY created_at DESC`,
  );
  return result.rows;
};

const getSingleEventFromDB = async (rawId: string) => {
  const eventId = parsePositiveId(rawId);

  const eventRes = await pool.query<{
    id: number;
    title: string;
    description: string;
    category: string;
    date: Date;
    location: string;
    total_seats: number;
    available_seats: number;
    price: string;
    organizer_id: number;
    created_at: Date;
    updated_at: Date;
  }>(
    `SELECT id, title, description, category, date, location,
            total_seats, available_seats, price, organizer_id,
            created_at, updated_at
     FROM events
     WHERE id = $1`,
    [eventId],
  );

  const event = eventRes.rows[0];
  if (!event) {
    throw new AppError(404, "Event not found");
  }

  const orgRes = await pool.query<{ id: number; name: string; email: string }>(
    `SELECT id, name, email FROM users WHERE id = $1`,
    [event.organizer_id],
  );

  return {
    ...event,
    organizer: orgRes.rows[0],
  };
};

const updateEventInDB = async (rawId: string, userId: number, payload: any) => {
  const eventId = parsePositiveId(rawId);

  const parsed = updateEventZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors(parsed.error));
  }

  const existingRes = await pool.query<{ id: number; organizer_id: number }>(
    `SELECT id, organizer_id FROM events WHERE id = $1`,
    [eventId],
  );

  const existing = existingRes.rows[0];
  if (!existing) {
    throw new AppError(404, "Event not found");
  }

  if (existing.organizer_id !== userId) {
    throw new AppError(403, "Forbidden: you do not own this event");
  }

  const updates: Record<string, string | number> = {};
  const data = parsed.data;

  if (data.title !== undefined) updates.title = data.title;
  if (data.description !== undefined) updates.description = data.description;
  if (data.category !== undefined) updates.category = data.category;
  if (data.date !== undefined) updates.date = new Date(data.date).toISOString();
  if (data.location !== undefined) updates.location = data.location;
  if (data.price !== undefined) updates.price = data.price.toFixed(2);

  if (data.total_seats !== undefined) {
    const soldRes = await pool.query<{ sold: string }>(
      `SELECT COALESCE(SUM(tickets_booked), 0)::text AS sold
       FROM bookings
       WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId],
    );
    const sold = Number(soldRes.rows[0]?.sold ?? 0);
    const nextAvailable = data.total_seats - sold;

    if (nextAvailable < 0) {
      throw new AppError(
        400,
        "total_seats cannot be less than confirmed tickets already sold",
      );
    }

    updates.total_seats = data.total_seats;
    updates.available_seats = nextAvailable;
  }

  const keys = Object.keys(updates);
  const setClauses: string[] = [];
  const values: Array<string | number> = [];

  keys.forEach((key, idx) => {
    setClauses.push(`${key} = $${idx + 1}`);
    values.push(updates[key]);
  });

  setClauses.push("updated_at = NOW()");
  values.push(eventId);

  const updatedRes = await pool.query(
    `UPDATE events
     SET ${setClauses.join(", ")}
     WHERE id = $${values.length}
     RETURNING id, title, description, category, date, location,
               total_seats, available_seats, price, organizer_id,
               created_at, updated_at`,
    values,
  );

  return updatedRes.rows[0];
};

const deleteEventFromDB = async (rawId: string, userId: number) => {
  const eventId = parsePositiveId(rawId);

  const existingRes = await pool.query<{ id: number; organizer_id: number }>(
    `SELECT id, organizer_id FROM events WHERE id = $1`,
    [eventId],
  );

  const existing = existingRes.rows[0];
  if (!existing) {
    throw new AppError(404, "Event not found");
  }

  if (existing.organizer_id !== userId) {
    throw new AppError(403, "Forbidden: you do not own this event");
  }

  const confirmedRes = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM bookings
     WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId],
  );

  if (Number(confirmedRes.rows[0]?.count ?? 0) > 0) {
    throw new AppError(
      400,
      "Cannot delete an event that has confirmed bookings",
    );
  }

  await pool.query(`DELETE FROM events WHERE id = $1`, [eventId]);
};

export const eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventInDB,
  deleteEventFromDB,
};
