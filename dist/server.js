
      import { createRequire } from 'module';
      const require = createRequire(import.meta.url);
    

// src/app.ts
import cors from "cors";
import express from "express";

// src/types/index.ts
var USER_ROLE = {
  attendee: "attendee",
  organizer: "organizer"
};
var AppError = class _AppError extends Error {
  statusCode;
  errors;
  constructor(statusCode, message, errors) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, _AppError.prototype);
  }
};

// src/middleware/error.middleware.ts
var errorMiddleware = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    const body = {
      success: false,
      message: err.message
    };
    if (err.errors && err.errors.length > 0) {
      body.errors = err.errors;
    }
    return res.status(err.statusCode).json(body);
  }
  if (err?.code === "23505") {
    return res.status(409).json({
      success: false,
      message: "Email already registered"
    });
  }
  if (err?.code === "22P02") {
    return res.status(400).json({
      success: false,
      message: "Invalid input syntax"
    });
  }
  console.error(err);
  return res.status(500).json({
    success: false,
    message: "Internal Server Error"
  });
};
var error_middleware_default = errorMiddleware;

// src/modules/event/event.route.ts
import { Router } from "express";

// src/middleware/auth.middleware.ts
import jwt from "jsonwebtoken";

// src/config/env.ts
import dotenv from "dotenv";
import path from "path";
dotenv.config({
  path: path.join(process.cwd(), ".env")
});
var config = {
  port: Number(process.env.PORT) || 5e3,
  connection_string: process.env.DATABASE_URL,
  jwt_secret: process.env.JWT_SECRET,
  jwt_expires_in: process.env.JWT_EXPIRES_IN || "7d"
};
var env_default = config;

// src/middleware/auth.middleware.ts
var auth = (...roles) => {
  return async (req, _res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || typeof authHeader !== "string" || authHeader.trim() === "") {
        return next(new AppError(401, "Missing or invalid token"));
      }
      const parts = authHeader.trim().split(/\s+/);
      let token = null;
      if (parts.length === 2 && parts[0].toLowerCase() === "bearer") {
        token = parts[1];
      } else if (parts.length === 1) {
        token = parts[0];
      }
      if (!token) {
        return next(new AppError(401, "Missing or invalid token"));
      }
      const decoded = jwt.verify(token, env_default.jwt_secret);
      if (!decoded || typeof decoded.id !== "number" || decoded.role !== "attendee" && decoded.role !== "organizer") {
        return next(new AppError(401, "Invalid token"));
      }
      req.user = {
        id: decoded.id,
        role: decoded.role
      };
      if (roles.length > 0 && !roles.includes(req.user.role)) {
        return next(
          new AppError(403, "Forbidden: insufficient role permission")
        );
      }
      next();
    } catch {
      next(new AppError(401, "Invalid or expired token"));
    }
  };
};
var auth_middleware_default = auth;

// src/utils/sendResponse.ts
var sendResponse = (res, data) => {
  const payload = {
    success: data.success,
    message: data.message
  };
  if (data.data !== void 0) {
    payload.data = data.data;
  }
  if (data.errors && data.errors.length > 0) {
    payload.errors = data.errors;
  }
  return res.status(data.statusCode).json(payload);
};
var sendResponse_default = sendResponse;

// src/modules/event/event.service.ts
import { z } from "zod";

// src/config/db.ts
import { Pool } from "pg";
var pool = new Pool({
  connectionString: env_default.connection_string,
  ssl: env_default.connection_string?.includes("localhost") || env_default.connection_string?.includes("127.0.0.1") ? false : { rejectUnauthorized: false }
});
var initDB = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'attendee' CHECK (role IN ('attendee', 'organizer')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS events (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(100) NOT NULL,
        date TIMESTAMPTZ NOT NULL,
        location VARCHAR(255) NOT NULL,
        total_seats INT NOT NULL CHECK (total_seats > 0),
        available_seats INT NOT NULL CHECK (available_seats >= 0 AND available_seats <= total_seats),
        price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
        organizer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id SERIAL PRIMARY KEY,
        event_id INT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
        attendee_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        tickets_booked INT NOT NULL CHECK (tickets_booked > 0),
        total_price NUMERIC(10, 2) NOT NULL CHECK (total_price >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    console.log("Database connected!!");
  } catch (error) {
    console.log(error);
  }
};

// src/modules/event/event.service.ts
var createEventZodSchema = z.object({
  title: z.string().trim().min(1, "Title is required"),
  description: z.string().trim().min(1, "Description is required"),
  category: z.string().trim().min(1, "Category is required"),
  date: z.string().trim().min(1, "Date is required").refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date"),
  location: z.string().trim().min(1, "Location is required"),
  total_seats: z.coerce.number().int().positive("Must be greater than 0"),
  price: z.coerce.number().min(0, "Must be 0 or greater")
});
var updateEventZodSchema = z.object({
  title: z.string().trim().min(1).optional(),
  description: z.string().trim().min(1).optional(),
  category: z.string().trim().min(1).optional(),
  date: z.string().trim().min(1).refine((val) => !Number.isNaN(Date.parse(val)), "Invalid date").optional(),
  location: z.string().trim().min(1).optional(),
  total_seats: z.coerce.number().int().positive("Must be greater than 0").optional(),
  price: z.coerce.number().min(0, "Must be 0 or greater").optional()
}).refine(
  (data) => data.title !== void 0 || data.description !== void 0 || data.category !== void 0 || data.date !== void 0 || data.location !== void 0 || data.total_seats !== void 0 || data.price !== void 0,
  { message: "At least one field is required" }
);
var parsePositiveId = (rawId) => {
  if (!/^\d+$/.test(rawId)) {
    throw new AppError(400, "Invalid event id");
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "Invalid event id");
  }
  return id;
};
var formatZodErrors = (err) => err.issues.map((item) => ({
  field: item.path.length > 0 ? item.path.join(".") : "body",
  message: item.message
}));
var createEventIntoDB = async (organizerId, payload) => {
  const parsed = createEventZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors(parsed.error));
  }
  const { title, description, category, date, location, total_seats, price } = parsed.data;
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
      organizerId
    ]
  );
  return result.rows[0];
};
var getAllEventsFromDB = async (search) => {
  if (search && search.trim().length > 0) {
    const pattern = `%${search.trim()}%`;
    const result2 = await pool.query(
      `SELECT id, title, description, category, date, location,
              total_seats, available_seats, price, organizer_id,
              created_at, updated_at
       FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC`,
      [pattern]
    );
    return result2.rows;
  }
  const result = await pool.query(
    `SELECT id, title, description, category, date, location,
            total_seats, available_seats, price, organizer_id,
            created_at, updated_at
     FROM events
     ORDER BY created_at DESC`
  );
  return result.rows;
};
var getSingleEventFromDB = async (rawId) => {
  const eventId = parsePositiveId(rawId);
  const eventRes = await pool.query(
    `SELECT id, title, description, category, date, location,
            total_seats, available_seats, price, organizer_id,
            created_at, updated_at
     FROM events
     WHERE id = $1`,
    [eventId]
  );
  const event = eventRes.rows[0];
  if (!event) {
    throw new AppError(404, "Event not found");
  }
  const orgRes = await pool.query(
    `SELECT id, name, email FROM users WHERE id = $1`,
    [event.organizer_id]
  );
  return {
    ...event,
    organizer: orgRes.rows[0]
  };
};
var updateEventInDB = async (rawId, userId, payload) => {
  const eventId = parsePositiveId(rawId);
  const parsed = updateEventZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors(parsed.error));
  }
  const existingRes = await pool.query(
    `SELECT id, organizer_id FROM events WHERE id = $1`,
    [eventId]
  );
  const existing = existingRes.rows[0];
  if (!existing) {
    throw new AppError(404, "Event not found");
  }
  if (existing.organizer_id !== userId) {
    throw new AppError(403, "Forbidden: you do not own this event");
  }
  const updates = {};
  const data = parsed.data;
  if (data.title !== void 0) updates.title = data.title;
  if (data.description !== void 0) updates.description = data.description;
  if (data.category !== void 0) updates.category = data.category;
  if (data.date !== void 0) updates.date = new Date(data.date).toISOString();
  if (data.location !== void 0) updates.location = data.location;
  if (data.price !== void 0) updates.price = data.price.toFixed(2);
  if (data.total_seats !== void 0) {
    const soldRes = await pool.query(
      `SELECT COALESCE(SUM(tickets_booked), 0)::text AS sold
       FROM bookings
       WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId]
    );
    const sold = Number(soldRes.rows[0]?.sold ?? 0);
    const nextAvailable = data.total_seats - sold;
    if (nextAvailable < 0) {
      throw new AppError(
        400,
        "total_seats cannot be less than confirmed tickets already sold"
      );
    }
    updates.total_seats = data.total_seats;
    updates.available_seats = nextAvailable;
  }
  const keys = Object.keys(updates);
  const setClauses = [];
  const values = [];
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
    values
  );
  return updatedRes.rows[0];
};
var deleteEventFromDB = async (rawId, userId) => {
  const eventId = parsePositiveId(rawId);
  const existingRes = await pool.query(
    `SELECT id, organizer_id FROM events WHERE id = $1`,
    [eventId]
  );
  const existing = existingRes.rows[0];
  if (!existing) {
    throw new AppError(404, "Event not found");
  }
  if (existing.organizer_id !== userId) {
    throw new AppError(403, "Forbidden: you do not own this event");
  }
  const confirmedRes = await pool.query(
    `SELECT COUNT(*)::text AS count
     FROM bookings
     WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId]
  );
  if (Number(confirmedRes.rows[0]?.count ?? 0) > 0) {
    throw new AppError(
      400,
      "Cannot delete an event that has confirmed bookings"
    );
  }
  await pool.query(`DELETE FROM events WHERE id = $1`, [eventId]);
};
var eventService = {
  createEventIntoDB,
  getAllEventsFromDB,
  getSingleEventFromDB,
  updateEventInDB,
  deleteEventFromDB
};

// src/modules/event/event.controller.ts
var createEvent = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    const result = await eventService.createEventIntoDB(req.user.id, req.body);
    sendResponse_default(res, {
      statusCode: 201,
      success: true,
      message: "Event created successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var getAllEvents = async (req, res, next) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search : void 0;
    const result = await eventService.getAllEventsFromDB(search);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Events retrieved successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var getSingleEvent = async (req, res, next) => {
  try {
    const result = await eventService.getSingleEventFromDB(
      req.params.id
    );
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Event retrieved successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var updateEvent = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    const result = await eventService.updateEventInDB(
      req.params.id,
      req.user.id,
      req.body
    );
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Event updated successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var deleteEvent = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    await eventService.deleteEventFromDB(req.params.id, req.user.id);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Event deleted successfully",
      data: null
    });
  } catch (error) {
    next(error);
  }
};
var eventController = {
  createEvent,
  getAllEvents,
  getSingleEvent,
  updateEvent,
  deleteEvent
};

// src/modules/event/event.route.ts
var router = Router();
router.get("/", eventController.getAllEvents);
router.get("/:id", eventController.getSingleEvent);
router.post("/", auth_middleware_default(USER_ROLE.organizer), eventController.createEvent);
router.patch("/:id", auth_middleware_default(USER_ROLE.organizer), eventController.updateEvent);
router.delete("/:id", auth_middleware_default(USER_ROLE.organizer), eventController.deleteEvent);
var eventRoute = router;

// src/modules/auth/auth.route.ts
import { Router as Router2 } from "express";

// src/modules/auth/auth.service.ts
import bcrypt from "bcrypt";
import { z as z2 } from "zod";
import jwt2 from "jsonwebtoken";
var signupZodSchema = z2.object({
  name: z2.string().trim().min(1, "Name is required"),
  email: z2.string().trim().email("Valid email is required"),
  password: z2.string().min(6, "Password must be at least 6 characters"),
  role: z2.enum(["attendee", "organizer"]).optional().default("attendee")
});
var loginZodSchema = z2.object({
  email: z2.string().trim().email("Valid email is required"),
  password: z2.string().min(1, "Password is required")
});
var formatZodErrors2 = (err) => err.issues.map((item) => ({
  field: item.path.length > 0 ? item.path.join(".") : "body",
  message: item.message
}));
var signupIntoDB = async (payload) => {
  const parsed = signupZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors2(parsed.error));
  }
  const { name, email, password, role } = parsed.data;
  const normalizedEmail = email.toLowerCase();
  const existing = await pool.query(
    `SELECT id FROM users WHERE LOWER(email) = LOWER($1)`,
    [normalizedEmail]
  );
  if ((existing.rowCount ?? 0) > 0) {
    throw new AppError(409, "Email already registered");
  }
  const hashedPassword = await bcrypt.hash(password, 10);
  const result = await pool.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, normalizedEmail, hashedPassword, role]
  );
  return result.rows[0];
};
var loginUserIntoDB = async (payload) => {
  const parsed = loginZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors2(parsed.error));
  }
  const { email, password } = parsed.data;
  const userRes = await pool.query(
    `SELECT id, name, email, password, role
     FROM users
     WHERE LOWER(email) = LOWER($1)`,
    [email]
  );
  const user = userRes.rows[0];
  if (!user) {
    throw new AppError(401, "Invalid email or password");
  }
  const matchPassword = await bcrypt.compare(password, user.password);
  if (!matchPassword) {
    throw new AppError(401, "Invalid email or password");
  }
  const signOptions = {
    expiresIn: env_default.jwt_expires_in
  };
  const token = jwt2.sign(
    { id: user.id, role: user.role },
    env_default.jwt_secret,
    signOptions
  );
  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
};
var authService = {
  signupIntoDB,
  loginUserIntoDB
};

// src/modules/auth/auth.controller.ts
var signupUser = async (req, res, next) => {
  try {
    const result = await authService.signupIntoDB(req.body);
    sendResponse_default(res, {
      statusCode: 201,
      success: true,
      message: "User registered successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var loginUser = async (req, res, next) => {
  try {
    const result = await authService.loginUserIntoDB(req.body);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Login successful",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var authController = {
  signupUser,
  loginUser
};

// src/modules/auth/auth.route.ts
var router2 = Router2();
router2.post("/signup", authController.signupUser);
router2.post("/login", authController.loginUser);
var authRoute = router2;

// src/modules/booking/booking.route.ts
import { Router as Router3 } from "express";

// src/modules/booking/booking.service.ts
import { z as z3 } from "zod";
var createBookingZodSchema = z3.object({
  event_id: z3.coerce.number().int().positive("Must be greater than 0"),
  tickets_booked: z3.coerce.number().int().positive("Must be at least 1")
});
var parsePositiveId2 = (rawId) => {
  if (!/^\d+$/.test(rawId)) {
    throw new AppError(400, "Invalid booking id");
  }
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "Invalid booking id");
  }
  return id;
};
var formatZodErrors3 = (err) => err.issues.map((item) => ({
  field: item.path.length > 0 ? item.path.join(".") : "body",
  message: item.message
}));
var createBookingIntoDB = async (userId, payload) => {
  const parsed = createBookingZodSchema.safeParse(payload);
  if (!parsed.success) {
    throw new AppError(400, "Validation Error", formatZodErrors3(parsed.error));
  }
  const { event_id, tickets_booked } = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const eventRes = await client.query(
      `SELECT id, organizer_id, date, available_seats, price
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [event_id]
    );
    const event = eventRes.rows[0];
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id === userId) {
      throw new AppError(
        403,
        "Organizers cannot book tickets for their own events"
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
      [tickets_booked, event_id]
    );
    const bookingRes = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
       VALUES ($1, $2, $3, $4, 'confirmed')
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [event_id, userId, tickets_booked, totalPrice]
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
var getUserBookingsFromDB = async (userId) => {
  const result = await pool.query(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title AS event_title, e.date AS event_date, e.location AS event_location
     FROM bookings b
     INNER JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC`,
    [userId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at
  }));
};
var cancelBookingInDB = async (rawId, userId) => {
  const bookingId = parsePositiveId2(rawId);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const bookingRes = await client.query(
      `SELECT id, event_id, attendee_id, tickets_booked, total_price,
              status, created_at, updated_at
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [bookingId]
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
    const eventRes = await client.query(
      `SELECT date FROM events WHERE id = $1 FOR UPDATE`,
      [booking.event_id]
    );
    const event = eventRes.rows[0];
    if (event && new Date(event.date).getTime() <= Date.now()) {
      throw new AppError(
        400,
        "Cannot cancel a booking after the event has already passed"
      );
    }
    const updatedRes = await client.query(
      `UPDATE bookings
       SET status = 'cancelled',
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, event_id, attendee_id, tickets_booked, total_price,
                 status, created_at, updated_at`,
      [bookingId]
    );
    await client.query(
      `UPDATE events
       SET available_seats = available_seats + $1,
           updated_at = NOW()
       WHERE id = $2`,
      [booking.tickets_booked, booking.event_id]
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
var bookingService = {
  createBookingIntoDB,
  getUserBookingsFromDB,
  cancelBookingInDB
};

// src/modules/booking/booking.controller.ts
var createBooking = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    const result = await bookingService.createBookingIntoDB(
      req.user.id,
      req.body
    );
    sendResponse_default(res, {
      statusCode: 201,
      success: true,
      message: "Tickets booked successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var getUserBookings = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    const result = await bookingService.getUserBookingsFromDB(req.user.id);
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Bookings retrieved successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var cancelBooking = async (req, res, next) => {
  try {
    if (!req.user) {
      return next(new AppError(401, "Unauthorized"));
    }
    const result = await bookingService.cancelBookingInDB(
      req.params.id,
      req.user.id
    );
    sendResponse_default(res, {
      statusCode: 200,
      success: true,
      message: "Booking cancelled successfully",
      data: result
    });
  } catch (error) {
    next(error);
  }
};
var bookingController = {
  createBooking,
  getUserBookings,
  cancelBooking
};

// src/modules/booking/booking.route.ts
var router3 = Router3();
router3.use(auth_middleware_default());
router3.post("/", bookingController.createBooking);
router3.get("/", bookingController.getUserBookings);
router3.patch("/:id/cancel", bookingController.cancelBooking);
var bookingRoute = router3;

// src/app.ts
var app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/api/v1/auth", authRoute);
app.use("/api/v1/events", eventRoute);
app.use("/api/v1/bookings", bookingRoute);
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "EventHive API is running",
    data: null
  });
});
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
});
app.use(error_middleware_default);
var app_default = app;

// src/server.ts
var main = async () => {
  await initDB();
  app_default.listen(env_default.port, () => {
    console.log(`The Express server is running on the port ${env_default.port}`);
  });
};
main();
//# sourceMappingURL=server.js.map